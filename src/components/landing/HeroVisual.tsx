import { useState } from 'react';
import {
  CheckCircle2,
  AlertCircle,
  FileCheck2,
  ShieldCheck,
  Terminal,
  ArrowUpRight,
} from 'lucide-react';
import { useLanguage } from '../../hooks/useLanguage';

interface SchemeMatch {
  id: string;
  name: string;
  source: string;
  amount: string;
  status: 'Ready' | '1 Doc Pending';
  deadline: string;
  ruleNote: string;
}

interface VaultItem {
  name: string;
  meta: string;
  ready: boolean;
}

interface ProfileScenario {
  id: 'student' | 'farmer';
  label: string;
  tags: string[];
  schemes: SchemeMatch[];
  vault: VaultItem[];
  agentNote: string;
  agentAction: string;
}

const SCENARIOS: Record<'student' | 'farmer', ProfileScenario> = {
  student: {
    id: 'student',
    label: 'Undergraduate · MH',
    tags: ['STATE: MH', 'INCOME ≤ ₹2,50,000', 'CATEGORY: SC', 'UG STUDENT'],
    schemes: [
      {
        id: 'nsp-sc',
        name: 'Post-Matric Scholarship for SC (NSP)',
        source: 'scholarships.gov.in',
        amount: '₹1,200/mo + Fee',
        status: 'Ready',
        deadline: 'Annual Cycle',
        ruleNote:
          'All 4 eligibility rules satisfied for NSP Post-Matric (Income ≤ ₹2.5L, SC category, UG level). Aadhaar, Income Certificate, and Bank Passbook verified in Vault.',
      },
      {
        id: 'mahadbt',
        name: 'MahaDBT Post Matric Scholarship',
        source: 'mahadbt.maharashtra.gov.in',
        amount: '100% Tuition + Maint.',
        status: '1 Doc Pending',
        deadline: 'Due 30 Nov',
        ruleNote:
          'MH domicile & income ≤ ₹8L criteria met. MahaDBT autofill packet is 75% staged—upload Domicile Certificate (PDF/JPG ≤ 700 KB) to clear final blocker.',
      },
      {
        id: 'pm-jay-s',
        name: 'Ayushman Bharat PM-JAY Cover',
        source: 'nha.gov.in',
        amount: '₹5,00,000 / yr',
        status: 'Ready',
        deadline: 'Ongoing',
        ruleNote:
          'Household income ≤ ₹5L threshold matched. Aadhaar Card & Income Certificate are staged in Vault for family verification at empanelled centres.',
      },
    ],
    vault: [
      { name: 'Aadhaar Card', meta: 'PDF · 184 KB', ready: true },
      { name: 'Income Certificate', meta: 'PDF · 312 KB', ready: true },
      { name: 'Bank Passbook Front Page', meta: 'JPG · 240 KB', ready: true },
      { name: 'Domicile Certificate', meta: 'Required for MahaDBT', ready: false },
    ],
    agentNote:
      '4/4 eligibility rules matched for NSP Post-Matric. MahaDBT autofill packet is 75% staged—upload Domicile Certificate (≤ 700 KB) to complete submission readiness.',
    agentAction: 'Missing 1 proof: Domicile Certificate',
  },
  farmer: {
    id: 'farmer',
    label: 'Farmer · Rural',
    tags: ['OCCUPATION: FARMER', 'INCOME ≤ ₹2,50,000', 'RURAL HOUSEHOLD'],
    schemes: [
      {
        id: 'pm-kisan',
        name: 'PM-KISAN Samman Nidhi',
        source: 'pmkisan.gov.in',
        amount: '₹6,000 / yr',
        status: 'Ready',
        deadline: 'DBT 3x ₹2,000',
        ruleNote:
          'Verified 7/12 Land Record & DBT Bank Passbook in Vault. All PM-KISAN farmer eligibility rules satisfied; packet ready for portal entry.',
      },
      {
        id: 'pmfby',
        name: 'PM Fasal Bima Yojana (PMFBY)',
        source: 'pmfby.gov.in',
        amount: '1.5%–2% Cap',
        status: '1 Doc Pending',
        deadline: 'Rabi Window',
        ruleNote:
          'Land holding proof verified for Rabi crop insurance window. Attach Kisan Credit Card (KCC) copy if availing institutional loan linkage.',
      },
      {
        id: 'pmay-g',
        name: 'PMAY – Gramin Housing Support',
        source: 'pmayg.nic.in',
        amount: '₹1,20,000 Grant',
        status: 'Ready',
        deadline: 'Ongoing',
        ruleNote:
          'Rural household & income ≤ ₹2.5L rules matched. Aadhaar & Bank Passbook verified in Vault for Gram Panchayat priority verification.',
      },
    ],
    vault: [
      { name: 'Aadhaar Card', meta: 'PDF · 190 KB', ready: true },
      { name: 'Land Record (7/12 Extract)', meta: 'PDF · 420 KB', ready: true },
      { name: 'Bank Passbook Front Page', meta: 'PDF · 215 KB', ready: true },
      { name: 'Kisan Credit Card (KCC)', meta: 'Optional · Speeds PMFBY', ready: false },
    ],
    agentNote:
      'Verified land holding & DBT bank passbook in Vault. PM-KISAN packet is ready for portal entry; Rabi crop season deadline flagged for PMFBY.',
    agentAction: 'Season deadline: Rabi PMFBY enrollment',
  },
};

export function HeroVisual() {
  const { t } = useLanguage();
  const [activeProfile, setActiveProfile] = useState<'student' | 'farmer'>('student');
  const [selectedSchemeId, setSelectedSchemeId] = useState<string>('nsp-sc');

  const scenario = SCENARIOS[activeProfile];
  const selectedScheme =
    scenario.schemes.find((s) => s.id === selectedSchemeId) ?? scenario.schemes[0];

  const handleProfileSwitch = (next: 'student' | 'farmer') => {
    setActiveProfile(next);
    setSelectedSchemeId(SCENARIOS[next].schemes[0].id);
  };

  return (
    <div
      className="w-full rounded-xl border border-[#E5E7EB] dark:border-white/[0.08] bg-[#FFFFFF] dark:bg-[#111827] shadow-[0_1px_2px_rgba(15,23,42,0.04),0_12px_32px_-12px_rgba(15,23,42,0.08)] dark:shadow-[0_16px_40px_-16px_rgba(0,0,0,0.65)] overflow-hidden"
      aria-label="Interactive BenefitBridge eligibility and vault preview"
    >
      {/* Top Window Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 border-b border-[#E5E7EB] dark:border-white/[0.08] bg-[#FAF9F6] dark:bg-[#161F33]">
        <div className="flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 text-[#047857] dark:text-[#10B981]" />
          <span className="font-mono text-[11px] font-medium uppercase tracking-wider text-[#0F172A] dark:text-[#F8FAFC]">
            {t('heroVisual.title')}
          </span>
        </div>

        {/* Profile Preset Switcher */}
        <div
          className="inline-flex items-center rounded-lg border border-[#E5E7EB] dark:border-white/[0.08] bg-[#FFFFFF] dark:bg-[#090D16] p-0.5"
          role="tablist"
          aria-label="Sample citizen profile"
        >
          {(['student', 'farmer'] as const).map((key) => {
            const isActive = activeProfile === key;
            return (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => handleProfileSwitch(key)}
                className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                  isActive
                    ? 'bg-[#047857] dark:bg-[#10B981] text-white dark:text-[#090D16]'
                    : 'text-[#475569] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-[#F8FAFC]'
                }`}
              >
                {key === 'student' ? t('heroVisual.studentLabel') : t('heroVisual.farmerLabel')}
              </button>
            );
          })}
        </div>
      </div>

      {/* Criteria Bar */}
      <div className="px-4 py-2 border-b border-[#E5E7EB] dark:border-white/[0.08] bg-[#FFFFFF] dark:bg-[#111827] flex flex-wrap items-center gap-1.5">
        {scenario.tags.map((tag) => (
          <span
            key={tag}
            className="font-mono text-[11px] px-2 py-0.5 rounded border border-[#E5E7EB] dark:border-white/[0.08] bg-[#FAF9F6] dark:bg-[#161F33] text-[#475569] dark:text-[#94A3B8]"
          >
            {tag}
          </span>
        ))}
      </div>

      {/* Matched Schemes Table */}
      <div className="p-3.5 space-y-3">
        <div>
          <div className="flex items-center justify-between mb-1.5">
            <span className="text-xs font-semibold uppercase tracking-wider text-[#475569] dark:text-[#94A3B8]">
              {t('heroVisual.matchedSchemes')} ({scenario.schemes.length})
            </span>
            <span className="font-mono text-[11px] text-[#047857] dark:text-[#10B981] flex items-center gap-1">
              <CheckCircle2 className="w-3.5 h-3.5" />
              {t('heroVisual.ruleVerified')}
            </span>
          </div>

          <div className="divide-y divide-[#E5E7EB] dark:divide-white/[0.08] border border-[#E5E7EB] dark:border-white/[0.08] rounded-lg overflow-hidden">
            {scenario.schemes.map((scheme) => {
              const selected = selectedSchemeId === scheme.id;
              const isReady = scheme.status === 'Ready';
              return (
                <button
                  key={scheme.id}
                  type="button"
                  onClick={() => setSelectedSchemeId(scheme.id)}
                  className={`w-full text-left px-3 py-2 flex items-center justify-between gap-3 transition-colors cursor-pointer border-l-2 ${
                    selected
                      ? 'bg-[#FAF9F6] dark:bg-[#161F33] border-l-[#047857] dark:border-l-[#10B981]'
                      : 'bg-[#FFFFFF] dark:bg-[#111827] border-l-transparent hover:bg-[#FAF9F6]/60 dark:hover:bg-[#161F33]/60'
                  }`}
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <p className="text-xs sm:text-sm font-semibold text-[#0F172A] dark:text-[#F8FAFC] truncate">
                        {scheme.name}
                      </p>
                      <ArrowUpRight className="w-3.5 h-3.5 shrink-0 text-[#475569] dark:text-[#94A3B8]" />
                    </div>
                    <p className="font-mono text-[10px] sm:text-[11px] text-[#475569] dark:text-[#94A3B8] truncate">
                      {scheme.source} · {scheme.deadline}
                    </p>
                  </div>

                  <div className="text-right shrink-0">
                    <p className="font-mono text-[11px] sm:text-xs font-medium text-[#0F172A] dark:text-[#F8FAFC] tabular-nums">
                      {scheme.amount}
                    </p>
                    <span
                      className={`inline-block mt-0.5 font-mono text-[10px] font-medium px-1.5 py-0.5 rounded ${
                        isReady
                          ? 'bg-emerald-50 text-[#047857] border border-emerald-200 dark:bg-emerald-950/60 dark:text-[#10B981] dark:border-emerald-500/30'
                          : 'bg-amber-50 text-[#B45309] border border-amber-200 dark:bg-amber-950/50 dark:text-amber-400 dark:border-amber-500/30'
                      }`}
                    >
                      {isReady ? t('heroVisual.ready') : t('heroVisual.pendingDoc')}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Document Vault Status */}
        <div>
          <div className="flex items-center justify-between mb-1.5">
            <span className="text-xs font-semibold uppercase tracking-wider text-[#475569] dark:text-[#94A3B8]">
              {t('heroVisual.vaultChecklist')}
            </span>
            <span className="font-mono text-[11px] text-[#475569] dark:text-[#94A3B8]">
              {t('heroVisual.verifiedCount')}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
            {scenario.vault.map((doc) => (
              <div
                key={doc.name}
                className="flex items-start gap-2 px-2.5 py-1.5 rounded-lg border border-[#E5E7EB] dark:border-white/[0.08] bg-[#FAF9F6] dark:bg-[#090D16]"
              >
                {doc.ready ? (
                  <FileCheck2 className="w-3.5 h-3.5 text-[#047857] dark:text-[#10B981] shrink-0 mt-0.5" />
                ) : (
                  <AlertCircle className="w-3.5 h-3.5 text-[#B45309] dark:text-amber-400 shrink-0 mt-0.5" />
                )}
                <div className="min-w-0">
                  <p className="text-xs font-medium text-[#0F172A] dark:text-[#F8FAFC] truncate">
                    {doc.name}
                  </p>
                  <p
                    className={`font-mono text-[10px] truncate ${
                      doc.ready
                        ? 'text-[#475569] dark:text-[#94A3B8]'
                        : 'text-[#B45309] dark:text-amber-400'
                    }`}
                  >
                    {doc.meta}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Agent Workspace Verification Snippet */}
        <div className="rounded-lg border border-[#E5E7EB] dark:border-white/[0.08] bg-[#FAF9F6] dark:bg-[#161F33] p-3">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
            <div className="flex items-center gap-1.5">
              <Terminal className="w-3.5 h-3.5 text-[#047857] dark:text-[#10B981] shrink-0" />
              <span className="font-mono text-[11px] font-medium uppercase tracking-wider text-[#0F172A] dark:text-[#F8FAFC]">
                {t('heroVisual.agentVerification')}
              </span>
            </div>
            <span className="font-mono text-[10px] text-[#B45309] dark:text-amber-400 bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-500/30 px-2 py-0.5 rounded">
              {scenario.agentAction}
            </span>
          </div>
          <p className="text-xs leading-relaxed text-[#475569] dark:text-[#94A3B8]">
            {selectedScheme.ruleNote || scenario.agentNote}
          </p>
        </div>
      </div>
    </div>
  );
}
