import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AlertCircle, CheckCircle2, FileUp, Loader2, PlayCircle } from 'lucide-react';
import type { Benefit, EligibilityResult } from '../../types/benefit';
import type { DocumentMetadata } from '../../types/document';
import { computeDocumentReadiness } from '../../lib/documentReadiness';
import { createApplication, getApplicationForBenefit } from '../../services/applicationService';
import { createDeadlineReminderTask, createDocumentUploadTask } from '../../services/taskService';
import { useAuth } from '../../hooks/useAuth';
import { useLanguage } from '../../hooks/useLanguage';
import { cn } from '../../lib/utils';

interface DocumentReadinessBadgeProps {
  requiredDocuments: string[] | undefined;
  uploadedDocs: DocumentMetadata[];
  className?: string;
}

export function DocumentReadinessBadge({
  requiredDocuments,
  uploadedDocs,
  className,
}: DocumentReadinessBadgeProps) {
  const { t } = useLanguage();
  const { matchedDocs, totalRequired, readinessPercent } = computeDocumentReadiness(
    requiredDocuments,
    uploadedDocs,
  );

  if (totalRequired === 0) return null;

  const isFull = readinessPercent === 100;
  const isPartial = readinessPercent > 0 && readinessPercent < 100;

  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold border',
        isFull
          ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-700/40'
          : isPartial
            ? 'bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-700/40'
            : 'bg-slate-100 dark:bg-white/[0.06] text-slate-700 dark:text-slate-300 border-slate-200 dark:border-white/[0.12]',
        className,
      )}
    >
      {isFull ? (
        <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
      ) : (
        <AlertCircle className="w-3.5 h-3.5 shrink-0" />
      )}
      <span>
        {matchedDocs.length}/{totalRequired} {t('readiness.docsReady')} ({readinessPercent}%)
      </span>
    </span>
  );
}

interface DocumentReadinessChecklistProps {
  benefit: Benefit;
  eligibilityResult: EligibilityResult;
  uploadedDocs: DocumentMetadata[];
}

export function DocumentReadinessChecklist({
  benefit,
  eligibilityResult,
  uploadedDocs,
}: DocumentReadinessChecklistProps) {
  const { user } = useAuth();
  const { t } = useLanguage();
  const navigate = useNavigate();
  const [starting, setStarting] = useState(false);

  const { matchedDocs, missingDocs, totalRequired } = computeDocumentReadiness(
    benefit.requiredDocuments,
    uploadedDocs,
  );

  const matchedSet = new Set(matchedDocs);

  const handleStartApplication = async () => {
    if (!user || starting) return;
    setStarting(true);
    try {
      let app = await getApplicationForBenefit(user.uid, benefit.id);
      if (!app) {
        app = await createApplication(user.uid, benefit, eligibilityResult);

        await Promise.all([
          ...missingDocs.map((docName) =>
            createDocumentUploadTask(user.uid, docName, {
              applicationId: app!.id,
              benefitId: benefit.id,
              benefitTitle: benefit.title,
            }),
          ),
          createDeadlineReminderTask(user.uid, {
            benefitId: benefit.id,
            benefitTitle: benefit.title,
            deadline: Date.now() + 30 * 24 * 60 * 60 * 1000,
            applicationId: app.id,
          }),
        ]);
      }
      navigate(`/applications/${app.id}`);
    } catch (err) {
      console.error('Failed to start application from readiness checklist:', err);
    } finally {
      setStarting(false);
    }
  };

  return (
    <div className="rounded-xl border border-slate-200 dark:border-white/[0.1] bg-slate-50/70 dark:bg-white/[0.03] p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h4 className="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
          {t('readiness.checklistTitle')}
        </h4>
        <DocumentReadinessBadge
          requiredDocuments={benefit.requiredDocuments}
          uploadedDocs={uploadedDocs}
        />
      </div>

      {totalRequired > 0 && (
        <ul className="space-y-2">
          {benefit.requiredDocuments.map((docName) => {
            const isMatched = matchedSet.has(docName);
            return (
              <li
                key={docName}
                className="flex items-center justify-between gap-2 text-xs py-1.5 px-2.5 rounded-lg bg-white dark:bg-[#0B1120] border border-slate-200/80 dark:border-white/[0.06]"
              >
                <div className="flex items-center gap-2 min-w-0">
                  {isMatched ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                  ) : (
                    <AlertCircle className="w-4 h-4 text-amber-500 dark:text-amber-400 shrink-0" />
                  )}
                  <span
                    className={cn(
                      'truncate font-medium',
                      isMatched
                        ? 'text-slate-800 dark:text-slate-200'
                        : 'text-slate-700 dark:text-slate-300',
                    )}
                  >
                    {docName}
                  </span>
                </div>

                {!isMatched && (
                  <Link
                    to={`/vault?docType=${encodeURIComponent(docName)}`}
                    className="inline-flex items-center gap-1 shrink-0 px-2 py-1 rounded-md text-[11px] font-semibold bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300 hover:bg-amber-100 dark:hover:bg-amber-900/60 border border-amber-200 dark:border-amber-700/40 transition-colors"
                  >
                    <FileUp className="w-3 h-3" />
                    <span>{t('readiness.uploadNow')}</span>
                  </Link>
                )}
              </li>
            );
          })}
        </ul>
      )}

      <button
        type="button"
        onClick={handleStartApplication}
        disabled={starting}
        className="w-full inline-flex items-center justify-center gap-2 h-10 px-4 rounded-lg text-xs font-semibold bg-[#047857] hover:bg-[#065F46] dark:bg-[#10B981] dark:hover:bg-[#059669] text-white dark:text-[#090D16] transition-colors cursor-pointer disabled:opacity-60"
      >
        {starting ? (
          <Loader2 className="w-4 h-4 animate-spin" />
        ) : (
          <PlayCircle className="w-4 h-4" />
        )}
        <span>{t('readiness.startTrack')}</span>
      </button>
    </div>
  );
}
