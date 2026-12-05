import type { ReactNode } from 'react';
import { Link, useLocation } from 'react-router-dom';
import {
  ArrowLeft,
  FileCheck2,
  Lock,
  Moon,
  Scale,
  ShieldCheck,
  Sun,
} from 'lucide-react';
import { Logo } from '../Logo';
import { LanguageSelector } from '../LanguageSelector';
import { useTheme } from '../../hooks/useTheme';
import { useLanguage } from '../../hooks/useLanguage';
import { cn } from '../../lib/utils';
import type { TranslationKey } from '../../i18n/translations';

interface ProofItem {
  code: string;
  titleKey: TranslationKey;
  descKey: TranslationKey;
  meta: string;
  icon: typeof Lock;
}

const PRODUCT_PROOF_ITEMS: ProofItem[] = [
  {
    code: '01 / VAULT',
    titleKey: 'auth.proof1.title',
    descKey: 'auth.proof1.desc',
    meta: 'UID SCOPE · PDF / JPG / PNG ≤ 700 KB',
    icon: Lock,
  },
  {
    code: '02 / RULES',
    titleKey: 'auth.proof2.title',
    descKey: 'auth.proof2.desc',
    meta: 'MYSCHEME · NSP · MAHADBT · PM-KISAN',
    icon: Scale,
  },
  {
    code: '03 / CASE MANAGER',
    titleKey: 'auth.proof3.title',
    descKey: 'auth.proof3.desc',
    meta: 'SERVER-SIDE PROXY · ZERO EXPOSED KEYS',
    icon: FileCheck2,
  },
];

const LEDGER_METRICS: Array<{ labelKey: TranslationKey; valueKey: TranslationKey }> = [
  { labelKey: 'auth.ledger1.label', valueKey: 'auth.ledger1.value' },
  { labelKey: 'auth.ledger2.label', valueKey: 'auth.ledger2.value' },
  { labelKey: 'auth.ledger3.label', valueKey: 'auth.ledger3.value' },
];

interface AuthEditorialLayoutProps {
  mode: 'signin' | 'signup';
  sessionLabel: string;
  heading: string;
  subheading: string;
  switchPrompt: string;
  switchActionLabel: string;
  switchTo: string;
  companionEyebrow: string;
  companionHeading: ReactNode;
  companionDescription: string;
  children: ReactNode;
}

export function AuthEditorialLayout({
  mode,
  sessionLabel,
  heading,
  subheading,
  switchPrompt,
  switchActionLabel,
  switchTo,
  companionEyebrow,
  companionHeading,
  companionDescription,
  children,
}: AuthEditorialLayoutProps) {
  const { theme, toggleTheme } = useTheme();
  const { t } = useLanguage();
  const location = useLocation();

  return (
    <div className="min-h-screen overflow-x-hidden flex flex-col bg-[#FAF9F6] dark:bg-[#090D16] text-[#0F172A] dark:text-[#F8FAFC] font-auth-sans selection:bg-[#047857] selection:text-white transition-colors duration-200">
      {/* TOP UTILITY BAR */}
      <header className="sticky top-0 z-30 border-b border-[#E5E7EB] dark:border-white/[0.08] bg-[#FAF9F6]/90 dark:bg-[#090D16]/90 backdrop-blur-md">
        <div className="max-w-[1600px] mx-auto px-4 sm:px-6 lg:px-10 h-14 sm:h-16 flex items-center justify-between gap-2 sm:gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <Link
              to="/"
              className="flex items-center gap-2 sm:gap-2.5 group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#047857] dark:focus-visible:ring-[#10B981] rounded-lg pr-1 shrink-0"
            >
              <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-lg border border-[#E5E7EB] dark:border-white/[0.12] bg-[#FFFFFF] dark:bg-[#111827] p-1 flex items-center justify-center group-hover:border-[#047857]/40 dark:group-hover:border-[#10B981]/40 transition-colors shrink-0">
                <Logo className="w-full h-full" />
              </div>
              <span className="text-[14px] sm:text-[16px] font-bold tracking-tight text-[#0F172A] dark:text-[#F8FAFC] truncate">
                BenefitBridge
              </span>
            </Link>

            <span
              aria-hidden="true"
              className="hidden md:inline-block h-4 w-px bg-[#E5E7EB] dark:bg-white/[0.08]"
            />

            <Link
              to="/"
              className="hidden md:inline-flex items-center gap-1.5 text-xs font-medium text-[#475569] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-[#F8FAFC] transition-colors whitespace-nowrap"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              {t('common.backToOverview')}
            </Link>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {/* Compact single switch button on small phones (< 640px) */}
            <Link
              to={switchTo}
              state={location.state}
              className="sm:hidden inline-flex items-center px-2.5 py-1.5 rounded-lg border border-[#E5E7EB] dark:border-white/[0.08] bg-[#FFFFFF] dark:bg-[#111827] text-[11px] font-semibold text-[#0F172A] dark:text-[#F8FAFC] hover:border-[#047857]/40 dark:hover:border-[#10B981]/40 transition-colors whitespace-nowrap"
            >
              {mode === 'signin' ? t('auth.createAccount') : t('auth.signIn')}
            </Link>

            {/* Segmented mode switcher on sm+ */}
            <nav
              aria-label="Authentication mode"
              className="hidden sm:inline-flex items-center p-1 rounded-lg border border-[#E5E7EB] dark:border-white/[0.08] bg-[#F4F2EC] dark:bg-[#111827]"
            >
              <Link
                to="/login"
                state={location.state}
                className={cn(
                  'px-3 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap',
                  mode === 'signin'
                    ? 'bg-[#FFFFFF] dark:bg-[#161F33] text-[#0F172A] dark:text-[#F8FAFC] border border-[#E5E7EB] dark:border-white/[0.08] shadow-2xs'
                    : 'text-[#475569] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-[#F8FAFC] border border-transparent'
                )}
              >
                {t('auth.signIn')}
              </Link>
              <Link
                to="/signup"
                state={location.state}
                className={cn(
                  'px-3 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap',
                  mode === 'signup'
                    ? 'bg-[#FFFFFF] dark:bg-[#161F33] text-[#0F172A] dark:text-[#F8FAFC] border border-[#E5E7EB] dark:border-white/[0.08] shadow-2xs'
                    : 'text-[#475569] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-[#F8FAFC] border border-transparent'
                )}
              >
                {t('auth.createAccount')}
              </Link>
            </nav>

            <LanguageSelector compact align="right" />

            <button
              type="button"
              onClick={toggleTheme}
              aria-label={theme === 'dark' ? t('common.switchToLight') : t('common.switchToDark')}
              className="w-8 h-8 sm:w-9 sm:h-9 inline-flex items-center justify-center rounded-lg border border-[#E5E7EB] dark:border-white/[0.08] bg-[#FFFFFF] dark:bg-[#111827] text-[#475569] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-[#F8FAFC] hover:border-[#0F172A]/20 dark:hover:border-white/20 transition-colors cursor-pointer shrink-0"
            >
              {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
          </div>
        </div>
      </header>

      {/* SPLIT-PANE BODY — TOP-ALIGNED TO PREVENT DEAD GAP UNDER NAVBAR */}
      <main className="flex-1 grid grid-cols-1 lg:grid-cols-12">
        {/* LEFT PANE: FOCUSED AUTHENTICATION SURFACE */}
        <section
          aria-label={mode === 'signin' ? 'Sign in form' : 'Create account form'}
          className="lg:col-span-6 min-w-0 flex flex-col justify-start px-4 sm:px-6 lg:px-8 xl:px-14 pt-5 pb-8 sm:pt-6 sm:pb-10 lg:pt-7 lg:pb-10"
        >
          <div className="w-full max-w-[440px] mx-auto">
            <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-md border border-[#E5E7EB] dark:border-white/[0.08] bg-[#FFFFFF] dark:bg-[#111827] max-w-full">
              <span className="w-1.5 h-1.5 rounded-full bg-[#047857] dark:bg-[#10B981] shrink-0" />
              <span className="font-mono text-[10px] sm:text-[11px] font-medium uppercase tracking-wider text-[#475569] dark:text-[#94A3B8] truncate">
                {sessionLabel}
              </span>
            </div>

            <h1 className="font-auth-display text-[1.75rem] sm:text-[2.1rem] leading-[1.16] tracking-[-0.025em] font-bold text-[#0F172A] dark:text-[#F8FAFC] mt-3">
              {heading}
            </h1>

            <p className="text-sm text-[#475569] dark:text-[#94A3B8] mt-2 leading-relaxed">
              {subheading}{' '}
              <span className="text-[#475569] dark:text-[#94A3B8]">
                {switchPrompt}{' '}
                <Link
                  to={switchTo}
                  state={location.state}
                  className="font-semibold text-[#047857] hover:text-[#065F46] dark:text-[#10B981] dark:hover:text-emerald-300 underline underline-offset-4 transition-colors"
                >
                  {switchActionLabel}
                </Link>
              </span>
            </p>

            {/* CRISP FORM CARD */}
            <div className="mt-5 rounded-2xl border border-[#E5E7EB] dark:border-white/[0.08] bg-[#FFFFFF] dark:bg-[#111827] p-5 sm:p-7 shadow-2xs">
              {children}
            </div>

            <div className="mt-4 flex flex-wrap items-center justify-between gap-2 px-0.5 text-[11px] font-mono text-[#475569] dark:text-[#94A3B8]">
              <span className="inline-flex items-center gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5 text-[#047857] dark:text-[#10B981] shrink-0" />
                {t('auth.tlsBadge')}
              </span>
              <Link
                to="/"
                className="md:hidden text-[#047857] dark:text-[#10B981] hover:underline underline-offset-4"
              >
                {t('common.backToOverview')}
              </Link>
            </div>
          </div>
        </section>

        {/* RIGHT PANE: GROUNDED PRODUCT PROOF PANEL */}
        <aside
          aria-label="Platform verification and architecture overview"
          className="lg:col-span-6 min-w-0 bg-[#F4F2EC] dark:bg-[#111827]/70 border-t lg:border-t-0 lg:border-l border-[#E5E7EB] dark:border-white/[0.08] flex flex-col justify-start px-4 sm:px-6 lg:px-8 xl:px-14 pt-6 pb-10 sm:pt-7 sm:pb-10 lg:pt-7 lg:pb-10"
        >
          <div className="w-full max-w-[440px] md:max-w-3xl lg:max-w-[520px] mx-auto">
            <p className="font-mono text-[10px] sm:text-[11px] uppercase tracking-wider text-[#047857] dark:text-[#10B981]">
              {companionEyebrow}
            </p>

            <h2 className="font-auth-display text-[1.5rem] sm:text-[1.85rem] xl:text-[2rem] leading-[1.2] tracking-[-0.025em] font-bold text-[#0F172A] dark:text-[#F8FAFC] mt-2.5">
              {companionHeading}
            </h2>

            <p className="text-sm leading-relaxed text-[#475569] dark:text-[#94A3B8] mt-2 max-w-xl">
              {companionDescription}
            </p>

            {/* STRUCTURED HAIRLINE PROOF LEDGER */}
            <div className="mt-5 rounded-xl border border-[#E5E7EB] dark:border-white/[0.08] bg-[#FFFFFF] dark:bg-[#161F33] grid grid-cols-1 md:grid-cols-3 lg:grid-cols-1 divide-y md:divide-y-0 md:divide-x lg:divide-x-0 lg:divide-y divide-[#E5E7EB] dark:divide-white/[0.08]">
              {PRODUCT_PROOF_ITEMS.map((item) => {
                const Icon = item.icon;
                return (
                  <div key={item.code} className="p-4 sm:p-5 flex flex-col justify-between">
                    <div>
                      <div className="flex items-center justify-between gap-3 mb-1.5">
                        <span className="font-mono text-[11px] font-medium tracking-wider text-[#047857] dark:text-[#10B981]">
                          {item.code}
                        </span>
                        <Icon className="w-4 h-4 text-[#475569] dark:text-[#94A3B8] shrink-0" />
                      </div>
                      <h3 className="font-auth-display text-[15px] font-semibold tracking-tight text-[#0F172A] dark:text-[#F8FAFC]">
                        {t(item.titleKey)}
                      </h3>
                      <p className="mt-1 text-[13px] leading-relaxed text-[#475569] dark:text-[#94A3B8]">
                        {t(item.descKey)}
                      </p>
                    </div>
                    <p className="mt-2.5 font-mono text-[10px] uppercase tracking-wider text-[#475569] dark:text-[#94A3B8]">
                      {item.meta}
                    </p>
                  </div>
                );
              })}
            </div>

            {/* GROUNDED FOOTER METRICS */}
            <div className="mt-5 pt-4 border-t border-[#E5E7EB] dark:border-white/[0.08] grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4">
              {LEDGER_METRICS.map((metric) => (
                <div key={metric.labelKey}>
                  <p className="font-mono text-[10px] uppercase tracking-wider text-[#475569] dark:text-[#94A3B8]">
                    {t(metric.labelKey)}
                  </p>
                  <p className="mt-0.5 text-xs font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
                    {t(metric.valueKey)}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </aside>
      </main>
    </div>
  );
}
