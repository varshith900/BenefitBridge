import React from 'react';
import { ShieldCheck, Landmark } from 'lucide-react';
import { useLanguage } from '../../hooks/useLanguage';
import type { Benefit } from '../../types/benefit';
import { getSourceTrustInfo } from '../../utils/trustVerification';
import { cn } from '../../lib/utils';

interface SourceTrustBadgeProps {
  benefit: Benefit;
  className?: string;
}

export const SourceTrustBadge: React.FC<SourceTrustBadgeProps> = ({ benefit, className }) => {
  const { t } = useLanguage();
  const trust = getSourceTrustInfo(benefit);
  const isBank = trust.type === 'bank';

  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 text-[11px] font-semibold px-2.5 py-1 rounded-lg border',
        isBank
          ? 'bg-indigo-50 text-indigo-800 border-indigo-200 dark:bg-indigo-950/40 dark:text-indigo-300 dark:border-indigo-800/60'
          : 'bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800/60',
        className
      )}
    >
      {isBank ? (
        <Landmark className="w-3.5 h-3.5 shrink-0 text-indigo-600 dark:text-indigo-400" />
      ) : (
        <ShieldCheck className="w-3.5 h-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
      )}
      <span>{t(trust.badgeKey)}</span>
      <span className="opacity-50">·</span>
      <span className="font-mono text-[10px] underline decoration-dotted underline-offset-2">
        {trust.hostname}
      </span>
    </span>
  );
};
