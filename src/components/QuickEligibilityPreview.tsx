import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowRight, CheckCircle2, Sparkles } from 'lucide-react';
import { useLanguage } from '../hooks/useLanguage';
import { CURATED_BENEFITS, evaluateEligibility } from '../services/eligibilityEngine';
import { SourceTrustBadge } from './benefits/SourceTrustBadge';
import type { PrimaryRole, UserProfile } from '../types/user';
import type { TranslationKey } from '../i18n/translations';

export interface EligibilityPreviewState {
  state: string;
  primaryRole: PrimaryRole;
  annualIncome: string;
}

const STATE_OPTIONS: Array<{ code: string; label?: string; labelKey?: TranslationKey }> = [
  { code: 'TG', label: 'Telangana' },
  { code: 'AP', label: 'Andhra Pradesh' },
  { code: 'MH', label: 'Maharashtra' },
  { code: 'KA', label: 'Karnataka' },
  { code: 'ALL', labelKey: 'preview.state.allIndia' },
];

const ROLE_OPTIONS: Array<{
  id: string;
  labelKey: TranslationKey;
  primaryRole: PrimaryRole;
  gender?: string;
}> = [
  { id: 'student', labelKey: 'preview.role.student', primaryRole: 'Undergraduate' },
  { id: 'farmer', labelKey: 'preview.role.farmer', primaryRole: 'Farmer' },
  {
    id: 'entrepreneur',
    labelKey: 'preview.role.entrepreneur',
    primaryRole: 'Self-Employed / MSME',
    gender: 'Female',
  },
  { id: 'citizen', labelKey: 'preview.role.citizen', primaryRole: 'Unemployed' },
];

const INCOME_OPTIONS: Array<{ value: number; labelKey: TranslationKey }> = [
  { value: 80000, labelKey: 'preview.income.under1L' },
  { value: 200000, labelKey: 'preview.income.1to2_5L' },
  { value: 400000, labelKey: 'preview.income.2_5to5L' },
  { value: 600000, labelKey: 'preview.income.above5L' },
];

export function QuickEligibilityPreview() {
  const { t } = useLanguage();
  const navigate = useNavigate();

  const [selectedState, setSelectedState] = useState<string>('TG');
  const [selectedRoleId, setSelectedRoleId] = useState<string>('student');
  const [selectedIncome, setSelectedIncome] = useState<number>(200000);

  const selectedRole = ROLE_OPTIONS.find((r) => r.id === selectedRoleId) ?? ROLE_OPTIONS[0];

  const topMatches = useMemo(() => {
    const syntheticProfile: UserProfile = {
      uid: 'preview-visitor',
      email: '',
      displayName: '',
      createdAt: 0,
      updatedAt: 0,
      state: selectedState === 'ALL' ? '' : selectedState,
      primaryRole: selectedRole.primaryRole,
      annualIncome: selectedIncome,
      ...(selectedRole.gender ? { gender: selectedRole.gender } : {}),
    };

    return CURATED_BENEFITS.map((benefit) => ({
      benefit,
      result: evaluateEligibility(syntheticProfile, benefit, []),
    }))
      .filter(({ result }) => result.status !== 'Not Eligible')
      .sort((a, b) => {
        const statusRank = (status: string) => (status === 'Eligible' ? 0 : 1);
        const rankDiff = statusRank(a.result.status) - statusRank(b.result.status);
        if (rankDiff !== 0) return rankDiff;
        return b.result.satisfiedCriteria.length - a.result.satisfiedCriteria.length;
      })
      .slice(0, 3);
  }, [selectedState, selectedRole, selectedIncome]);

  const handleContinueToSignUp = () => {
    const eligibilityPreview: EligibilityPreviewState = {
      state: selectedState === 'ALL' ? '' : selectedState,
      primaryRole: selectedRole.primaryRole,
      annualIncome: String(selectedIncome),
    };
    navigate('/signup', { state: { eligibilityPreview } });
  };

  return (
    <section
      id="instant-eligibility-preview"
      className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12"
    >
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/80 shadow-sm p-6 sm:p-8">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-6">
          <div>
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800/60 px-3 py-1 rounded-full mb-3">
              <Sparkles className="w-3.5 h-3.5" />
              {t('preview.badge')}
            </span>
            <h2 className="text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white tracking-tight">
              {t('preview.title')}
            </h2>
            <p className="text-sm sm:text-base text-slate-600 dark:text-slate-400 mt-1 max-w-2xl">
              {t('preview.subtitle')}
            </p>
          </div>
        </div>

        {/* 3 Quick Selectors */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
          <div>
            <label
              htmlFor="preview-state-select"
              className="block text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1.5"
            >
              {t('preview.stateLabel')}
            </label>
            <select
              id="preview-state-select"
              value={selectedState}
              onChange={(e) => setSelectedState(e.target.value)}
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/80 px-3.5 py-2.5 text-sm font-medium text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500"
            >
              {STATE_OPTIONS.map((opt) => (
                <option key={opt.code} value={opt.code}>
                  {opt.labelKey ? t(opt.labelKey) : opt.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="preview-role-select"
              className="block text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1.5"
            >
              {t('preview.roleLabel')}
            </label>
            <select
              id="preview-role-select"
              value={selectedRoleId}
              onChange={(e) => setSelectedRoleId(e.target.value)}
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/80 px-3.5 py-2.5 text-sm font-medium text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500"
            >
              {ROLE_OPTIONS.map((opt) => (
                <option key={opt.id} value={opt.id}>
                  {t(opt.labelKey)}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="preview-income-select"
              className="block text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1.5"
            >
              {t('preview.incomeLabel')}
            </label>
            <select
              id="preview-income-select"
              value={selectedIncome}
              onChange={(e) => setSelectedIncome(Number(e.target.value))}
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/80 px-3.5 py-2.5 text-sm font-medium text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500"
            >
              {INCOME_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {t(opt.labelKey)}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Top 3 Matching Schemes */}
        <div className="mb-6">
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-3">
            {t('preview.resultsTitle')}
          </p>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {topMatches.map(({ benefit, result }) => (
              <div
                key={benefit.id}
                className="flex flex-col justify-between rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 p-4 gap-3"
              >
                <div>
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      {benefit.category}
                    </span>
                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      {result.status === 'Eligible'
                        ? t('preview.eligibleBadge')
                        : t('preview.potentialBadge')}
                    </span>
                  </div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white leading-snug line-clamp-2">
                    {benefit.title}
                  </h3>
                  <p className="text-base font-extrabold text-emerald-700 dark:text-emerald-400 mt-1.5">
                    {benefit.benefitAmount}
                  </p>
                </div>

                <div className="pt-1">
                  <SourceTrustBadge benefit={benefit} />
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* CTA Button */}
        <div className="flex justify-end">
          <button
            type="button"
            onClick={handleContinueToSignUp}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-sm px-5 py-3 shadow-sm transition-colors cursor-pointer"
          >
            <span>{t('preview.cta')}</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </div>
    </section>
  );
}
