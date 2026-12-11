import { useEffect, useState, useRef } from 'react';
import ReactMarkdown from 'react-markdown';
import { motion } from 'framer-motion';
import { useAuth } from '../hooks/useAuth';
import { useVoiceAgent } from '../hooks/useVoiceAgent';
import { useLanguage } from '../hooks/useLanguage';
import { useNavigate } from 'react-router-dom';
import { AgentOrchestrator } from '../services/agent/orchestrator';
import {
  getAgentSession,
  createOrResetAgentSession,
  updateAgentSession,
  subscribeToAgentSession,
} from '../services/agentMemory';
import type { AgentSession, AgentAction } from '../types/agent';
import { Logo } from '../components/Logo';
import {
  AlertTriangle,
  Send,
  Loader2,
  ArrowRight,
  Activity,
  ListTodo,
  RotateCcw,
  Mic,
  MicOff,
  Volume2,
  VolumeX,
  Paperclip,
  X,
  FileCheck2,
} from 'lucide-react';
import { getRankedBenefitsWithStatus } from '../services/prioritizationEngine';
import type { RankedOpportunity } from '../services/prioritizationEngine';
import { getTopPriorityTask } from '../services/taskService';
import { getUserApplications } from '../services/applicationService';
import { getUserProfile } from '../services/userService';
import { calculateProfileCompleteness } from '../lib/profileUtils';
import {
  ALLOWED_DOCUMENT_EXTENSIONS,
  DocumentServiceError,
  MAX_DOCUMENT_SIZE_BYTES,
  getUserDocuments,
  uploadRealDocument,
  validateDocumentFile,
} from '../services/documentService';
import type { DocumentMetadata } from '../types/document';
import { DocumentReadinessBadge } from '../components/benefits/DocumentReadinessSection';
import { BenefitSharePrintActions } from '../components/benefits/BenefitSharePrintActions';
import { SourceTrustBadge } from '../components/benefits/SourceTrustBadge';
import type { Application } from '../types/application';
import type { Task } from '../types/task';
import { PRIORITY_COLORS } from '../types/task';
import { Layout } from '../components/Layout';
import { cn } from '../lib/utils';

export function Dashboard() {
  const { user, userProfile } = useAuth();
  const { lang, t, languageMeta } = useLanguage();
  const navigate = useNavigate();
  const [session, setSession] = useState<AgentSession | null>(null);
  const [loading, setLoading] = useState(true);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [topAction, setTopAction] = useState<RankedOpportunity | null>(null);
  const [extraRecommendations, setExtraRecommendations] = useState<RankedOpportunity[]>([]);
  const [vaultDocs, setVaultDocs] = useState<DocumentMetadata[]>([]);
  const [topTask, setTopTask] = useState<Task | null>(null);
  const [upcomingRenewals, setUpcomingRenewals] = useState<Application[]>([]);
  const [voiceMode, setVoiceMode] = useState(false);
  const [speakingMessageId, setSpeakingMessageId] = useState<string | null>(null);
  const [attachedDoc, setAttachedDoc] = useState<{
    metadata: DocumentMetadata;
    sizeBytes: number;
  } | null>(null);
  const [uploadingFile, setUploadingFile] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [agentError, setAgentError] = useState<string | null>(null);
  const [lastFailedQuery, setLastFailedQuery] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const voiceModeRef = useRef(voiceMode);
  useEffect(() => {
    voiceModeRef.current = voiceMode;
  }, [voiceMode]);

  const {
    isListening,
    interimTranscript,
    isSpeaking,
    voiceError,
    isSttSupported,
    isTtsSupported,
    startListening,
    stopListening,
    speak,
    stopSpeaking,
    clearVoiceError,
  } = useVoiceAgent({
    locale: languageMeta.bcp47,
    onFinalTranscript: (transcript) => {
      if (transcript.trim()) {
        void handleSend(undefined, transcript);
      }
    },
  });
  const [stats, setStats] = useState({ profileDone: 0, docs: 0, apps: 0 });

  const orchestratorRef = useRef<AgentOrchestrator | null>(null);
  const chatEndRef = useRef<HTMLDivElement>(null);

  const scrollToBottom = () => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => {
    scrollToBottom();
  }, [session?.history, session?.status]);

  useEffect(() => {
    let active = true;

    async function refreshRecommendationsAndStats() {
      if (!user) return;
      try {
        const [{ opportunities, profile }, apps, docsData] = await Promise.all([
          getRankedBenefitsWithStatus(user.uid),
          getUserApplications(user.uid),
          getUserDocuments(user.uid),
        ]);
        if (!active) return;
        setVaultDocs(docsData);

        const eligiblePreferred = opportunities.find(
          (r) => r.result.status === 'Eligible' && r.matchesPreference
        );
        const eligibleAny = opportunities.find((r) => r.result.status === 'Eligible');
        const potentialPreferred = opportunities.find(
          (r) => r.result.status === 'Potentially Eligible' && r.matchesPreference
        );
        const primary =
          eligiblePreferred ||
          eligibleAny ||
          potentialPreferred ||
          opportunities.find((r) => r.result.status !== 'Not Eligible') ||
          null;

        setTopAction(primary);
        setExtraRecommendations(
          opportunities
            .filter(
              (r) =>
                r.result.status !== 'Not Eligible' &&
                r.benefit.id !== primary?.benefit.id
            )
            .slice(0, 2)
        );

        const renewals = apps.filter(
          (a) =>
            a.isRenewable &&
            ['UPCOMING', 'DUE_SOON', 'DUE', 'IN_PROGRESS', 'FUTURE'].includes(
              a.renewalStatus
            )
        );
        setUpcomingRenewals(renewals);

        const resolvedProfile = profile ?? (await getUserProfile(user.uid));
        if (!active) return;
        setVaultDocs(docsData);
        const profileDone = calculateProfileCompleteness(resolvedProfile).percentage;
        setStats({ profileDone, docs: docsData.length || 0, apps: apps.length });
      } catch (e) {
        console.warn('Priority/stats refresh note:', e);
      }
    }

    refreshRecommendationsAndStats();
    return () => {
      active = false;
    };
  }, [user, userProfile?.updatedAt]);

  useEffect(() => {
    let unsubscribe: (() => void) | undefined;

    async function initDashboard() {
      if (user) {
        // 1. Load top task
        try {
          const task = await getTopPriorityTask(user.uid);
          setTopTask(task);
        } catch (e) {
          console.warn('Top task load note:', e);
        }

        // 2. Initialize Session & Real-time Subscription
        try {
          let currentSession = await getAgentSession(user.uid);
          if (!currentSession) {
            currentSession = await createOrResetAgentSession(user.uid);
          } else if (
            currentSession.status === 'PLANNING' ||
            currentSession.status === 'EXECUTING'
          ) {
            // Unstick any previous stuck state on refresh
            await updateAgentSession(user.uid, { status: 'IDLE' });
            currentSession.status = 'IDLE';
          }

          setSession(currentSession);
          orchestratorRef.current = new AgentOrchestrator(user.uid, currentSession);

          // Subscribe for live updates
          unsubscribe = subscribeToAgentSession(user.uid, (updatedSession) => {
            setSession(updatedSession);
            if (orchestratorRef.current) {
              orchestratorRef.current.setSession(updatedSession);
            }
          });
        } catch (e) {
          console.warn('Session init note:', e);
        }

        setLoading(false);
      }
    }

    initDashboard();

    return () => {
      if (unsubscribe) unsubscribe();
    };
  }, [user]);

  const handleChatFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const selectedFile = e.target.files?.[0];
    e.target.value = '';
    if (!selectedFile || !user) return;

    setUploadError(null);
    try {
      validateDocumentFile(selectedFile);
      if (selectedFile.size > MAX_DOCUMENT_SIZE_BYTES) {
        throw new DocumentServiceError(
          'File must be under 700 KB for Document Vault storage.',
          'file-too-large',
          false,
        );
      }
      setUploadingFile(true);
      const uploaded = await uploadRealDocument(user.uid, 'Supporting Document', selectedFile);
      setAttachedDoc({ metadata: uploaded, sizeBytes: selectedFile.size });
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Unable to upload file to Document Vault.';
      setUploadError(msg);
    } finally {
      setUploadingFile(false);
    }
  };

  const handleSend = async (e?: React.FormEvent, customInput?: string) => {
    if (e) e.preventDefault();
    const rawQuery = (customInput ?? input).trim();
    const currentAttachment = attachedDoc;
    if ((!rawQuery && !currentAttachment) || !orchestratorRef.current || sending || !user) return;

    const attachmentNote = currentAttachment
      ? `I just uploaded "${currentAttachment.metadata.fileName}" (${currentAttachment.metadata.type}) to my Document Vault. Please inspect my documents and help me with it.`
      : '';
    const baseQuery = rawQuery
      ? attachmentNote
        ? `${rawQuery}\n\n${attachmentNote}`
        : rawQuery
      : attachmentNote;
    const languageHint =
      lang !== 'en'
        ? `[Respond in ${languageMeta.name} (${languageMeta.nativeName}), keeping scheme names and currency figures clear]\n`
        : '';
    const query = `${languageHint}${baseQuery}`;

    setInput('');
    setAttachedDoc(null);
    setUploadError(null);
    setSending(true);

    try {
      await orchestratorRef.current.run(query);
    } catch (error) {
      console.error('Dashboard send error:', error);
    } finally {
      setSending(false);
      const updated = await getAgentSession(user.uid);
      if (updated) {
        setSession(updated);
        if (voiceModeRef.current) {
          const lastAssistantMsg = [...updated.history]
            .reverse()
            .find((a) => a.type === 'MESSAGE' && a.role === 'AGENT');
          if (lastAssistantMsg) {
            setSpeakingMessageId(lastAssistantMsg.id);
            speak(lastAssistantMsg.content);
          }
        }
      }
    }
  };

  const handleResetSession = async () => {
    if (!user) return;
    try {
      const reset = await createOrResetAgentSession(user.uid);
      setSession(reset);
      if (orchestratorRef.current) {
        orchestratorRef.current.setSession(reset);
      }
    } catch (e) {
      console.error('Reset session error:', e);
    }
  };

  const renderAction = (action: AgentAction) => {
    switch (action.type) {
      case 'MESSAGE': {
        const isUserMsg =
          action.role === 'USER' ||
          (action.role === undefined &&
            (action.content.startsWith('Help me') ||
              action.content.toLowerCase().startsWith('what') ||
              action.content.toLowerCase().startsWith('do i') ||
              action.content.toLowerCase().startsWith('check') ||
              action.content.toLowerCase().startsWith('how')));

        const displayContent = isUserMsg
          ? action.content.replace(/^\[Respond in [^\]]+\]\s*/i, '')
          : action.content;

        return (
          <div
            key={action.id}
            className={cn('flex gap-3 my-3', isUserMsg ? 'justify-end' : 'justify-start')}
          >
            <div
              className={cn(
                'px-4 py-3 rounded-xl max-w-[85%] text-sm',
                isUserMsg
                  ? 'bg-[#047857] dark:bg-[#10B981] text-white dark:text-[#090D16] font-medium rounded-br-xs'
                  : 'bg-[#FFFFFF] dark:bg-[#111827] border border-[#E5E7EB] dark:border-white/[0.08] text-[#0F172A] dark:text-[#F8FAFC] rounded-bl-xs leading-relaxed prose prose-sm dark:prose-invert max-w-none'
              )}
            >
              <ReactMarkdown>{displayContent}</ReactMarkdown>
              {!isUserMsg && isTtsSupported && (
                <div className="mt-2 pt-1.5 border-t border-[#E5E7EB]/60 dark:border-white/[0.06] flex justify-end not-prose">
                  <button
                    type="button"
                    onClick={() => {
                      if (isSpeaking && speakingMessageId === action.id) {
                        stopSpeaking();
                        setSpeakingMessageId(null);
                      } else {
                        setSpeakingMessageId(action.id);
                        speak(action.content);
                      }
                    }}
                    aria-label={
                      isSpeaking && speakingMessageId === action.id
                        ? t('dashboard.stopListening')
                        : t('dashboard.listen')
                    }
                    className="min-h-[44px] sm:min-h-0 px-2 sm:px-0 -my-2 sm:my-0 inline-flex items-center gap-1 text-[11px] font-medium text-[#475569] dark:text-[#94A3B8] hover:text-[#047857] dark:hover:text-[#10B981] transition-colors cursor-pointer"
                  >
                    {isSpeaking && speakingMessageId === action.id ? (
                      <>
                        <VolumeX className="w-3.5 h-3.5" />
                        <span>{t('dashboard.stop')}</span>
                      </>
                    ) : (
                      <>
                        <Volume2 className="w-3.5 h-3.5" />
                        <span>{t('dashboard.listen')}</span>
                      </>
                    )}
                  </button>
                </div>
              )}
            </div>
          </div>
        );
      }
      case 'THOUGHT':
        return null;
      case 'TOOL_CALL':
        return null;
      case 'ERROR':
        return (
          <div
            key={action.id}
            className="flex gap-2.5 items-start my-3 p-3.5 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-500/30 rounded-xl"
          >
            <AlertTriangle className="w-4 h-4 text-red-600 dark:text-red-400 shrink-0 mt-0.5" />
            <p className="text-sm text-red-800 dark:text-red-200 font-medium">
              {action.content}
            </p>
          </div>
        );
      default:
        return null;
    }
  };

  if (loading) {
    return (
      <Layout>
        <div className="flex-1 h-full flex items-center justify-center">
          <Loader2 className="w-7 h-7 animate-spin text-[#047857] dark:text-[#10B981]" />
        </div>
      </Layout>
    );
  }

  return (
    <Layout>
      <div className="grid grid-cols-1 lg:grid-cols-[360px_1fr] xl:grid-cols-[380px_1fr] gap-5 flex-1 lg:h-full lg:min-h-0">
        {/* LEFT CONTEXT COLUMN */}
        <div className="flex flex-col gap-4 lg:h-full lg:min-h-0 lg:overflow-y-auto lg:pr-1">
          {/* 1. Top Recommended Benefit */}
          {topAction && (
            <div className="rounded-xl border border-[#E5E7EB] dark:border-white/[0.08] bg-[#FFFFFF] dark:bg-[#111827] p-4 sm:p-5">
              <div className="flex items-center justify-between gap-2 mb-2.5">
                <span className="font-mono text-[10px] font-medium uppercase tracking-wider px-2 py-0.5 rounded bg-emerald-50 dark:bg-emerald-950/60 text-[#047857] dark:text-[#10B981] border border-emerald-200/70 dark:border-emerald-500/20">
                  {t('dashboard.topRecommended')}
                </span>
                <span className="font-mono text-[11px] font-medium text-[#047857] dark:text-[#10B981]">
                  {topAction.result.confidenceLevel} {t('dashboard.matchSuffix')}
                </span>
              </div>

              <h3 className="font-display text-[15px] font-bold text-[#0F172A] dark:text-[#F8FAFC] leading-snug">
                {topAction.benefit.title}
              </h3>

              <p className="mt-1.5 text-xs text-[#475569] dark:text-[#94A3B8] leading-relaxed">
                {topAction.benefit.issuer} ·{' '}
                <span className="font-mono font-medium text-[#0F172A] dark:text-[#F8FAFC]">
                  {topAction.benefit.benefitAmount}
                </span>
              </p>

              <div className="mt-2 flex flex-wrap items-center gap-2">
                <SourceTrustBadge benefit={topAction.benefit} />
                <DocumentReadinessBadge
                  requiredDocuments={topAction.benefit.requiredDocuments}
                  uploadedDocs={vaultDocs}
                />
              </div>

              {topAction.matchReason && (
                <p className="mt-2.5 text-[11px] font-medium text-[#047857] dark:text-[#10B981] bg-emerald-50/70 dark:bg-emerald-950/40 border border-emerald-200/60 dark:border-emerald-500/20 rounded-lg px-2.5 py-1.5 leading-snug">
                  {topAction.matchReason}
                </p>
              )}

              <div className="mt-3">
                <BenefitSharePrintActions
                  benefit={topAction.benefit}
                  eligibilityResult={topAction.result}
                  uploadedDocs={vaultDocs}
                  matchReason={topAction.matchReason}
                  compact
                />
              </div>

              {extraRecommendations.length > 0 && (
                <div className="mt-3 pt-2.5 border-t border-[#E5E7EB]/70 dark:border-white/[0.06] space-y-1.5">
                  {extraRecommendations.map((rec) => (
                    <button
                      key={rec.benefit.id}
                      type="button"
                      onClick={() => navigate('/opportunities')}
                      className="w-full text-left flex items-center justify-between gap-2 text-[11px] text-[#475569] dark:text-[#94A3B8] hover:text-[#047857] dark:hover:text-[#10B981] transition-colors cursor-pointer"
                    >
                      <span className="truncate font-medium">{rec.benefit.title}</span>
                      <span className="font-mono text-[10px] shrink-0 text-[#047857] dark:text-[#10B981]">
                        {rec.matchesPreference ? '★ ' : ''}
                        {rec.result.status === 'Eligible' ? 'Eligible' : 'Likely'}
                      </span>
                    </button>
                  ))}
                </div>
              )}

              <div className="mt-4 pt-3 border-t border-[#E5E7EB] dark:border-white/[0.08] flex items-center justify-between gap-2">
                <span className="font-mono text-[11px] text-[#475569] dark:text-[#94A3B8]">
                  {t('dashboard.duePrefix')} {topAction.benefit.deadline}
                </span>
                <button
                  type="button"
                  onClick={() => navigate('/opportunities')}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-[#047857] hover:bg-[#065F46] dark:bg-[#10B981] dark:hover:bg-[#059669] text-white dark:text-[#090D16] transition-colors cursor-pointer"
                >
                  {t('dashboard.reviewAndApply')}
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          )}

          {/* 2. High-Priority Task */}
          {topTask && (
            <div className="rounded-xl border border-[#E5E7EB] dark:border-white/[0.08] bg-[#FFFFFF] dark:bg-[#111827] p-4 sm:p-5">
              <div className="flex items-center justify-between gap-2 mb-2">
                <div className="flex items-center gap-2">
                  <ListTodo className="w-4 h-4 text-[#475569] dark:text-[#94A3B8]" />
                  <span className="font-mono text-[11px] font-medium uppercase tracking-wider text-[#475569] dark:text-[#94A3B8]">
                    {t('dashboard.highPriorityTask')}
                  </span>
                </div>
                <span
                  className={cn(
                    'font-mono text-[10px] font-medium px-2 py-0.5 rounded uppercase',
                    PRIORITY_COLORS[topTask.priority]
                  )}
                >
                  {topTask.priority}
                </span>
              </div>

              <p className="text-sm font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
                {topTask.title}
              </p>
              <p className="mt-1 text-xs text-[#475569] dark:text-[#94A3B8] leading-relaxed">
                {topTask.description}
              </p>

              <button
                type="button"
                onClick={() => navigate('/tasks')}
                className="mt-3.5 w-full py-2 px-3 rounded-lg text-xs font-semibold border border-[#E5E7EB] dark:border-white/[0.08] bg-[#FAF9F6] dark:bg-[#161F33] text-[#0F172A] dark:text-[#F8FAFC] hover:border-[#047857]/40 dark:hover:border-[#10B981]/40 transition-colors cursor-pointer"
              >
                {t('dashboard.openTasksWorkspace')}
              </button>
            </div>
          )}

          {/* 3. Upcoming Renewals */}
          {upcomingRenewals.length > 0 && (
            <div className="rounded-xl border border-[#E5E7EB] dark:border-white/[0.08] bg-[#FFFFFF] dark:bg-[#111827] p-4 sm:p-5">
              <div className="flex items-center justify-between gap-2 mb-3">
                <span className="font-mono text-[11px] font-medium uppercase tracking-wider text-[#475569] dark:text-[#94A3B8] flex items-center gap-1.5">
                  <Activity className="w-3.5 h-3.5 text-[#047857] dark:text-[#10B981]" />
                  {t('dashboard.upcomingRenewals')}
                </span>
                <span className="font-mono text-[11px] font-medium text-[#047857] dark:text-[#10B981]">
                  {upcomingRenewals.length} {t('dashboard.activeCountSuffix')}
                </span>
              </div>

              <div className="space-y-2.5">
                {upcomingRenewals.map((app) => (
                  <div
                    key={app.id}
                    onClick={() => navigate('/applications')}
                    className="p-3 rounded-lg border border-[#E5E7EB] dark:border-white/[0.08] bg-[#FAF9F6] dark:bg-[#161F33] cursor-pointer hover:border-[#047857]/40 dark:hover:border-[#10B981]/40 transition-colors"
                  >
                    <div className="flex justify-between items-center gap-2 mb-1.5">
                      <span
                        className={cn(
                          'font-mono text-[10px] font-medium uppercase tracking-wider px-1.5 py-0.5 rounded border',
                          app.renewalStatus === 'UPCOMING'
                            ? 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-500/30'
                            : app.renewalStatus === 'OPEN'
                              ? 'bg-red-50 text-red-700 border-red-200 dark:bg-red-950/50 dark:text-red-300 dark:border-red-500/30'
                              : 'bg-[#FFFFFF] text-[#475569] border-[#E5E7EB] dark:bg-[#111827] dark:text-[#94A3B8] dark:border-white/[0.08]'
                        )}
                      >
                        {app.renewalStatus.replace('_', ' ')}
                      </span>
                      <span className="font-mono text-[11px] text-[#475569] dark:text-[#94A3B8]">
                        {t('dashboard.duePrefix')} {app.renewalDeadline || t('dashboard.upcoming')}
                      </span>
                    </div>

                    <div className="w-full h-1.5 bg-[#E5E7EB] dark:bg-white/[0.08] rounded-full mb-2 overflow-hidden">
                      <motion.div
                        initial={{ width: 0 }}
                        animate={{
                          width:
                            app.renewalStatus === 'OPEN'
                              ? '100%'
                              : app.renewalStatus === 'UPCOMING'
                                ? '85%'
                                : '30%',
                        }}
                        transition={{ duration: 0.8, ease: 'easeOut' }}
                        className={cn(
                          'h-full rounded-full',
                          app.renewalStatus === 'OPEN'
                            ? 'bg-red-500'
                            : app.renewalStatus === 'UPCOMING'
                              ? 'bg-amber-500'
                              : 'bg-[#047857] dark:bg-[#10B981]'
                        )}
                      />
                    </div>

                    <p className="text-[13px] font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
                      {app.benefitTitle}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* 4. At a Glance Compact Summary */}
          <div className="rounded-xl border border-[#E5E7EB] dark:border-white/[0.08] bg-[#FFFFFF] dark:bg-[#111827] p-4 sm:p-5 lg:mt-auto">
            <p className="font-mono text-[10px] font-medium uppercase tracking-wider text-[#475569] dark:text-[#94A3B8] mb-3">
              {t('dashboard.atAGlance')}
            </p>

            <div
              onClick={() => navigate('/profile')}
              className="flex items-center gap-3.5 mb-3 p-3 rounded-lg border border-[#E5E7EB] dark:border-white/[0.08] bg-[#FAF9F6] dark:bg-[#161F33] cursor-pointer hover:border-[#047857]/40 dark:hover:border-[#10B981]/40 transition-colors"
            >
              <div className="relative w-11 h-11 shrink-0">
                <svg className="w-11 h-11 -rotate-90" viewBox="0 0 36 36">
                  <path
                    className="text-[#E5E7EB] dark:text-white/[0.08] stroke-current"
                    strokeWidth="3"
                    fill="none"
                    d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831"
                  />
                  <motion.path
                    className="text-[#047857] dark:text-[#10B981] stroke-current"
                    strokeWidth="3"
                    strokeLinecap="round"
                    fill="none"
                    strokeDasharray={`${stats.profileDone}, 100`}
                    d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831"
                    initial={{ strokeDasharray: '0, 100' }}
                    animate={{ strokeDasharray: `${stats.profileDone}, 100` }}
                    transition={{ duration: 1, ease: 'easeOut' }}
                  />
                </svg>
                <div className="absolute inset-0 flex items-center justify-center">
                  <span className="font-mono text-[10px] font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
                    {stats.profileDone}%
                  </span>
                </div>
              </div>
              <div className="min-w-0">
                <p className="text-xs font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
                  {t('dashboard.profileCompleteness')}
                </p>
                <p className="text-[11px] text-[#475569] dark:text-[#94A3B8]">
                  {t('dashboard.completeProfileHint')}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div
                onClick={() => navigate('/applications')}
                className="p-3 rounded-lg border border-[#E5E7EB] dark:border-white/[0.08] bg-[#FAF9F6] dark:bg-[#161F33] cursor-pointer hover:border-[#047857]/40 dark:hover:border-[#10B981]/40 transition-colors text-center"
              >
                <div className="font-mono text-lg font-bold text-[#0F172A] dark:text-[#F8FAFC] tabular-nums">
                  {stats.apps}
                </div>
                <div className="font-mono text-[10px] uppercase tracking-wider text-[#475569] dark:text-[#94A3B8]">
                  {t('dashboard.trackedSchemes')}
                </div>
              </div>
              <div
                onClick={() => navigate('/vault')}
                className="p-3 rounded-lg border border-[#E5E7EB] dark:border-white/[0.08] bg-[#FAF9F6] dark:bg-[#161F33] cursor-pointer hover:border-[#047857]/40 dark:hover:border-[#10B981]/40 transition-colors text-center"
              >
                <div className="font-mono text-lg font-bold text-[#0F172A] dark:text-[#F8FAFC] tabular-nums">
                  {stats.docs}
                </div>
                <div className="font-mono text-[10px] uppercase tracking-wider text-[#475569] dark:text-[#94A3B8]">
                  {t('dashboard.uploadedDocs')}
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* RIGHT PRIMARY COLUMN: ZERO-JUMP AGENT WORKSPACE */}
        <section
          aria-label={t('dashboard.agentWorkspace')}
          className="flex flex-col rounded-2xl border border-[#E5E7EB] dark:border-white/[0.08] bg-[#FFFFFF] dark:bg-[#111827] overflow-hidden min-h-[520px] lg:min-h-0 lg:h-full"
        >
          {/* Pinned Header Bar */}
          <div className="shrink-0 px-4 sm:px-5 py-3.5 border-b border-[#E5E7EB] dark:border-white/[0.08] bg-[#FFFFFF] dark:bg-[#111827] flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-8 h-8 rounded-lg border border-[#E5E7EB] dark:border-white/[0.12] bg-[#FAF9F6] dark:bg-[#090D16] p-1 flex items-center justify-center shrink-0">
                <Logo className="w-full h-full" />
              </div>
              <div className="min-w-0">
                <h2 className="font-display text-[15px] font-bold text-[#0F172A] dark:text-[#F8FAFC] leading-tight">
                  {t('dashboard.agentWorkspace')}
                </h2>
                <p className="font-mono text-[11px] text-[#047857] dark:text-[#10B981] flex items-center gap-1.5 mt-0.5">
                  {session?.status === 'PLANNING' ? (
                    <>
                      <Loader2 className="w-3 h-3 animate-spin" />
                      <span>{t('dashboard.statusPlanning')}</span>
                    </>
                  ) : session?.status === 'EXECUTING' ? (
                    <>
                      <Loader2 className="w-3 h-3 animate-spin" />
                      <span>{t('dashboard.statusExecuting')}</span>
                    </>
                  ) : (
                    <>
                      <span className="w-1.5 h-1.5 rounded-full bg-[#047857] dark:bg-[#10B981]" />
                      <span>{t('dashboard.statusReady')}</span>
                    </>
                  )}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {isTtsSupported && isSpeaking && (
                <button
                  type="button"
                  onClick={() => {
                    stopSpeaking();
                    setSpeakingMessageId(null);
                  }}
                  title={t('dashboard.stop')}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-500/30 transition-colors cursor-pointer"
                >
                  <VolumeX className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">{t('dashboard.stop')}</span>
                </button>
              )}

              {isTtsSupported && (
                <button
                  type="button"
                  onClick={() => {
                    const next = !voiceMode;
                    setVoiceMode(next);
                    if (!next && isSpeaking) {
                      stopSpeaking();
                      setSpeakingMessageId(null);
                    }
                  }}
                  title={voiceMode ? t('dashboard.voiceOnTitle') : t('dashboard.voiceOffTitle')}
                  className={cn(
                    'inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium border transition-colors cursor-pointer',
                    voiceMode
                      ? 'bg-[#047857]/10 dark:bg-[#10B981]/15 text-[#047857] dark:text-[#10B981] border-[#047857]/30 dark:border-[#10B981]/30'
                      : 'text-[#475569] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-[#F8FAFC] bg-[#FAF9F6] dark:bg-[#161F33] border-[#E5E7EB] dark:border-white/[0.08]',
                  )}
                >
                  {voiceMode ? (
                    <Volume2 className="w-3.5 h-3.5" />
                  ) : (
                    <VolumeX className="w-3.5 h-3.5" />
                  )}
                  <span className="hidden sm:inline">
                    {voiceMode ? t('dashboard.voiceOn') : t('dashboard.voiceOff')}
                  </span>
                </button>
              )}

              <button
                type="button"
                onClick={handleResetSession}
                title={t('dashboard.resetConversation')}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium text-[#475569] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-[#F8FAFC] bg-[#FAF9F6] dark:bg-[#161F33] border border-[#E5E7EB] dark:border-white/[0.08] transition-colors cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>{t('dashboard.clearChat')}</span>
              </button>
            </div>
          </div>

          {/* Internal Scrollable Transcript Region */}
          <div className="flex-1 min-h-0 overflow-y-auto px-4 sm:px-6 py-4 bg-[#FAF9F6]/70 dark:bg-[#090D16]/60">
            {!session || session.history.length === 0 ? (
              <div className="h-full flex flex-col items-center justify-center text-center py-6 px-2">
                <div className="w-11 h-11 rounded-xl border border-[#E5E7EB] dark:border-white/[0.08] bg-[#FFFFFF] dark:bg-[#111827] p-2 mb-3 flex items-center justify-center">
                  <Logo className="w-full h-full" />
                </div>
                <p className="text-sm text-[#475569] dark:text-[#94A3B8] max-w-md leading-relaxed">
                  {t('dashboard.emptyIntro')}
                </p>

                <div className="flex flex-wrap justify-center gap-2 mt-5 max-w-lg">
                  <button
                    type="button"
                    onClick={() => handleSend(undefined, t('dashboard.chip1Prompt'))}
                    className="px-3.5 py-2 rounded-lg border border-[#E5E7EB] dark:border-white/[0.08] bg-[#FFFFFF] dark:bg-[#111827] text-xs font-medium text-[#0F172A] dark:text-[#F8FAFC] hover:border-[#047857] dark:hover:border-[#10B981] hover:text-[#047857] dark:hover:text-[#10B981] transition-colors cursor-pointer"
                  >
                    &quot;{t('dashboard.chip1Label')}&quot;
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSend(undefined, t('dashboard.chip2Prompt'))}
                    className="px-3.5 py-2 rounded-lg border border-[#E5E7EB] dark:border-white/[0.08] bg-[#FFFFFF] dark:bg-[#111827] text-xs font-medium text-[#0F172A] dark:text-[#F8FAFC] hover:border-[#047857] dark:hover:border-[#10B981] hover:text-[#047857] dark:hover:text-[#10B981] transition-colors cursor-pointer"
                  >
                    &quot;{t('dashboard.chip2Label')}&quot;
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSend(undefined, t('dashboard.chip3Prompt'))}
                    className="px-3.5 py-2 rounded-lg border border-[#E5E7EB] dark:border-white/[0.08] bg-[#FFFFFF] dark:bg-[#111827] text-xs font-medium text-[#0F172A] dark:text-[#F8FAFC] hover:border-[#047857] dark:hover:border-[#10B981] hover:text-[#047857] dark:hover:text-[#10B981] transition-colors cursor-pointer"
                  >
                    &quot;{t('dashboard.chip3Label')}&quot;
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-1 pb-2">
                {session.history.map(renderAction)}
                {session?.status === 'EXECUTING' && (
                  <div className="flex gap-3 my-3">
                    <div className="px-4 py-3 rounded-xl bg-[#FFFFFF] dark:bg-[#111827] border border-[#E5E7EB] dark:border-white/[0.08] rounded-bl-xs">
                      <div className="flex gap-1.5 items-center h-4">
                        <div
                          className="w-1.5 h-1.5 rounded-full bg-[#047857] dark:bg-[#10B981] animate-bounce"
                          style={{ animationDelay: '0ms' }}
                        />
                        <div
                          className="w-1.5 h-1.5 rounded-full bg-[#047857] dark:bg-[#10B981] animate-bounce"
                          style={{ animationDelay: '150ms' }}
                        />
                        <div
                          className="w-1.5 h-1.5 rounded-full bg-[#047857] dark:bg-[#10B981] animate-bounce"
                          style={{ animationDelay: '300ms' }}
                        />
                      </div>
                    </div>
                  </div>
                )}
                <div ref={chatEndRef} />
              </div>
            )}
          </div>

          {/* Pinned Bottom Prompt Composer */}
          <div className="shrink-0 p-4 bg-[#FFFFFF] dark:bg-[#111827] border-t border-[#E5E7EB] dark:border-white/[0.08]">
            {(attachedDoc || isListening || voiceError || uploadError || agentError) && (
              <div className="mb-2.5 flex flex-wrap items-center gap-2">
                {attachedDoc && (
                  <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-lg bg-[#FAF9F6] dark:bg-[#090D16] border border-[#E5E7EB] dark:border-white/[0.12] text-xs">
                    <FileCheck2 className="w-3.5 h-3.5 text-[#047857] dark:text-[#10B981] shrink-0" />
                    <span className="font-medium text-[#0F172A] dark:text-[#F8FAFC] truncate max-w-[160px]">
                      {attachedDoc.metadata.fileName}
                    </span>
                    <span className="font-mono text-[10px] text-[#475569] dark:text-[#94A3B8]">
                      {(attachedDoc.sizeBytes / 1024).toFixed(0)} KB
                    </span>
                    <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-emerald-50 dark:bg-emerald-950/60 text-[#047857] dark:text-[#10B981] border border-emerald-200/70 dark:border-emerald-500/20">
                      {t('dashboard.savedToVault')}
                    </span>
                    <button
                      type="button"
                      onClick={() => setAttachedDoc(null)}
                      aria-label="Remove attachment"
                      className="text-[#475569] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-[#F8FAFC] cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}

                {isListening && (
                  <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200/70 dark:border-emerald-500/30 text-xs text-[#047857] dark:text-[#10B981]">
                    <span className="w-2 h-2 rounded-full bg-[#047857] dark:bg-[#10B981] animate-pulse shrink-0" />
                    <span className="truncate max-w-[260px]">
                      {interimTranscript || t('dashboard.listening')}
                    </span>
                  </div>
                )}

                {(voiceError || uploadError || agentError) && (
                  <div className="inline-flex flex-wrap items-center gap-2 px-2.5 py-1.5 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-500/30 text-xs text-red-700 dark:text-red-300">
                    <span className="truncate max-w-[260px] sm:max-w-[340px]">
                      {voiceError || uploadError || agentError}
                    </span>
                    {agentError && lastFailedQuery && !sending && (
                      <button
                        type="button"
                        onClick={() => {
                          const retryQuery = lastFailedQuery;
                          setAgentError(null);
                          setLastFailedQuery(null);
                          void handleSend(undefined, retryQuery);
                        }}
                        className="min-h-[44px] sm:min-h-0 px-2.5 py-1 rounded-md bg-red-600 hover:bg-red-700 text-white font-semibold transition-colors cursor-pointer"
                      >
                        Retry
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        clearVoiceError();
                        setUploadError(null);
                        setAgentError(null);
                        setLastFailedQuery(null);
                      }}
                      aria-label="Dismiss error"
                      className="min-h-[44px] min-w-[44px] sm:min-h-0 sm:min-w-0 inline-flex items-center justify-center hover:opacity-80 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}
              </div>
            )}

            <input
              ref={fileInputRef}
              type="file"
              accept={ALLOWED_DOCUMENT_EXTENSIONS.join(',')}
              onChange={handleChatFileSelect}
              className="hidden"
            />

            <form onSubmit={handleSend} className="flex gap-2">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={sending || uploadingFile}
                title={t('dashboard.attachTitle')}
                aria-label="Attach file"
                className="h-11 w-11 rounded-lg inline-flex items-center justify-center border border-[#E5E7EB] dark:border-white/[0.12] bg-[#FAF9F6] dark:bg-[#090D16] text-[#475569] dark:text-[#94A3B8] hover:text-[#047857] dark:hover:text-[#10B981] hover:border-[#047857] dark:hover:border-[#10B981] disabled:opacity-50 transition-colors cursor-pointer shrink-0"
              >
                {uploadingFile ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Paperclip className="w-4 h-4" />
                )}
              </button>

              <input
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder={t('dashboard.inputPlaceholder')}
                disabled={sending}
                className="flex-1 min-w-0 h-11 px-3.5 rounded-lg text-sm border border-[#E5E7EB] dark:border-white/[0.12] bg-[#FAF9F6] dark:bg-[#090D16] text-[#0F172A] dark:text-[#F8FAFC] placeholder:text-[#94A3B8] dark:placeholder:text-[#64748B] focus:outline-none focus:ring-2 focus:ring-[#047857]/20 dark:focus:ring-[#10B981]/25 focus:border-[#047857] dark:focus:border-[#10B981] disabled:opacity-50 transition-colors"
              />

              {isSttSupported && (
                <button
                  type="button"
                  onClick={() => (isListening ? stopListening() : startListening())}
                  disabled={sending}
                  title={isListening ? t('dashboard.stopListening') : t('dashboard.speakMessage')}
                  aria-label={isListening ? t('dashboard.stopListening') : t('dashboard.speakMessage')}
                  className={cn(
                    'h-11 w-11 rounded-lg inline-flex items-center justify-center border transition-colors cursor-pointer shrink-0 disabled:opacity-50',
                    isListening
                      ? 'bg-[#047857]/10 dark:bg-[#10B981]/15 border-[#047857] dark:border-[#10B981] text-[#047857] dark:text-[#10B981]'
                      : 'border-[#E5E7EB] dark:border-white/[0.12] bg-[#FAF9F6] dark:bg-[#090D16] text-[#475569] dark:text-[#94A3B8] hover:text-[#047857] dark:hover:text-[#10B981] hover:border-[#047857] dark:hover:border-[#10B981]',
                  )}
                >
                  {isListening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
                </button>
              )}

              <button
                type="submit"
                disabled={sending || (!input.trim() && !attachedDoc)}
                aria-label="Send message"
                className="h-11 px-4 rounded-lg inline-flex items-center justify-center bg-[#047857] hover:bg-[#065F46] dark:bg-[#10B981] dark:hover:bg-[#059669] text-white dark:text-[#090D16] disabled:opacity-50 disabled:cursor-not-allowed transition-colors cursor-pointer shrink-0"
              >
                {sending ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Send className="w-4 h-4" />
                )}
              </button>
            </form>
            <p className="font-mono text-[10px] text-center text-[#475569] dark:text-[#94A3B8] mt-2.5">
              {t('dashboard.footerDisclaimer')}
            </p>
          </div>
        </section>
      </div>
    </Layout>
  );
}
