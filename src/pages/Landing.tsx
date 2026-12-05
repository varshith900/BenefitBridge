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
import { useAuth } from '../hooks/useAuth';
import { useTheme } from '../hooks/useTheme';

const COVERAGE_METRICS = [
  {
    label: 'Scheme Coverage',
    value: 'Central & State',
    detail: 'myScheme, NSP, MahaDBT, PM-KISAN & NHA',
  },
  {
    label: 'Eligibility Engine',
    value: 'Rule-Verified',
    detail: 'Deterministic income, state & category checks',
  },
  {
    label: 'Document Vault',
    value: '100+ Doc Types',
    detail: 'Encrypted PDF, JPG, PNG & WebP storage',
  },
  {
    label: 'Citizen Access',
    value: '₹0 Platform Fee',
    detail: 'Direct official portal links, zero middlemen',
  },
];

const WORKFLOW_STEPS = [
  {
    index: '01',
    title: 'Build Your Eligibility Profile',
    description:
      'Set annual income, state residency, education, and category once. Deterministic rules evaluate central and state schemes immediately.',
    meta: 'STATE · INCOME · CATEGORY · EDUCATION',
    icon: UserCheck,
  },
  {
    index: '02',
    title: 'Verify in Document Vault',
    description:
      'Store Income, Caste, and Domicile Certificates, Marksheets, and Bank Passbooks with automated format and 700 KB readiness checks.',
    meta: 'PDF / JPG / PNG / WEBP · ≤ 700 KB',
    icon: FileCheck2,
  },
  {
    index: '03',
    title: 'AI Case Manager & Autofill',
    description:
      'Inspects your Vault documents, flags missing proofs and upcoming deadlines, explains scheme rules, and prepares structured autofill packets.',
    meta: 'PROOF AUDIT · DEADLINES · AUTOFILL',
    icon: Bot,
  },
];

const SCHEME_CATEGORIES = [
  {
    code: '01',
    title: 'Higher Education Scholarships',
    icon: GraduationCap,
    description:
      'NSP Post-Matric, MahaDBT, PM YASASVI, NMMS merit scholarships, and NSFDC concessional loans.',
    criteriaTags: ['INCOME ≤ ₹2.5L–₹8L', 'CLASS 9 TO PG', 'UP TO ₹1,25,000/YR'],
    highlight: 'Tuition + Maintenance',
  },
  {
    code: '02',
    title: 'Farmer & Rural Support',
    icon: Sprout,
    description:
      'PM-KISAN income transfers, PMFBY crop insurance, Kisan Credit Card financing, and PMAY-Gramin housing.',
    criteriaTags: ['₹6,000/YR DBT', '1.5%–2% CROP CAP', '4% KCC CREDIT'],
    highlight: 'DBT & Crop Cover',
  },
  {
    code: '03',
    title: 'Healthcare & Maternal Welfare',
    icon: HeartPulse,
    description:
      'Cashless hospitalization under Ayushman Bharat PM-JAY alongside ESIC medical cover for workers and families.',
    criteriaTags: ['₹5,00,000/YR COVER', 'CASHLESS CARE', 'AADHAAR + RATION'],
    highlight: 'Hospitalization Cover',
  },
  {
    code: '04',
    title: 'MSME & Skill Grants',
    icon: Briefcase,
    description:
      'Collateral-free PM Mudra (Shishu) and PM SVANidhi loans, Udyam MSME benefits, and e-Shram worker cover.',
    criteriaTags: ['UP TO ₹50,000 LOAN', 'ZERO COLLATERAL', '₹2L PMSBY COVER'],
    highlight: 'Credit & Welfare',
  },
];

const TRUST_PILLARS = [
  {
    code: '01 / AUTH',
    title: 'Firebase UID Isolation',
    description: 'Profiles, applications, and audit logs are strictly scoped to your user ID.',
    icon: Lock,
  },
  {
    code: '02 / VAULT',
    title: 'Owner-Only Storage',
    description: 'Documents live in per-user Firestore collections guarded by strict security rules.',
    icon: Database,
  },
  {
    code: '03 / PROXY',
    title: 'Server-Side AI Execution',
    description: 'AI guidance runs through authenticated Cloud Functions with zero exposed keys.',
    icon: Server,
  },
  {
    code: '04 / RULES',
    title: 'Deterministic Matching',
    description: 'Income, state, and proof requirements are evaluated by auditable rule logic.',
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
                How It Works
              </a>
              <a
                href="#scheme-coverage"
                className="px-3.5 py-1.5 rounded-full text-[13px] font-medium text-[#475569] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-[#F8FAFC] hover:bg-[#FAF9F6] dark:hover:bg-[#161F33] transition-colors whitespace-nowrap"
              >
                Schemes
              </a>
              <a
                href="#document-vault"
                className="px-3.5 py-1.5 rounded-full text-[13px] font-medium text-[#475569] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-[#F8FAFC] hover:bg-[#FAF9F6] dark:hover:bg-[#161F33] transition-colors whitespace-nowrap"
              >
                Document Vault
              </a>
              <a
                href="#privacy"
                className="px-3.5 py-1.5 rounded-full text-[13px] font-medium text-[#475569] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-[#F8FAFC] hover:bg-[#FAF9F6] dark:hover:bg-[#161F33] transition-colors whitespace-nowrap"
              >
                Security
              </a>
              <Link
                to="/about"
                className="px-3.5 py-1.5 rounded-full text-[13px] font-medium text-[#475569] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-[#F8FAFC] hover:bg-[#FAF9F6] dark:hover:bg-[#161F33] transition-colors whitespace-nowrap"
              >
                About
              </Link>
            </nav>

            {/* Actions */}
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={toggleTheme}
                aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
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
                  Sign In
                </button>
              )}

              <button
                type="button"
                onClick={() => navigate(workspacePath)}
                className="hidden sm:inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-[13px] font-semibold bg-[#047857] hover:bg-[#065F46] dark:bg-[#10B981] dark:hover:bg-[#059669] text-white dark:text-[#090D16] shadow-2xs transition-colors cursor-pointer whitespace-nowrap"
              >
                {user ? 'Go to Dashboard' : 'Create Account'}
                <ArrowRight className="w-3.5 h-3.5" />
              </button>

              <button
                type="button"
                aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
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
                How It Works
              </a>
              <a
                href="#scheme-coverage"
                onClick={() => setMobileMenuOpen(false)}
                className="block px-3 py-2 rounded-lg text-sm font-medium text-[#0F172A] dark:text-[#F8FAFC] hover:bg-[#FFFFFF] dark:hover:bg-[#111827]"
              >
                Schemes
              </a>
              <a
                href="#document-vault"
                onClick={() => setMobileMenuOpen(false)}
                className="block px-3 py-2 rounded-lg text-sm font-medium text-[#0F172A] dark:text-[#F8FAFC] hover:bg-[#FFFFFF] dark:hover:bg-[#111827]"
              >
                Document Vault
              </a>
              <a
                href="#privacy"
                onClick={() => setMobileMenuOpen(false)}
                className="block px-3 py-2 rounded-lg text-sm font-medium text-[#0F172A] dark:text-[#F8FAFC] hover:bg-[#FFFFFF] dark:hover:bg-[#111827]"
              >
                Security
              </a>
              <Link
                to="/about"
                onClick={() => setMobileMenuOpen(false)}
                className="block px-3 py-2 rounded-lg text-sm font-medium text-[#0F172A] dark:text-[#F8FAFC] hover:bg-[#FFFFFF] dark:hover:bg-[#111827]"
              >
                About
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
                  Sign In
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
                {user ? 'Go to Dashboard' : 'Create Account'}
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
                    Verified Public Welfare &amp; Scholarship Navigator
                  </span>
                </div>

                <h1 className="font-display text-[clamp(2rem,3.9vw,3.45rem)] leading-[1.08] tracking-[-0.025em] font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                  Every eligible scheme and scholarship, matched to your{' '}
                  <span className="text-[#047857] dark:text-[#10B981]">verified profile.</span>
                </h1>

                <p className="text-base sm:text-[17px] leading-relaxed text-[#475569] dark:text-[#94A3B8] max-w-2xl">
                  BenefitBridge checks official eligibility rules across central and state welfare
                  programs, stores your proofs in an encrypted Document Vault, and prepares each
                  application directly without middlemen.
                </p>

                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 pt-1">
                  <button
                    type="button"
                    onClick={() => navigate(workspacePath)}
                    className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-lg text-sm font-semibold bg-[#047857] hover:bg-[#065F46] dark:bg-[#10B981] dark:hover:bg-[#059669] text-white dark:text-[#090D16] transition-colors cursor-pointer"
                  >
                    Start Eligibility Check
                    <ArrowRight className="w-4 h-4" />
                  </button>

                  <button
                    type="button"
                    onClick={() => scrollToSection('scheme-coverage')}
                    className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-lg text-sm font-semibold border border-[#E5E7EB] dark:border-white/[0.08] bg-[#FFFFFF] dark:bg-[#111827] text-[#0F172A] dark:text-[#F8FAFC] hover:border-[#0F172A]/30 dark:hover:border-white/20 transition-colors cursor-pointer"
                  >
                    Explore Schemes
                  </button>
                </div>

                <div className="pt-3 border-t border-[#E5E7EB] dark:border-white/[0.08] flex flex-wrap items-center gap-x-5 gap-y-1.5 text-xs text-[#475569] dark:text-[#94A3B8]">
                  <span className="inline-flex items-center gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5 text-[#047857] dark:text-[#10B981] shrink-0" />
                    myscheme.gov.in &amp; scholarships.gov.in sources
                  </span>
                  <span className="font-mono text-[11px] text-[#B45309] dark:text-amber-400">
                    Direct Portal Access · Zero Fees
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

        {/* CREDIBILITY & COVERAGE STRIP */}
        <section
          aria-label="Platform capabilities summary"
          className="border-y border-[#E5E7EB] dark:border-white/[0.08] bg-[#FFFFFF] dark:bg-[#111827]"
        >
          <div className={CONTAINER_CLASS}>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-px bg-[#E5E7EB] dark:bg-white/[0.08] border-x border-[#E5E7EB] dark:border-white/[0.08]">
              {COVERAGE_METRICS.map((metric) => (
                <div
                  key={metric.label}
                  className="bg-[#FFFFFF] dark:bg-[#111827] p-5 sm:p-6"
                >
                  <p className="font-mono text-[11px] uppercase tracking-wider text-[#475569] dark:text-[#94A3B8]">
                    {metric.label}
                  </p>
                  <p className="mt-1 text-lg font-bold tracking-tight text-[#0F172A] dark:text-[#F8FAFC]">
                    {metric.value}
                  </p>
                  <p className="mt-0.5 text-xs text-[#475569] dark:text-[#94A3B8]">
                    {metric.detail}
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
                  Case Workflow
                </p>
                <h2 className="font-display text-[clamp(1.65rem,2.8vw,2.35rem)] leading-[1.12] tracking-[-0.025em] font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                  From profile to approved application.
                </h2>
              </div>
              <p className="text-sm text-[#475569] dark:text-[#94A3B8] max-w-md">
                Deterministic rule checks paired with encrypted document readiness and AI case
                tracking.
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
                        {step.title}
                      </h3>
                      <p className="text-sm leading-relaxed text-[#475569] dark:text-[#94A3B8]">
                        {step.description}
                      </p>
                    </div>

                    <div className="mt-5 pt-3 border-t border-[#E5E7EB] dark:border-white/[0.08]">
                      <span className="font-mono text-[11px] uppercase tracking-wider text-[#475569] dark:text-[#94A3B8]">
                        {step.meta}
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
                  Scheme Coverage
                </p>
                <h2 className="font-display text-[clamp(1.65rem,2.8vw,2.35rem)] leading-[1.12] tracking-[-0.025em] font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                  Core welfare &amp; scholarship categories.
                </h2>
              </div>
              <button
                type="button"
                onClick={() => navigate(user ? '/opportunities' : '/signup')}
                className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#047857] hover:text-[#065F46] dark:text-[#10B981] dark:hover:text-emerald-300 transition-colors cursor-pointer shrink-0 self-start md:self-auto"
              >
                Explore full catalog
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
                              CATEGORY {category.code}
                            </span>
                            <h3 className="text-base font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                              {category.title}
                            </h3>
                          </div>
                        </div>

                        <span className="font-mono text-[11px] text-[#B45309] dark:text-amber-400 bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-500/30 px-2 py-0.5 rounded shrink-0">
                          {category.highlight}
                        </span>
                      </div>

                      <p className="text-sm leading-relaxed text-[#475569] dark:text-[#94A3B8] mb-4">
                        {category.description}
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
                  Trust &amp; Governance
                </p>
                <h2 className="font-display text-[clamp(1.65rem,2.8vw,2.35rem)] leading-[1.12] tracking-[-0.025em] font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                  Citizen-owned data. Auditable rules.
                </h2>
              </div>
              <p className="text-sm text-[#475569] dark:text-[#94A3B8] max-w-md">
                Identity proofs remain strictly isolated to your authenticated workspace with zero
                black-box eligibility decisions.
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
                      {pillar.title}
                    </h3>
                    <p className="text-xs leading-relaxed text-[#475569] dark:text-[#94A3B8]">
                      {pillar.description}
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
                Civic eligibility navigation, encrypted document readiness, and case management for
                Indian students and citizens.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-xs font-medium text-[#475569] dark:text-[#94A3B8]">
              <a href="#how-it-works" className="hover:text-[#0F172A] dark:hover:text-[#F8FAFC]">
                How It Works
              </a>
              <a href="#scheme-coverage" className="hover:text-[#0F172A] dark:hover:text-[#F8FAFC]">
                Scheme Coverage
              </a>
              <Link to="/about" className="hover:text-[#0F172A] dark:hover:text-[#F8FAFC]">
                About
              </Link>
              <Link to="/privacy" className="hover:text-[#0F172A] dark:hover:text-[#F8FAFC]">
                Privacy Policy
              </Link>
              <Link to="/terms" className="hover:text-[#0F172A] dark:hover:text-[#F8FAFC]">
                Terms
              </Link>
              <button
                type="button"
                onClick={() => setSupportOpen(true)}
                className="hover:text-[#0F172A] dark:hover:text-[#F8FAFC] cursor-pointer"
              >
                Support
              </button>
            </div>
          </div>

          <div className="pt-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
            <p className="text-sm text-[#475569] dark:text-[#94A3B8]">
              &copy; {new Date().getFullYear()} BenefitBridge
            </p>
            <p className="text-sm text-[#475569] dark:text-[#94A3B8]">
              Built with 💚 in India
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
