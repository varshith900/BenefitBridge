import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  Bot,
  Briefcase,
  CheckCircle2,
  Database,
  FileCheck2,
  GraduationCap,
  HeartPulse,
  Lock,
  Menu,
  Moon,
  Scale,
  Server,
  Sprout,
  Sun,
  UserCheck,
  X,
} from 'lucide-react';
import { Logo } from '../components/Logo';
import { ContactSupportModal } from '../components/ContactSupportModal';
import { HeroVisual } from '../components/landing/HeroVisual';
import { QuickEligibilityPreview } from '../components/QuickEligibilityPreview';
import { LanguageSelector } from '../components/LanguageSelector';
import { useAuth } from '../hooks/useAuth';
import { useTheme } from '../hooks/useTheme';
import { useLanguage } from '../hooks/useLanguage';
import type { TranslationKey } from '../i18n/translations';

const COVERAGE_METRICS: Array<{
  labelKey: TranslationKey;
  valueKey: TranslationKey;
  detailKey: TranslationKey;
}> = [
  {
    labelKey: 'landing.metric1.label',
    valueKey: 'landing.metric1.value',
    detailKey: 'landing.metric1.detail',
  },
  {
    labelKey: 'landing.metric2.label',
    valueKey: 'landing.metric2.value',
    detailKey: 'landing.metric2.detail',
  },
  {
    labelKey: 'landing.metric3.label',
    valueKey: 'landing.metric3.value',
    detailKey: 'landing.metric3.detail',
  },
  {
    labelKey: 'landing.metric4.label',
    valueKey: 'landing.metric4.value',
    detailKey: 'landing.metric4.detail',
  },
];

const WORKFLOW_STEPS: Array<{
  index: string;
  titleKey: TranslationKey;
  descKey: TranslationKey;
  metaKey: TranslationKey;
  icon: typeof UserCheck;
}> = [
  {
    index: '01',
    titleKey: 'landing.step1.title',
    descKey: 'landing.step1.desc',
    metaKey: 'landing.step1.meta',
    icon: UserCheck,
  },
  {
    index: '02',
    titleKey: 'landing.step2.title',
    descKey: 'landing.step2.desc',
    metaKey: 'landing.step2.meta',
    icon: FileCheck2,
  },
  {
    index: '03',
    titleKey: 'landing.step3.title',
    descKey: 'landing.step3.desc',
    metaKey: 'landing.step3.meta',
    icon: Bot,
  },
];

const SCHEME_CATEGORIES: Array<{
  code: string;
  titleKey: TranslationKey;
  icon: typeof GraduationCap;
  descKey: TranslationKey;
  criteriaTags: string[];
  highlightKey: TranslationKey;
}> = [
  {
    code: '01',
    titleKey: 'landing.cat1.title',
    icon: GraduationCap,
    descKey: 'landing.cat1.desc',
    criteriaTags: ['INCOME ≤ ₹2.5L–₹8L', 'CLASS 9 TO PG', 'UP TO ₹1,25,000/YR'],
    highlightKey: 'landing.cat1.highlight',
  },
  {
    code: '02',
    titleKey: 'landing.cat2.title',
    icon: Sprout,
    descKey: 'landing.cat2.desc',
    criteriaTags: ['₹6,000/YR DBT', '1.5%–2% CROP CAP', '4% KCC CREDIT'],
    highlightKey: 'landing.cat2.highlight',
  },
  {
    code: '03',
    titleKey: 'landing.cat3.title',
    icon: HeartPulse,
    descKey: 'landing.cat3.desc',
    criteriaTags: ['₹5,00,000/YR COVER', 'CASHLESS CARE', 'AADHAAR + RATION'],
    highlightKey: 'landing.cat3.highlight',
  },
  {
    code: '04',
    titleKey: 'landing.cat4.title',
    icon: Briefcase,
    descKey: 'landing.cat4.desc',
    criteriaTags: ['UP TO ₹50,000 LOAN', 'ZERO COLLATERAL', '₹2L PMSBY COVER'],
    highlightKey: 'landing.cat4.highlight',
  },
];

const TRUST_PILLARS: Array<{
  code: string;
  titleKey: TranslationKey;
  descKey: TranslationKey;
  icon: typeof Lock;
}> = [
  {
    code: '01 / AUTH',
    titleKey: 'landing.trust1.title',
    descKey: 'landing.trust1.desc',
    icon: Lock,
  },
  {
    code: '02 / VAULT',
    titleKey: 'landing.trust2.title',
    descKey: 'landing.trust2.desc',
    icon: Database,
  },
  {
    code: '03 / PROXY',
    titleKey: 'landing.trust3.title',
    descKey: 'landing.trust3.desc',
    icon: Server,
  },
  {
    code: '04 / RULES',
    titleKey: 'landing.trust4.title',
    descKey: 'landing.trust4.desc',
    icon: Scale,
  },
];

const CONTAINER_CLASS =
  'w-full max-w-[1680px] mx-auto px-4 sm:px-6 md:px-8 lg:px-10 xl:px-12 2xl:px-16';

export function Landing() {
  const navigate = useNavigate();
  const location = useLocation();
  const { user } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const { t } = useLanguage();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [supportOpen, setSupportOpen] = useState(false);

  useEffect(() => {
    if (location.hash) {
      const element = document.getElementById(location.hash.substring(1));
      if (element) {
        element.scrollIntoView({ behavior: 'smooth' });
      }
    }
  }, [location]);

  const workspacePath = user ? '/dashboard' : '/signup';

  const scrollToSection = (id: string) => {
    setMobileMenuOpen(false);
    const element = document.getElementById(id);
    if (element) {
      element.scrollIntoView({ behavior: 'smooth' });
    }
  };

  return (
    <div className="min-h-screen overflow-x-hidden bg-[#FAF9F6] dark:bg-[#090D16] text-[#0F172A] dark:text-[#F8FAFC] font-sans selection:bg-[#047857] selection:text-white">
      {/* TOP NAVIGATION */}
      <header className="sticky top-0 z-50 border-b border-[#E5E7EB] dark:border-white/[0.08] bg-[#FAF9F6]/85 dark:bg-[#090D16]/85 backdrop-blur-lg">
        <div className={CONTAINER_CLASS}>
          <div className="flex items-center justify-between h-16 gap-4">
            {/* Brand */}
            <div className="flex items-center gap-3 min-w-0 shrink-0">
              <button
                type="button"
                onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
                className="flex items-center gap-2.5 text-left cursor-pointer group"
              >
                <div className="w-8 h-8 rounded-lg border border-[#E5E7EB] dark:border-white/[0.12] bg-[#FFFFFF] dark:bg-[#111827] shadow-2xs p-1 flex items-center justify-center group-hover:border-[#047857]/40 dark:group-hover:border-[#10B981]/40 transition-colors">
                  <Logo className="w-full h-full" />
                </div>
                <span className="text-[16px] font-bold tracking-tight text-[#0F172A] dark:text-[#F8FAFC]">
                  BenefitBridge
                </span>
              </button>
            </div>

            {/* Desktop Section Links */}
            <nav
              aria-label="Primary sections"
              className="hidden lg:flex items-center gap-1 p-1 rounded-full border border-[#E5E7EB] dark:border-white/[0.08] bg-[#FFFFFF]/90 dark:bg-[#111827]/90 shadow-2xs"
            >
              <a
                href="#how-it-works"
                className="px-3.5 py-1.5 rounded-full text-[13px] font-medium text-[#475569] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-[#F8FAFC] hover:bg-[#FAF9F6] dark:hover:bg-[#161F33] transition-colors whitespace-nowrap"
              >
                {t('landing.nav.howItWorks')}
              </a>
              <a
                href="#scheme-coverage"
                className="px-3.5 py-1.5 rounded-full text-[13px] font-medium text-[#475569] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-[#F8FAFC] hover:bg-[#FAF9F6] dark:hover:bg-[#161F33] transition-colors whitespace-nowrap"
              >
                {t('landing.nav.schemes')}
              </a>
              <a
                href="#document-vault"
                className="px-3.5 py-1.5 rounded-full text-[13px] font-medium text-[#475569] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-[#F8FAFC] hover:bg-[#FAF9F6] dark:hover:bg-[#161F33] transition-colors whitespace-nowrap"
              >
                {t('landing.nav.documentVault')}
              </a>
              <a
                href="#privacy"
                className="px-3.5 py-1.5 rounded-full text-[13px] font-medium text-[#475569] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-[#F8FAFC] hover:bg-[#FAF9F6] dark:hover:bg-[#161F33] transition-colors whitespace-nowrap"
              >
                {t('landing.nav.security')}
              </a>
              <Link
                to="/about"
                className="px-3.5 py-1.5 rounded-full text-[13px] font-medium text-[#475569] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-[#F8FAFC] hover:bg-[#FAF9F6] dark:hover:bg-[#161F33] transition-colors whitespace-nowrap"
              >
                {t('landing.nav.about')}
              </Link>
            </nav>

            {/* Actions */}
            <div className="flex items-center gap-2 shrink-0">
              <LanguageSelector align="right" />

              <button
                type="button"
                onClick={toggleTheme}
                aria-label={theme === 'dark' ? t('common.switchToLight') : t('common.switchToDark')}
                className="w-9 h-9 inline-flex items-center justify-center rounded-lg border border-[#E5E7EB] dark:border-white/[0.08] bg-[#FFFFFF] dark:bg-[#111827] text-[#475569] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-[#F8FAFC] hover:border-[#0F172A]/20 dark:hover:border-white/20 transition-colors cursor-pointer"
              >
                {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
              </button>

              {!user && (
                <button
                  type="button"
                  onClick={() => navigate('/login')}
                  className="hidden sm:inline-flex items-center px-3.5 py-2 rounded-lg text-[13px] font-semibold text-[#0F172A] dark:text-[#F8FAFC] hover:bg-[#FFFFFF] dark:hover:bg-[#111827] border border-transparent hover:border-[#E5E7EB] dark:hover:border-white/[0.08] transition-colors cursor-pointer whitespace-nowrap"
                >
                  {t('landing.nav.signIn')}
                </button>
              )}

              <button
                type="button"
                onClick={() => navigate(workspacePath)}
                className="hidden sm:inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-[13px] font-semibold bg-[#047857] hover:bg-[#065F46] dark:bg-[#10B981] dark:hover:bg-[#059669] text-white dark:text-[#090D16] shadow-2xs transition-colors cursor-pointer whitespace-nowrap"
              >
                {user ? t('landing.nav.goToDashboard') : t('landing.nav.createAccount')}
                <ArrowRight className="w-3.5 h-3.5" />
              </button>

              <button
                type="button"
                aria-label={mobileMenuOpen ? t('nav.closeMenu') : t('nav.openMenu')}
                className="lg:hidden w-9 h-9 inline-flex items-center justify-center rounded-lg border border-[#E5E7EB] dark:border-white/[0.08] bg-[#FFFFFF] dark:bg-[#111827] text-[#0F172A] dark:text-[#F8FAFC] cursor-pointer"
                onClick={() => setMobileMenuOpen((prev) => !prev)}
              >
                {mobileMenuOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
              </button>
            </div>
          </div>
        </div>

        {/* Tablet & Mobile Menu */}
        {mobileMenuOpen && (
          <div className="lg:hidden border-t border-[#E5E7EB] dark:border-white/[0.08] bg-[#FAF9F6] dark:bg-[#090D16] px-4 sm:px-6 py-3.5 space-y-2">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1">
              <a
                href="#how-it-works"
                onClick={() => setMobileMenuOpen(false)}
                className="block px-3 py-2 rounded-lg text-sm font-medium text-[#0F172A] dark:text-[#F8FAFC] hover:bg-[#FFFFFF] dark:hover:bg-[#111827]"
              >
                {t('landing.nav.howItWorks')}
              </a>
              <a
                href="#scheme-coverage"
                onClick={() => setMobileMenuOpen(false)}
                className="block px-3 py-2 rounded-lg text-sm font-medium text-[#0F172A] dark:text-[#F8FAFC] hover:bg-[#FFFFFF] dark:hover:bg-[#111827]"
              >
                {t('landing.nav.schemes')}
              </a>
              <a
                href="#document-vault"
                onClick={() => setMobileMenuOpen(false)}
                className="block px-3 py-2 rounded-lg text-sm font-medium text-[#0F172A] dark:text-[#F8FAFC] hover:bg-[#FFFFFF] dark:hover:bg-[#111827]"
              >
                {t('landing.nav.documentVault')}
              </a>
              <a
                href="#privacy"
                onClick={() => setMobileMenuOpen(false)}
                className="block px-3 py-2 rounded-lg text-sm font-medium text-[#0F172A] dark:text-[#F8FAFC] hover:bg-[#FFFFFF] dark:hover:bg-[#111827]"
              >
                {t('landing.nav.security')}
              </a>
              <Link
                to="/about"
                onClick={() => setMobileMenuOpen(false)}
                className="block px-3 py-2 rounded-lg text-sm font-medium text-[#0F172A] dark:text-[#F8FAFC] hover:bg-[#FFFFFF] dark:hover:bg-[#111827]"
              >
                {t('landing.nav.about')}
              </Link>
            </div>
            <div className="sm:hidden pt-2 border-t border-[#E5E7EB] dark:border-white/[0.08] flex flex-col gap-2">
              {!user && (
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    navigate('/login');
                  }}
                  className="w-full px-4 py-2.5 rounded-lg border border-[#E5E7EB] dark:border-white/[0.08] bg-[#FFFFFF] dark:bg-[#111827] text-sm font-semibold text-[#0F172A] dark:text-[#F8FAFC] text-center"
                >
                  {t('landing.nav.signIn')}
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  navigate(workspacePath);
                }}
                className="w-full px-4 py-2.5 rounded-lg bg-[#047857] hover:bg-[#065F46] dark:bg-[#10B981] dark:hover:bg-[#059669] text-white dark:text-[#090D16] text-sm font-semibold text-center"
              >
                {user ? t('landing.nav.goToDashboard') : t('landing.nav.createAccount')}
              </button>
            </div>
          </div>
        )}
      </header>

      <main>
        {/* COMPACT RESPONSIVE HERO */}
        <section className="pt-5 pb-10 sm:pt-6 sm:pb-12 lg:pt-7 lg:pb-14">
          <div className={CONTAINER_CLASS}>
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 xl:gap-12 items-start lg:items-center">
              {/* Left Column */}
              <div className="lg:col-span-6 space-y-5 min-w-0">
                <div className="inline-flex items-center gap-2 px-3 py-1 rounded-md border border-[#E5E7EB] dark:border-white/[0.08] bg-[#FFFFFF] dark:bg-[#111827] max-w-full">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#047857] dark:bg-[#10B981] shrink-0" />
                  <span className="font-mono text-[10px] sm:text-[11px] font-medium uppercase tracking-wider text-[#0F172A] dark:text-[#F8FAFC] truncate">
                    {t('landing.hero.eyebrow')}
                  </span>
                </div>

                <h1 className="font-display text-[clamp(2rem,3.9vw,3.45rem)] leading-[1.12] tracking-[-0.025em] font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                  {t('landing.hero.titlePrefix')}{' '}
                  <span className="text-[#047857] dark:text-[#10B981]">
                    {t('landing.hero.titleHighlight')}
                  </span>
                </h1>

                <p className="text-base sm:text-[17px] leading-relaxed text-[#475569] dark:text-[#94A3B8] max-w-2xl">
                  {t('landing.hero.subtitle')}
                </p>

                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 pt-1">
                  <button
                    type="button"
                    onClick={() => navigate(workspacePath)}
                    className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-lg text-sm font-semibold bg-[#047857] hover:bg-[#065F46] dark:bg-[#10B981] dark:hover:bg-[#059669] text-white dark:text-[#090D16] transition-colors cursor-pointer"
                  >
                    {t('landing.hero.primaryCta')}
                    <ArrowRight className="w-4 h-4" />
                  </button>

                  <button
                    type="button"
                    onClick={() => scrollToSection('scheme-coverage')}
                    className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-lg text-sm font-semibold border border-[#E5E7EB] dark:border-white/[0.08] bg-[#FFFFFF] dark:bg-[#111827] text-[#0F172A] dark:text-[#F8FAFC] hover:border-[#0F172A]/30 dark:hover:border-white/20 transition-colors cursor-pointer"
                  >
                    {t('landing.hero.secondaryCta')}
                  </button>
                </div>

                <div className="pt-3 border-t border-[#E5E7EB] dark:border-white/[0.08] flex flex-wrap items-center gap-x-5 gap-y-1.5 text-xs text-[#475569] dark:text-[#94A3B8]">
                  <span className="inline-flex items-center gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5 text-[#047857] dark:text-[#10B981] shrink-0" />
                    {t('landing.hero.sources')}
                  </span>
                  <span className="font-mono text-[11px] text-[#B45309] dark:text-amber-400">
                    {t('landing.hero.zeroFees')}
                  </span>
                </div>
              </div>

              {/* Right Column: Interactive Product Preview */}
              <div className="lg:col-span-6 min-w-0 w-full">
                <HeroVisual />
              </div>
            </div>
          </div>
        </section>

        <QuickEligibilityPreview />

        {/* CREDIBILITY & COVERAGE STRIP */}
        <section
          aria-label="Platform capabilities summary"
          className="border-y border-[#E5E7EB] dark:border-white/[0.08] bg-[#FFFFFF] dark:bg-[#111827]"
        >
          <div className={CONTAINER_CLASS}>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-px bg-[#E5E7EB] dark:bg-white/[0.08] border-x border-[#E5E7EB] dark:border-white/[0.08]">
              {COVERAGE_METRICS.map((metric) => (
                <div
                  key={metric.labelKey}
                  className="bg-[#FFFFFF] dark:bg-[#111827] p-5 sm:p-6"
                >
                  <p className="font-mono text-[11px] uppercase tracking-wider text-[#475569] dark:text-[#94A3B8]">
                    {t(metric.labelKey)}
                  </p>
                  <p className="mt-1 text-lg font-bold tracking-tight text-[#0F172A] dark:text-[#F8FAFC]">
                    {t(metric.valueKey)}
                  </p>
                  <p className="mt-0.5 text-xs text-[#475569] dark:text-[#94A3B8]">
                    {t(metric.detailKey)}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* 3-STEP WORKFLOW & VAULT */}
        <section id="how-it-works" className="py-12 sm:py-14 lg:py-16">
          <div className={CONTAINER_CLASS}>
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-8">
              <div>
                <p className="font-mono text-xs uppercase tracking-wider text-[#047857] dark:text-[#10B981] mb-1.5">
                  {t('landing.workflow.eyebrow')}
                </p>
                <h2 className="font-display text-[clamp(1.65rem,2.8vw,2.35rem)] leading-[1.18] tracking-[-0.025em] font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                  {t('landing.workflow.title')}
                </h2>
              </div>
              <p className="text-sm text-[#475569] dark:text-[#94A3B8] max-w-md">
                {t('landing.workflow.subtitle')}
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-5 lg:gap-6">
              {WORKFLOW_STEPS.map((step) => {
                const Icon = step.icon;
                return (
                  <div
                    key={step.index}
                    id={step.index === '02' ? 'document-vault' : undefined}
                    className="flex flex-col justify-between rounded-xl border border-[#E5E7EB] dark:border-white/[0.08] bg-[#FFFFFF] dark:bg-[#111827] p-6"
                  >
                    <div>
                      <div className="flex items-center justify-between mb-4 pb-3 border-b border-[#E5E7EB] dark:border-white/[0.08]">
                        <span className="font-mono text-sm font-medium text-[#047857] dark:text-[#10B981]">
                          {step.index}
                        </span>
                        <Icon className="w-4 h-4 text-[#475569] dark:text-[#94A3B8]" />
                      </div>
                      <h3 className="text-base font-semibold text-[#0F172A] dark:text-[#F8FAFC] mb-2">
                        {t(step.titleKey)}
                      </h3>
                      <p className="text-sm leading-relaxed text-[#475569] dark:text-[#94A3B8]">
                        {t(step.descKey)}
                      </p>
                    </div>

                    <div className="mt-5 pt-3 border-t border-[#E5E7EB] dark:border-white/[0.08]">
                      <span className="font-mono text-[11px] uppercase tracking-wider text-[#475569] dark:text-[#94A3B8]">
                        {t(step.metaKey)}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* SCHEME CATEGORIES BENTO GRID */}
        <section
          id="scheme-coverage"
          className="py-12 sm:py-14 lg:py-16 border-y border-[#E5E7EB] dark:border-white/[0.08] bg-[#FFFFFF] dark:bg-[#111827]"
        >
          <div className={CONTAINER_CLASS}>
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-8">
              <div>
                <p className="font-mono text-xs uppercase tracking-wider text-[#047857] dark:text-[#10B981] mb-1.5">
                  {t('landing.schemes.eyebrow')}
                </p>
                <h2 className="font-display text-[clamp(1.65rem,2.8vw,2.35rem)] leading-[1.18] tracking-[-0.025em] font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                  {t('landing.schemes.title')}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => navigate(user ? '/opportunities' : '/signup')}
                className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#047857] hover:text-[#065F46] dark:text-[#10B981] dark:hover:text-emerald-300 transition-colors cursor-pointer shrink-0 self-start md:self-auto"
              >
                {t('landing.schemes.exploreCta')}
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-5 lg:gap-6">
              {SCHEME_CATEGORIES.map((category) => {
                const Icon = category.icon;
                return (
                  <div
                    key={category.code}
                    className="rounded-xl border border-[#E5E7EB] dark:border-white/[0.08] bg-[#FAF9F6] dark:bg-[#161F33] p-6 flex flex-col justify-between"
                  >
                    <div>
                      <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div className="w-9 h-9 rounded-lg border border-[#E5E7EB] dark:border-white/[0.08] bg-[#FFFFFF] dark:bg-[#111827] flex items-center justify-center text-[#047857] dark:text-[#10B981] shrink-0">
                            <Icon className="w-4 h-4" />
                          </div>
                          <div className="min-w-0">
                            <span className="font-mono text-[10px] text-[#475569] dark:text-[#94A3B8] block">
                              {t('landing.cat.label')} {category.code}
                            </span>
                            <h3 className="text-base font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                              {t(category.titleKey)}
                            </h3>
                          </div>
                        </div>

                        <span className="font-mono text-[11px] text-[#B45309] dark:text-amber-400 bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-500/30 px-2 py-0.5 rounded shrink-0">
                          {t(category.highlightKey)}
                        </span>
                      </div>

                      <p className="text-sm leading-relaxed text-[#475569] dark:text-[#94A3B8] mb-4">
                        {t(category.descKey)}
                      </p>
                    </div>

                    <div className="pt-3 border-t border-[#E5E7EB] dark:border-white/[0.08] flex flex-wrap gap-2">
                      {category.criteriaTags.map((tag) => (
                        <span
                          key={tag}
                          className="font-mono text-[11px] font-medium px-2 py-0.5 rounded bg-[#FFFFFF] dark:bg-[#090D16] border border-[#E5E7EB] dark:border-white/[0.08] text-[#047857] dark:text-[#10B981]"
                        >
                          {tag}
                        </span>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* TRUST, PRIVACY & SECURITY */}
        <section id="privacy" className="py-12 sm:py-14 lg:py-16">
          <div className={CONTAINER_CLASS}>
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-8">
              <div>
                <p className="font-mono text-xs uppercase tracking-wider text-[#047857] dark:text-[#10B981] mb-1.5">
                  {t('landing.trust.eyebrow')}
                </p>
                <h2 className="font-display text-[clamp(1.65rem,2.8vw,2.35rem)] leading-[1.18] tracking-[-0.025em] font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                  {t('landing.trust.title')}
                </h2>
              </div>
              <p className="text-sm text-[#475569] dark:text-[#94A3B8] max-w-md">
                {t('landing.trust.subtitle')}
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 lg:gap-5">
              {TRUST_PILLARS.map((pillar) => {
                const Icon = pillar.icon;
                return (
                  <div
                    key={pillar.code}
                    className="rounded-xl border border-[#E5E7EB] dark:border-white/[0.08] bg-[#FFFFFF] dark:bg-[#111827] p-5"
                  >
                    <div className="flex items-center justify-between mb-3">
                      <span className="font-mono text-[11px] text-[#475569] dark:text-[#94A3B8]">
                        {pillar.code}
                      </span>
                      <Icon className="w-4 h-4 text-[#047857] dark:text-[#10B981]" />
                    </div>
                    <h3 className="text-sm font-bold text-[#0F172A] dark:text-[#F8FAFC] mb-1.5">
                      {t(pillar.titleKey)}
                    </h3>
                    <p className="text-xs leading-relaxed text-[#475569] dark:text-[#94A3B8]">
                      {t(pillar.descKey)}
                    </p>
                  </div>
                );
              })}
            </div>
          </div>
        </section>
      </main>

      {/* INSTITUTIONAL FOOTER */}
      <footer className="border-t border-[#E5E7EB] dark:border-white/[0.08] bg-[#FFFFFF] dark:bg-[#111827] py-10">
        <div className={CONTAINER_CLASS}>
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 pb-8 border-b border-[#E5E7EB] dark:border-white/[0.08]">
            <div>
              <div className="flex items-center gap-2 mb-2">
                <div className="w-6 h-6 rounded border border-[#E5E7EB] dark:border-white/[0.12] bg-[#FAF9F6] dark:bg-[#090D16] p-0.5 flex items-center justify-center">
                  <Logo className="w-full h-full" />
                </div>
                <span className="text-sm font-bold tracking-tight text-[#0F172A] dark:text-[#F8FAFC]">
                  BenefitBridge
                </span>
              </div>
              <p className="text-xs text-[#475569] dark:text-[#94A3B8] max-w-md">
                {t('landing.footer.tagline')}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-xs font-medium text-[#475569] dark:text-[#94A3B8]">
              <a href="#how-it-works" className="hover:text-[#0F172A] dark:hover:text-[#F8FAFC]">
                {t('landing.footer.howItWorks')}
              </a>
              <a href="#scheme-coverage" className="hover:text-[#0F172A] dark:hover:text-[#F8FAFC]">
                {t('landing.footer.schemeCoverage')}
              </a>
              <Link to="/about" className="hover:text-[#0F172A] dark:hover:text-[#F8FAFC]">
                {t('landing.footer.about')}
              </Link>
              <Link to="/privacy" className="hover:text-[#0F172A] dark:hover:text-[#F8FAFC]">
                {t('landing.footer.privacy')}
              </Link>
              <Link to="/terms" className="hover:text-[#0F172A] dark:hover:text-[#F8FAFC]">
                {t('landing.footer.terms')}
              </Link>
              <button
                type="button"
                onClick={() => setSupportOpen(true)}
                className="hover:text-[#0F172A] dark:hover:text-[#F8FAFC] cursor-pointer"
              >
                {t('landing.footer.support')}
              </button>
            </div>
          </div>

          <div className="pt-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
            <p className="text-sm text-[#475569] dark:text-[#94A3B8]">
              &copy; {new Date().getFullYear()} BenefitBridge
            </p>
            <p className="text-sm text-[#475569] dark:text-[#94A3B8]">
              {t('landing.footer.builtInIndia')}
            </p>
          </div>
        </div>
      </footer>

      <ContactSupportModal
        isOpen={supportOpen}
        onClose={() => setSupportOpen(false)}
        source="landing"
      />
    </div>
  );
}
