import { useState } from 'react';
import { Share2, Copy, Check, Printer } from 'lucide-react';
import type { Benefit, EligibilityResult } from '../../types/benefit';
import type { DocumentMetadata } from '../../types/document';
import { useLanguage } from '../../hooks/useLanguage';

interface BenefitSharePrintActionsProps {
  benefit: Benefit;
  eligibilityResult: EligibilityResult;
  uploadedDocs?: DocumentMetadata[];
  matchReason?: string;
  compact?: boolean;
}

function formatBenefitSummary({
  benefit,
  eligibilityResult,
  matchReason,
}: {
  benefit: Benefit;
  eligibilityResult: EligibilityResult;
  matchReason?: string;
}): string {
  const portalUrl = benefit.provenance?.applicationUrl || 'https://www.myscheme.gov.in/';
  const reason =
    matchReason ||
    eligibilityResult.matchedReasons?.[0] ||
    `${eligibilityResult.status} (${eligibilityResult.confidenceLevel} match)`;

  const missingSet = new Set(eligibilityResult.missingDocuments || []);
  const docsLines = benefit.requiredDocuments.map((doc) => {
    const isMissing = missingSet.has(doc);
    return `${isMissing ? '[ ] Needed' : '[x] Ready'}: ${doc}`;
  });

  return [
    `*${benefit.title}*`,
    `Issuer: ${benefit.issuer}`,
    `Official Portal: ${portalUrl}`,
    ``,
    `*Estimated Benefit:* ${benefit.benefitAmount}`,
    `*Eligibility Match:* ${reason}`,
    ``,
    `*Required Documents Checklist:*`,
    ...docsLines,
    ``,
    `Deadline: ${benefit.deadline}`,
    `Prepared via BenefitBridge`,
  ].join('\n');
}

export function BenefitSharePrintActions({
  benefit,
  eligibilityResult,
  matchReason,
  compact = false,
}: BenefitSharePrintActionsProps) {
  const { t } = useLanguage();
  const [copied, setCopied] = useState(false);

  const summary = formatBenefitSummary({ benefit, eligibilityResult, matchReason });
  const missingSet = new Set(eligibilityResult.missingDocuments || []);
  const portalUrl = benefit.provenance?.applicationUrl || 'https://www.myscheme.gov.in/';
  const reason =
    matchReason ||
    eligibilityResult.matchedReasons?.[0] ||
    `${eligibilityResult.status} (${eligibilityResult.confidenceLevel} match)`;

  const handleWhatsAppShare = () => {
    const url = `https://wa.me/?text=${encodeURIComponent(summary)}`;
    window.open(url, '_blank', 'noopener,noreferrer');
  };

  const handleCopySummary = async () => {
    try {
      await navigator.clipboard.writeText(summary);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      // Fallback for older browsers / restricted clipboard contexts
      const textarea = document.createElement('textarea');
      textarea.value = summary;
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand('copy');
      document.body.removeChild(textarea);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    }
  };

  const handlePrint = () => {
    window.print();
  };

  return (
    <>
      <div className={compact ? 'flex flex-wrap items-center gap-1.5' : 'flex flex-wrap items-center gap-2'}>
        <button
          type="button"
          onClick={handleWhatsAppShare}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-[#25D366]/15 text-[#128C7E] dark:text-[#25D366] border border-[#25D366]/30 hover:bg-[#25D366]/25 transition-colors cursor-pointer"
        >
          <Share2 className="w-3.5 h-3.5" />
          {t('share.whatsappBtn')}
        </button>

        <button
          type="button"
          onClick={handleCopySummary}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors cursor-pointer"
        >
          {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
          {copied ? t('share.copiedToast') : t('share.copyBtn')}
        </button>

        <button
          type="button"
          onClick={handlePrint}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors cursor-pointer"
        >
          <Printer className="w-3.5 h-3.5" />
          {t('share.printBtn')}
        </button>
      </div>

      {/* Toast confirmation for Copy Summary */}
      {copied && (
        <div
          role="status"
          aria-live="polite"
          className="no-print fixed bottom-5 right-5 z-[100] flex items-center gap-2 px-4 py-2.5 rounded-xl bg-slate-900 dark:bg-emerald-700 text-white text-xs font-semibold shadow-lg border border-slate-700 dark:border-emerald-500"
        >
          <Check className="w-4 h-4 text-emerald-400 dark:text-white" />
          {t('share.copiedToast')}
        </div>
      )}

      {/* Printable Citizen Benefit & Document Checklist Sheet */}
      <div id="print-benefit-sheet" className="hidden print:block text-slate-900 bg-white p-6">
        <div className="border-b-2 border-slate-800 pb-3 mb-4 flex items-start justify-between">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-widest text-emerald-700">
              BenefitBridge · Citizen Benefit &amp; Document Checklist
            </p>
            <h1 className="text-2xl font-bold text-slate-900 mt-1">{benefit.title}</h1>
            <p className="text-sm text-slate-600">{benefit.issuer} · {benefit.category}</p>
          </div>
          <div className="text-right text-xs text-slate-600">
            <p><strong>Status:</strong> {eligibilityResult.status}</p>
            <p><strong>Deadline:</strong> {benefit.deadline}</p>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-4 mb-4 p-3 border border-slate-300 rounded-lg bg-slate-50">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Estimated Benefit</p>
            <p className="text-sm font-bold text-slate-900 mt-0.5">{benefit.benefitAmount}</p>
          </div>
          <div>
            <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Official Portal URL</p>
            <p className="text-xs font-mono break-all text-slate-800 mt-0.5">{portalUrl}</p>
          </div>
        </div>

        <div className="mb-4">
          <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1">Eligibility Match Reason</p>
          <p className="text-sm text-slate-800 border border-slate-200 rounded-lg p-2.5">{reason}</p>
        </div>

        <div className="mb-5">
          <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-2">
            Required Documents Checklist ({benefit.requiredDocuments.length - missingSet.size}/{benefit.requiredDocuments.length} Ready)
          </p>
          <table className="w-full border-collapse text-sm">
            <thead>
              <tr className="border-b border-slate-300 text-left text-xs text-slate-600">
                <th className="py-1.5 pr-3">Document</th>
                <th className="py-1.5 w-28">Vault Status</th>
                <th className="py-1.5 w-24 text-center">Verified</th>
              </tr>
            </thead>
            <tbody>
              {benefit.requiredDocuments.map((doc, idx) => {
                const isMissing = missingSet.has(doc);
                return (
                  <tr key={idx} className="border-b border-slate-200">
                    <td className="py-2 pr-3 font-medium text-slate-900">{doc}</td>
                    <td className="py-2 text-xs font-semibold">
                      {isMissing ? 'Still Needed' : 'Ready in Vault'}
                    </td>
                    <td className="py-2 text-center font-mono text-xs">[ &nbsp; ]</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <div className="pt-3 border-t border-slate-300 text-[11px] text-slate-500 flex justify-between">
          <span>Take this checklist to your college office, bank branch, or MeeSeva/CSC center.</span>
          <span>Generated by BenefitBridge</span>
        </div>
      </div>
    </>
  );
}
