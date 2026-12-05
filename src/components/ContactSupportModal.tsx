import React, { useEffect, useState } from 'react';
import { CheckCircle2, LifeBuoy, Loader2, Send, X } from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import { useLanguage } from '../hooks/useLanguage';
import { submitSupportTicket, type SupportTopic } from '../services/emailService';
import type { TranslationKey } from '../i18n/translations';

interface ContactSupportModalProps {
  isOpen: boolean;
  onClose: () => void;
  source?: string;
}

const SUPPORT_TOPICS: Array<{ value: SupportTopic; labelKey: TranslationKey }> = [
  { value: 'Account & Vault', labelKey: 'support.topicAccount' },
  { value: 'Scheme Eligibility', labelKey: 'support.topicEligibility' },
  { value: 'Technical Issue', labelKey: 'support.topicTechnical' },
  { value: 'Other', labelKey: 'support.topicOther' },
];

export function ContactSupportModal({
  isOpen,
  onClose,
  source = 'app',
}: ContactSupportModalProps) {
  const { user, userProfile } = useAuth();
  const { t } = useLanguage();

  const defaultName = userProfile?.displayName || user?.displayName || '';
  const defaultEmail = user?.email || '';

  const [nameInput, setNameInput] = useState<string | null>(null);
  const [emailInput, setEmailInput] = useState<string | null>(null);
  const [topic, setTopic] = useState<SupportTopic>('Account & Vault');
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [submitted, setSubmitted] = useState(false);

  const name = nameInput ?? defaultName;
  const email = emailInput ?? defaultEmail;

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !submitting) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, submitting, onClose]);

  if (!isOpen) return null;

  const handleClose = () => {
    if (submitting) return;
    setSubmitted(false);
    setError('');
    onClose();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (!name.trim()) {
      setError(t('support.errName'));
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim())) {
      setError(t('support.errEmail'));
      return;
    }
    if (message.trim().length < 5) {
      setError(t('support.errMessage'));
      return;
    }

    setSubmitting(true);
    try {
      await submitSupportTicket({
        name,
        email,
        topic,
        message,
        source,
      });
      setSubmitted(true);
      setMessage('');
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to send support message. Please try again.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#0F172A]/45 dark:bg-black/65 backdrop-blur-xs"
      onClick={handleClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="contact-support-title"
    >
      <div
        className="w-full max-w-lg rounded-2xl border border-[#E5E7EB] dark:border-white/[0.1] bg-[#FFFFFF] dark:bg-[#111827] shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-6 py-5 border-b border-[#E5E7EB] dark:border-white/[0.08] bg-[#FAF9F6] dark:bg-[#090D16] flex items-start justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="w-9 h-9 rounded-xl border border-[#047857]/20 dark:border-[#10B981]/30 bg-[#047857]/10 dark:bg-[#10B981]/15 flex items-center justify-center shrink-0 mt-0.5">
              <LifeBuoy className="w-4 h-4 text-[#047857] dark:text-[#10B981]" />
            </div>
            <div>
              <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#047857] dark:text-[#10B981] font-semibold">
                {t('support.eyebrow')}
              </p>
              <h2
                id="contact-support-title"
                className="font-display text-xl font-bold tracking-tight text-[#0F172A] dark:text-[#F8FAFC] mt-0.5"
              >
                {t('support.title')}
              </h2>
            </div>
          </div>

          <button
            type="button"
            onClick={handleClose}
            disabled={submitting}
            aria-label={t('common.close')}
            className="w-8 h-8 rounded-lg inline-flex items-center justify-center border border-[#E5E7EB] dark:border-white/[0.08] bg-[#FFFFFF] dark:bg-[#111827] text-[#475569] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-[#F8FAFC] transition-colors cursor-pointer disabled:opacity-50"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {submitted ? (
          <div className="p-6 sm:p-7 space-y-5">
            <div className="rounded-xl border border-[#047857]/25 dark:border-[#10B981]/30 bg-[#047857]/5 dark:bg-[#10B981]/10 p-5 flex items-start gap-3.5">
              <CheckCircle2 className="w-5 h-5 text-[#047857] dark:text-[#10B981] shrink-0 mt-0.5" />
              <div>
                <h3 className="text-sm font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
                  {t('support.receivedTitle')}
                </h3>
                <p className="text-xs leading-relaxed text-[#475569] dark:text-[#94A3B8] mt-1">
                  {t('support.receivedDesc')}{' '}
                  <span className="font-mono text-[#0F172A] dark:text-[#F8FAFC]">{email}</span>.
                </p>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setSubmitted(false)}
                className="px-4 py-2 rounded-xl text-xs font-semibold border border-[#E5E7EB] dark:border-white/[0.1] text-[#475569] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-[#F8FAFC] transition-colors cursor-pointer"
              >
                {t('support.sendAnother')}
              </button>
              <button
                type="button"
                onClick={handleClose}
                className="px-4 py-2 rounded-xl text-xs font-semibold bg-[#047857] hover:bg-[#065F46] dark:bg-[#10B981] dark:hover:bg-[#059669] text-white dark:text-[#090D16] transition-colors cursor-pointer"
              >
                {t('common.done')}
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="p-6 space-y-4">
            {error && (
              <div
                role="alert"
                className="rounded-xl border border-red-200 dark:border-red-500/30 bg-red-50 dark:bg-red-950/30 px-3.5 py-2.5 text-xs font-medium text-red-700 dark:text-red-300"
              >
                {error}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label
                  htmlFor="support-name"
                  className="block font-mono text-[11px] uppercase tracking-wider text-[#475569] dark:text-[#94A3B8] mb-1.5"
                >
                  {t('support.name')}
                </label>
                <input
                  id="support-name"
                  type="text"
                  value={name}
                  onChange={(e) => setNameInput(e.target.value)}
                  placeholder={t('support.namePlaceholder')}
                  maxLength={120}
                  disabled={submitting}
                  required
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#E5E7EB] dark:border-white/[0.1] bg-[#FAF9F6] dark:bg-[#090D16] text-sm text-[#0F172A] dark:text-[#F8FAFC] placeholder-[#94A3B8] focus:outline-none focus:ring-2 focus:ring-[#047857]/30 dark:focus:ring-[#10B981]/30 focus:border-[#047857] dark:focus:border-[#10B981] transition-colors"
                />
              </div>

              <div>
                <label
                  htmlFor="support-email"
                  className="block font-mono text-[11px] uppercase tracking-wider text-[#475569] dark:text-[#94A3B8] mb-1.5"
                >
                  {t('support.email')}
                </label>
                <input
                  id="support-email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmailInput(e.target.value)}
                  placeholder="you@example.com"
                  maxLength={254}
                  disabled={submitting}
                  required
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#E5E7EB] dark:border-white/[0.1] bg-[#FAF9F6] dark:bg-[#090D16] text-sm text-[#0F172A] dark:text-[#F8FAFC] placeholder-[#94A3B8] focus:outline-none focus:ring-2 focus:ring-[#047857]/30 dark:focus:ring-[#10B981]/30 focus:border-[#047857] dark:focus:border-[#10B981] transition-colors"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="support-topic"
                className="block font-mono text-[11px] uppercase tracking-wider text-[#475569] dark:text-[#94A3B8] mb-1.5"
              >
                {t('support.topic')}
              </label>
              <select
                id="support-topic"
                value={topic}
                onChange={(e) => setTopic(e.target.value as SupportTopic)}
                disabled={submitting}
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#E5E7EB] dark:border-white/[0.1] bg-[#FAF9F6] dark:bg-[#090D16] text-sm text-[#0F172A] dark:text-[#F8FAFC] focus:outline-none focus:ring-2 focus:ring-[#047857]/30 dark:focus:ring-[#10B981]/30 focus:border-[#047857] dark:focus:border-[#10B981] transition-colors"
              >
                {SUPPORT_TOPICS.map((item) => (
                  <option key={item.value} value={item.value}>
                    {t(item.labelKey)}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label
                  htmlFor="support-message"
                  className="block font-mono text-[11px] uppercase tracking-wider text-[#475569] dark:text-[#94A3B8]"
                >
                  {t('support.message')}
                </label>
                <span className="font-mono text-[10px] text-[#94A3B8]">
                  {message.length}/4000
                </span>
              </div>
              <textarea
                id="support-message"
                rows={4}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder={t('support.messagePlaceholder')}
                maxLength={4000}
                disabled={submitting}
                required
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#E5E7EB] dark:border-white/[0.1] bg-[#FAF9F6] dark:bg-[#090D16] text-sm text-[#0F172A] dark:text-[#F8FAFC] placeholder-[#94A3B8] focus:outline-none focus:ring-2 focus:ring-[#047857]/30 dark:focus:ring-[#10B981]/30 focus:border-[#047857] dark:focus:border-[#10B981] transition-colors resize-none"
              />
            </div>

            <div className="pt-1 flex items-center justify-between gap-3">
              <p className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                {t('support.footerNote')}
              </p>
              <button
                type="submit"
                disabled={submitting}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-semibold bg-[#047857] hover:bg-[#065F46] dark:bg-[#10B981] dark:hover:bg-[#059669] text-white dark:text-[#090D16] transition-colors cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed shrink-0"
              >
                {submitting ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>{t('support.sending')}</span>
                  </>
                ) : (
                  <>
                    <Send className="w-3.5 h-3.5" />
                    <span>{t('support.sendMessage')}</span>
                  </>
                )}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
