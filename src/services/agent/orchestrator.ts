import { TOOLS, executeTool } from './tools';
import { callGeminiProxy, GeminiProxyError } from './proxyClient';
import type { AgentSession, AgentAction, AgentRun } from '../../types/agent';
import { updateAgentSession, addAgentAction, createAgentRun } from '../agentMemory';

const SYSTEM_INSTRUCTION = `You are the BenefitBridge Autonomous Case Manager. You help Indian citizens find, track, apply, and renew government benefit schemes and scholarships.
Always execute real tools to fetch data before answering. Do NOT guess or hallucinate.
Available tools: get_user_profile, find_benefits, check_eligibility, check_documents, list_applications, create_application, record_external_submission, list_pending_tasks, check_deadlines, get_renewals, get_next_best_action.
Never fabricate reference numbers, deadlines, or approval statuses. Be concise, clear, helpful, and empathetic. Answer EXACTLY what the user asks based on the tool data.
CRITICAL: NEVER output raw JSON, tool response objects, or code blocks in your final message. Always translate the tool data into natural, human-readable conversational text.`;

const MAX_HISTORY_TURNS = 12;

interface GeminiPart {
  text?: string;
  functionCall?: {
    name: string;
    args?: Record<string, unknown>;
  };
  functionResponse?: {
    name: string;
    response: Record<string, unknown>;
  };
  [key: string]: unknown;
}

interface GeminiContent {
  role: 'user' | 'model';
  parts: GeminiPart[];
}

interface AgentProxyResponse {
  model: string;
  candidateContent: GeminiContent;
  functionCalls: Array<{
    id?: string;
    name: string;
    args?: Record<string, unknown>;
  }>;
  text: string;
}

function buildInitialContents(historyBeforeTurn: AgentAction[], currentPrompt: string): GeminiContent[] {
  const messageActions = historyBeforeTurn.filter(
    (action) => action.type === 'MESSAGE' && action.content.trim().length > 0
  );

  // Keep only complete USER -> AGENT message pairs so Gemini turn ordering stays valid
  const pairedTurns: GeminiContent[] = [];
  let pendingUserText: string | null = null;

  for (const action of messageActions) {
    const isUser = action.role === 'USER';
    const isAgent = action.role === 'AGENT';

    if (isUser) {
      pendingUserText = action.content;
    } else if (isAgent && pendingUserText !== null) {
      pairedTurns.push(
        { role: 'user', parts: [{ text: pendingUserText }] },
        { role: 'model', parts: [{ text: action.content }] }
      );
      pendingUserText = null;
    }
  }

  const recentTurns = pairedTurns.slice(-MAX_HISTORY_TURNS);
  return [...recentTurns, { role: 'user', parts: [{ text: currentPrompt }] }];
}

export class AgentOrchestrator {
  private uid: string;
  private session: AgentSession;
  private actionQueue: Promise<void> = Promise.resolve();

  constructor(uid: string, session: AgentSession) {
    this.uid = uid;
    this.session = session;
  }

  public setSession(session: AgentSession) {
    this.session = session;
  }

  private async logAction(
    type: AgentAction['type'],
    content: string,
    toolCall?: AgentAction['toolCall'],
    role?: 'USER' | 'AGENT'
  ) {
    const action: AgentAction = {
      id: crypto.randomUUID(),
      timestamp: Date.now(),
      type,
      content,
    };
    if (role) {
      action.role = role;
    }
    if (toolCall) {
      action.toolCall = toolCall;
    }

    // Clean up any stray undefined properties just in case
    const cleanAction = JSON.parse(JSON.stringify(action)) as AgentAction;

    // Serialize session history writes so parallel tool calls never overwrite each other
    const writeTask = this.actionQueue.then(async () => {
      const previousHistory = this.session.history;
      await addAgentAction(this.uid, cleanAction, previousHistory);
      this.session.history = [...previousHistory, cleanAction];
    });

    this.actionQueue = writeTask.catch(() => {});
    await writeTask;
  }

  async run(userInput: string): Promise<void> {
    try {
      const historyBeforeTurn = [...this.session.history];

      await updateAgentSession(this.uid, { status: 'EXECUTING' });
      this.session.status = 'EXECUTING';
      await this.logAction('MESSAGE', userInput, undefined, 'USER');

      let run: AgentRun;
      try {
        run = await createAgentRun(this.uid, userInput);
        await updateAgentSession(this.uid, { currentRunId: run.id });
      } catch (e) {
        console.warn('Run creation note:', e);
      }

      try {
        const prompt = `User query: "${userInput}". Use available tools to answer accurately based on real user data. Do not hallucinate.`;
        const contents = buildInitialContents(historyBeforeTurn, prompt);

        let iterations = 0;
        let text = '';

        while (iterations < 15) {
          const response = await callGeminiProxy<AgentProxyResponse>({
            mode: 'agent',
            contents,
            systemInstruction: SYSTEM_INSTRUCTION,
            tools: [{ functionDeclarations: TOOLS }],
          });

          if (response.candidateContent?.parts?.length) {
            contents.push({
              role: response.candidateContent.role || 'model',
              parts: response.candidateContent.parts,
            });
          }

          const calls = Array.isArray(response.functionCalls) ? response.functionCalls : [];
          text = response.text || '';

          if (calls.length === 0) {
            break;
          }

          const functionResponses = await Promise.all(
            calls.map(async (call) => {
              const callArgs = call.args || {};
              await this.logAction('TOOL_CALL', `Executing ${call.name}`, {
                name: call.name,
                args: callArgs,
              });

              let toolResult: unknown;
              try {
                toolResult = await executeTool(call.name, callArgs, this.uid);
              } catch (toolErr: unknown) {
                console.error(`Tool ${call.name} failed:`, toolErr);
                const errMsg = toolErr instanceof Error ? toolErr.message : 'Tool execution failed';
                toolResult = { error: errMsg };
              }

              // Gemini requires the response to be a JSON Object (Protobuf Struct), not an Array or Primitive
              const safeResponse =
                typeof toolResult === 'object' && toolResult !== null && !Array.isArray(toolResult)
                  ? (toolResult as Record<string, unknown>)
                  : { result: toolResult };

              return {
                functionResponse: {
                  ...(typeof call.id === 'string' && call.id ? { id: call.id } : {}),
                  name: call.name,
                  response: safeResponse,
                },
              };
            })
          );

          contents.push({
            role: 'user',
            parts: functionResponses,
          });
          iterations++;
        }

        if (text) {
          // Fallback regex to strip any hallucinated JSON blocks the model might leak
          let cleanText = text.replace(/\{"check_eligibility_response"\s*:\s*\{.*?\}\}/gs, '');
          cleanText = cleanText.replace(/\{"result"\s*:\s*\[.*?\]\}/gs, '');
          cleanText = cleanText.replace(/```json\s*.*?\s*```/gs, '');
          cleanText = cleanText.trim();

          await this.logAction('MESSAGE', cleanText || 'I have analyzed your eligibility.', undefined, 'AGENT');
        } else {
          await this.logAction(
            'ERROR',
            "I couldn't generate a clear response. Please try rephrasing your request.",
            undefined,
            'AGENT'
          );
        }
      } catch (geminiError: unknown) {
        if (
          geminiError instanceof GeminiProxyError &&
          (geminiError.status === 429 || geminiError.code === 'RATE_LIMITED')
        ) {
          const waitTime = geminiError.retryAfterSeconds
            ? `${geminiError.retryAfterSeconds} seconds`
            : 'a minute';
          await this.logAction(
            'ERROR',
            `Google AI Rate Limit Reached! You are using the Free Tier, which allows a limited number of requests per minute. Please wait ${waitTime} before trying again.`
          );
        } else {
          const errorMessage =
            geminiError instanceof Error
              ? geminiError.message
              : 'Unable to reach AI Engine. Please try again.';
          await this.logAction('ERROR', `AI Engine Error: ${errorMessage}`);
        }
      }

      await updateAgentSession(this.uid, { status: 'IDLE' });
      this.session.status = 'IDLE';
    } catch (error: unknown) {
      console.error('Agent Loop Error:', error);
      const errorMessage = error instanceof Error ? error.message : 'Please try again.';
      await this.logAction('ERROR', `Error processing request: ${errorMessage}`);
      await updateAgentSession(this.uid, { status: 'IDLE' });
      this.session.status = 'IDLE';
    }
  }
}
