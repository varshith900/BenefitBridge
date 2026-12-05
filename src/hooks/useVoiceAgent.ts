import { useCallback, useEffect, useRef, useState } from 'react';

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  length: number;
  [index: number]: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionResultListLike {
  length: number;
  [index: number]: SpeechRecognitionResultLike;
}

interface SpeechRecognitionEventLike extends Event {
  resultIndex: number;
  results: SpeechRecognitionResultListLike;
}

interface SpeechRecognitionErrorEventLike extends Event {
  error: string;
}

interface SpeechRecognitionInstance extends EventTarget {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  onstart: (() => void) | null;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

type SpeechRecognitionConstructor = new () => SpeechRecognitionInstance;

interface UseVoiceAgentOptions {
  locale?: string;
  onFinalTranscript?: (transcript: string) => void;
}

function getSpeechRecognitionCtor(): SpeechRecognitionConstructor | null {
  if (typeof window === 'undefined') return null;
  const win = window as unknown as {
    SpeechRecognition?: SpeechRecognitionConstructor;
    webkitSpeechRecognition?: SpeechRecognitionConstructor;
  };
  return win.SpeechRecognition || win.webkitSpeechRecognition || null;
}

/**
 * Strips Markdown syntax so TTS reads responses naturally.
 */
export function stripMarkdownForSpeech(markdown: string): string {
  return markdown
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/(\*\*|__)(.*?)\1/g, '$2')
    .replace(/(\*|_)(.*?)\1/g, '$2')
    .replace(/~~(.*?)~~/g, '$1')
    .replace(/^\s*[-*+]\s+/gm, '')
    .replace(/^\s*\d+\.\s+/gm, '')
    .replace(/^\s*>\s?/gm, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function selectEnglishVoice(voices: SpeechSynthesisVoice[]): SpeechSynthesisVoice | null {
  if (!voices.length) return null;
  const preferredLangs = ['en-IN', 'en-GB', 'en-US'];
  for (const lang of preferredLangs) {
    const match = voices.find((v) => v.lang.toLowerCase() === lang.toLowerCase() && !v.localService)
      || voices.find((v) => v.lang.toLowerCase() === lang.toLowerCase());
    if (match) return match;
  }
  return voices.find((v) => v.lang.toLowerCase().startsWith('en')) || null;
}

function selectVoiceForLocale(
  voices: SpeechSynthesisVoice[],
  targetLocale: string,
): SpeechSynthesisVoice | null {
  if (!voices.length) return null;
  const normalized = targetLocale.toLowerCase();
  const base = normalized.split('-')[0];

  // 1. Exact locale match (cloud voice preferred, then local)
  const exactMatch =
    voices.find((v) => v.lang.toLowerCase() === normalized && !v.localService) ||
    voices.find((v) => v.lang.toLowerCase() === normalized);
  if (exactMatch) return exactMatch;

  // 2. Base language match (e.g. hi -> hi-IN)
  const baseMatch =
    voices.find(
      (v) =>
        (v.lang.toLowerCase() === base || v.lang.toLowerCase().startsWith(`${base}-`)) &&
        !v.localService,
    ) ||
    voices.find(
      (v) => v.lang.toLowerCase() === base || v.lang.toLowerCase().startsWith(`${base}-`),
    );
  if (baseMatch) return baseMatch;

  // 3. Graceful fallback to English voice (en-IN preferred)
  return selectEnglishVoice(voices);
}

export function useVoiceAgent(options?: UseVoiceAgentOptions) {
  const targetLocale = options?.locale || 'en-IN';
  const onFinalTranscriptRef = useRef(options?.onFinalTranscript);
  useEffect(() => {
    onFinalTranscriptRef.current = options?.onFinalTranscript;
  }, [options?.onFinalTranscript]);

  const [isListening, setIsListening] = useState(false);
  const [interimTranscript, setInterimTranscript] = useState('');
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [voiceError, setVoiceError] = useState<string | null>(null);

  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);
  const finalBufferRef = useRef('');
  const langFallbackTriedRef = useRef(false);

  const isSttSupported = typeof window !== 'undefined' && Boolean(getSpeechRecognitionCtor());
  const isTtsSupported = typeof window !== 'undefined' && 'speechSynthesis' in window;

  const stopListening = useCallback(() => {
    const recognition = recognitionRef.current;
    if (recognition) {
      try {
        recognition.stop();
      } catch {
        // Ignore if already stopped
      }
    }
  }, []);

  const startListening = useCallback(() => {
    setVoiceError(null);
    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) {
      setVoiceError('Speech recognition is not supported in this browser.');
      return;
    }

    if (recognitionRef.current) {
      try {
        recognitionRef.current.abort();
      } catch {
        // Ignore
      }
      recognitionRef.current = null;
    }

    const launchRecognition = (lang: string) => {
      const recognition = new Ctor();
      recognition.lang = lang;
      recognition.continuous = false;
      recognition.interimResults = true;
      recognition.maxAlternatives = 1;

      finalBufferRef.current = '';
      setInterimTranscript('');

      recognition.onstart = () => {
        setIsListening(true);
      };

      recognition.onresult = (event: SpeechRecognitionEventLike) => {
        let interim = '';
        let finalText = '';

        for (let i = event.resultIndex; i < event.results.length; i += 1) {
          const result = event.results[i];
          const text = result[0]?.transcript || '';
          if (result.isFinal) {
            finalText += text;
          } else {
            interim += text;
          }
        }

        if (finalText) {
          finalBufferRef.current = `${finalBufferRef.current} ${finalText}`.trim();
        }
        setInterimTranscript(interim.trim() || finalBufferRef.current);
      };

      recognition.onerror = (event: SpeechRecognitionErrorEventLike) => {
        if (event.error === 'language-not-supported' && !langFallbackTriedRef.current) {
          langFallbackTriedRef.current = true;
          launchRecognition(targetLocale !== 'en-IN' ? 'en-IN' : 'en-US');
          return;
        }

        if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
          setVoiceError('Microphone permission denied. Please allow mic access in your browser.');
        } else if (event.error === 'no-speech') {
          setVoiceError('No speech detected. Please try again.');
        } else if (event.error !== 'aborted') {
          setVoiceError(`Voice input error: ${event.error}`);
        }
        setIsListening(false);
        setInterimTranscript('');
      };

      recognition.onend = () => {
        setIsListening(false);
        const completed = finalBufferRef.current.trim();
        finalBufferRef.current = '';
        setInterimTranscript('');
        recognitionRef.current = null;

        if (completed && onFinalTranscriptRef.current) {
          onFinalTranscriptRef.current(completed);
        }
      };

      recognitionRef.current = recognition;
      try {
        recognition.start();
      } catch {
        setIsListening(false);
        setVoiceError('Unable to start microphone. Please try again.');
      }
    };

    langFallbackTriedRef.current = false;
    launchRecognition(targetLocale);
  }, [targetLocale]);

  const stopSpeaking = useCallback(() => {
    if (!isTtsSupported) return;
    window.speechSynthesis.cancel();
    setIsSpeaking(false);
  }, [isTtsSupported]);

  const speak = useCallback(
    (text: string) => {
      if (!isTtsSupported) return;
      const cleanText = stripMarkdownForSpeech(text);
      if (!cleanText) return;

      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(cleanText);
      const voices = window.speechSynthesis.getVoices();
      const selectedVoice = selectVoiceForLocale(voices, targetLocale);
      if (selectedVoice) {
        utterance.voice = selectedVoice;
        utterance.lang = selectedVoice.lang;
      } else {
        utterance.lang = 'en-IN';
      }
      utterance.rate = 1.02;

      utterance.onstart = () => setIsSpeaking(true);
      utterance.onend = () => setIsSpeaking(false);
      utterance.onerror = () => setIsSpeaking(false);

      window.speechSynthesis.speak(utterance);
    },
    [isTtsSupported, targetLocale],
  );

  useEffect(() => {
    return () => {
      if (recognitionRef.current) {
        try {
          recognitionRef.current.abort();
        } catch {
          // Ignore
        }
        recognitionRef.current = null;
      }
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  return {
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
    clearVoiceError: () => setVoiceError(null),
  };
}
