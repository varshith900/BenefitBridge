import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import { useLanguage } from '../hooks/useLanguage';
import { getRankedBenefitsWithStatus } from '../services/prioritizationEngine';
import type { TranslationKey } from '../i18n/translations';
import type { RankedOpportunity } from '../services/prioritizationEngine';
import type { BenefitsCatalogResult } from '../types/benefit';
import {
  createApplication, getApplicationForBenefit, transitionApplication,
} from '../services/applicationService';
import {
  Loader2, ExternalLink, Calendar, CheckCircle2, AlertTriangle,
  Activity, BadgeIndianRupee, ShieldCheck,
  FileWarning, Info, RefreshCw, XCircle, FileText, ArrowRight, X, Sparkles,
} from 'lucide-react';
import { Layout } from '../components/Layout';
import { motion, AnimatePresence } from 'framer-motion';
import { cn } from '../lib/utils';
import { getUserDocuments } from '../services/documentService';
import type { DocumentMetadata } from '../types/document';
import {
  DocumentReadinessBadge,
  DocumentReadinessChecklist,
} from '../components/benefits/DocumentReadinessSection';
import { BenefitSharePrintActions } from '../components/benefits/BenefitSharePrintActions';
import { SourceTrustBadge } from '../components/benefits/SourceTrustBadge';
import { logActivity } from '../services/activityService';

type StatusFilter = 'All' | 'Eligible' | 'Potentially Eligible' | 'Not Eligible';
const STATUS_FILTERS: StatusFilter[] = ['All', 'Eligible', 'Potentially Eligible', 'Not Eligible'];

const STATUS_FILTER_KEYS: Record<StatusFilter, TranslationKey> = {
  All: 'opportunities.filterAll',
  Eligible: 'opportunities.filterEligible',
  'Potentially Eligible': 'opportunities.filterPotential',
  'Not Eligible': 'opportunities.filterNotEligible',
};

function StatusBadge({ status }: { status: RankedOpportunity['result']['status'] }) {
  const { t } = useLanguage();
  const styles = {
    'Eligible': 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-900/50 dark:text-emerald-300 dark:border-emerald-800',
    'Potentially Eligible': 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-900/50 dark:text-amber-300 dark:border-amber-800',
    'Not Eligible': 'bg-red-50 text-red-700 border-red-200 dark:bg-red-900/50 dark:text-red-300 dark:border-red-800',
  };
  const icons = {
    'Eligible': <CheckCircle2 className="w-3 h-3" />,
    'Potentially Eligible': <AlertTriangle className="w-3 h-3" />,
    'Not Eligible': <XCircle className="w-3 h-3" />,
  };
  const label = t(STATUS_FILTER_KEYS[status]);
  return (
    <span className={cn('inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider px-2 py-1 rounded-md border', styles[status])}>
      {icons[status]} {label}
    </span>
  );
}

function ConfidenceBadge({ level }: { level: RankedOpportunity['result']['confidenceLevel'] }) {
  const { t } = useLanguage();
  const styles = {
    HIGH: 'text-emerald-600 bg-emerald-50 dark:text-emerald-400 dark:bg-emerald-900/50',
    MEDIUM: 'text-amber-600 bg-amber-50 dark:text-amber-400 dark:bg-amber-900/50',
    LOW: 'text-slate-500 dark:text-slate-400 bg-slate-100 dark:bg-slate-800',
  };
  const labels = {
    HIGH: t('opportunities.confHigh'),
    MEDIUM: t('opportunities.confMedium'),
    LOW: t('opportunities.confLow'),
  };
  return (
    <span className={cn('inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded', styles[level])}>
      <ShieldCheck className="w-3 h-3" /> {labels[level]}
    </span>
  );
}

function ReadinessBadge({ readiness }: { readiness: RankedOpportunity['applicationReadiness'] }) {
  const { t } = useLanguage();
  const map = {
    'Ready': { style: 'text-emerald-700 bg-emerald-50 border-emerald-200 dark:bg-emerald-900/50 dark:text-emerald-300 dark:border-emerald-800', icon: <CheckCircle2 className="w-3 h-3" />, label: t('opportunities.ready') },
    'Needs Documents': { style: 'text-blue-700 bg-blue-50 border-blue-200 dark:bg-blue-900/50 dark:text-blue-300 dark:border-blue-800', icon: <FileWarning className="w-3 h-3" />, label: t('opportunities.needsDocs') },
    'Needs Profile Info': { style: 'text-amber-700 bg-amber-50 border-amber-200 dark:bg-amber-900/50 dark:text-amber-300 dark:border-amber-800', icon: <Info className="w-3 h-3" />, label: t('opportunities.needsProfile') },
    'Not Eligible': { style: 'text-red-700 bg-red-50 border-red-200 dark:bg-red-900/50 dark:text-red-300 dark:border-red-800', icon: <XCircle className="w-3 h-3" />, label: t('opportunities.filterNotEligible') },
  };
  const { style, icon, label } = map[readiness];
  return (
    <span className={cn('inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded border', style)}>
      {icon} {label}
    </span>
  );
}

function MatchScoreRing({ score, label }: { score: number; label: RankedOpportunity['priorityLabel'] }) {
  const max = 2000;
  const pct = Math.min(100, Math.round((score / max) * 100));
  
  let colorClass = 'text-slate-300 dark:text-slate-700';
  if (label === 'Urgent') colorClass = 'text-red-500';
  else if (label === 'High') colorClass = 'text-amber-500';
  else if (label === 'Medium') colorClass = 'text-blue-500';

  return (
    <div className="flex flex-col items-center justify-center space-y-1">
      <div className="relative w-16 h-16 group">
        {/* Glow effect on hover */}
        <div className={cn("absolute inset-0 rounded-full blur-md opacity-0 group-hover:opacity-40 transition-opacity duration-500 bg-current", colorClass)}></div>
        
        <svg className="w-16 h-16 transform -rotate-90 relative z-10" viewBox="0 0 36 36">
          <path className="text-slate-100 dark:text-slate-800/50 stroke-current" strokeWidth="3" fill="none" d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831" />
          <motion.path 
            className={cn("stroke-current", colorClass)}
            strokeWidth="3" 
            strokeLinecap="round"
            fill="none" 
            strokeDasharray={`${pct}, 100`}
            d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831" 
            initial={{ strokeDasharray: "0, 100" }}
            animate={{ strokeDasharray: `${pct}, 100` }}
            transition={{ duration: 1.5, ease: "easeOut" }}
          />
        </svg>
        <div className="absolute inset-0 flex items-center justify-center">
          <span className="text-sm font-black text-slate-900 dark:text-white">{pct}%</span>
        </div>
      </div>
      <span className={cn("text-[9px] font-bold uppercase tracking-wider", colorClass)}>{label} Match</span>
    </div>
  );
}

export function Opportunities() {
  const { user, userProfile } = useAuth();
  const { t } = useLanguage();
  const navigate = useNavigate();
  const [opportunities, setOpportunities] = useState<RankedOpportunity[]>([]);
  const [catalogStatus, setCatalogStatus] = useState<BenefitsCatalogResult | null>(null);
  const [profileMissing, setProfileMissing] = useState(false);
  const [profileInterests, setProfileInterests] = useState<string[]>([]);
  const [preferredOnly, setPreferredOnly] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<StatusFilter>('Eligible');
  const [sectorFilter, setSectorFilter] = useState<string>('All');
  
  // Application Preparation Modal state
  const [selectedOpp, setSelectedOpp] = useState<RankedOpportunity | null>(null);
  const [showRedirectConfirm, setShowRedirectConfirm] = useState(false);
  const [preparingAction, setPreparingAction] = useState(false);
  const [uploadedDocs, setUploadedDocs] = useState<DocumentMetadata[]>([]);

  const applyRankedResponse = (res: Awaited<ReturnType<typeof getRankedBenefitsWithStatus>>) => {
    setOpportunities(res.opportunities);
    setCatalogStatus(res.catalog);
    setProfileMissing(res.profileMissing);
    const interests = res.profile?.interestedCategories ?? [];
    setProfileInterests(interests);
    const hasPreferredMatches =
      interests.length > 0 &&
      res.opportunities.some((o) => o.result.status === 'Eligible' && o.matchesPreference);
    setPreferredOnly(hasPreferredMatches);
  };

  const load = async (forceRefresh = true) => {
    if (!user) return;
    setLoading(true);
    setErrorMessage(null);
    try {
      const res = await getRankedBenefitsWithStatus(user.uid, { forceRefresh });
      applyRankedResponse(res);
    } catch (err) {
      console.error('Failed to evaluate opportunities:', err);
      setErrorMessage(err instanceof Error ? err.message : 'Unable to load benefit opportunities right now.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!user) return;
    let active = true;
    getUserDocuments(user.uid)
      .then((docs) => {
        if (active) setUploadedDocs(docs);
      })
      .catch(() => {});
    getRankedBenefitsWithStatus(user.uid)
      .then(res => {
        if (!active) return;
        setErrorMessage(null);
        applyRankedResponse(res);
      })
      .catch(err => {
        if (!active) return;
        console.error('Failed to evaluate opportunities:', err);
        setErrorMessage(err instanceof Error ? err.message : 'Unable to load benefit opportunities right now.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [user, userProfile?.updatedAt]);

  const categories = ['All', ...Array.from(new Set(opportunities.map(o => o.benefit.category))).sort()];
  const activeSectorFilter = categories.includes(sectorFilter) ? sectorFilter : 'All';
  const preferredEligibleCount = opportunities.filter(
    (o) => o.matchesPreference && (filter === 'All' ? o.result.status !== 'Not Eligible' : o.result.status === filter)
  ).length;

  const filtered = opportunities.filter(o => {
    const statusMatch = filter === 'All' || o.result.status === filter;
    const sectorMatch = activeSectorFilter === 'All' || o.benefit.category === activeSectorFilter;
    const prefMatch = !preferredOnly || filter === 'Not Eligible' || o.matchesPreference;
    return statusMatch && sectorMatch && prefMatch;
  });

  const eligibleCount = opportunities.filter(o => o.result.status === 'Eligible').length;
  const potentialCount = opportunities.filter(o => o.result.status === 'Potentially Eligible').length;

  const handleOpenApplyModal = (opp: RankedOpportunity) => {
    setSelectedOpp(opp);
  };

  const handlePrepareOnly = async () => {
    if (!user || !selectedOpp) return;
    setPreparingAction(true);
    try {
      let existing = await getApplicationForBenefit(user.uid, selectedOpp.benefit.id);
      if (!existing) {
        existing = await createApplication(user.uid, selectedOpp.benefit, selectedOpp.result, {
          autoStart: false,
          source: 'Opportunity Preparation',
        });
      }
      setSelectedOpp(null);
      navigate(`/applications/${existing.id}`);
    } catch (err) {
      console.error('Failed to prepare application:', err);
    } finally {
      setPreparingAction(false);
    }
  };

  const handleProceedToOfficialPortal = async () => {
    if (!user || !selectedOpp) return;
    setPreparingAction(true);
    try {
      let existing = await getApplicationForBenefit(user.uid, selectedOpp.benefit.id);
      if (!existing) {
        existing = await createApplication(user.uid, selectedOpp.benefit, selectedOpp.result, {
          autoStart: true,
          source: 'Direct Portal Application',
        });
      }

      // Mark state as APPLICATION_STARTED
      if (['INTERESTED', 'PREPARING', 'READY_TO_APPLY'].includes(existing.currentStatus)) {
        existing = await transitionApplication(
          existing.id,
          'APPLICATION_STARTED',
          'USER',
          'User opened the official government portal to begin external application.',
          {
            applicationStartedAt: Date.now(),
            verificationLevel: 1,
            verificationSource: 'Official Portal Redirect',
            agentNotes: 'User redirected to official portal. Awaiting submission confirmation.',
          },
          'External Apply Flow'
        );
      }

      // Log external official portal redirect to AuditLog
      await logActivity(user.uid, 'USER', 'OFFICIAL_PORTAL_REDIRECT', {
        tool: 'SafeExternalRedirect',
        target: selectedOpp.benefit.provenance.applicationUrl,
        result: `Redirected to verified portal for ${selectedOpp.benefit.title}`,
        status: 'SUCCESS',
        relatedApplicationId: existing.id,
      });

      // Open external portal in new tab with safe URL fallback
      const rawUrl = selectedOpp.benefit.provenance.applicationUrl || '';
      const safeUrl = /^https?:\/\//i.test(rawUrl.trim()) ? rawUrl.trim() : null;
      if (safeUrl) {
        window.open(safeUrl, '_blank', 'noopener,noreferrer');
      }
      
      // Close modal and navigate to the application detail page where confirmation will be prompted
      setShowRedirectConfirm(false);
      setSelectedOpp(null);
      navigate(`/applications/${existing.id}`);
    } catch (err) {
      console.error('Failed to start application:', err);
    } finally {
      setPreparingAction(false);
    }
  };

  return (
    <Layout>
      <div className="w-full py-8">
        <div className="flex flex-col md:flex-row md:items-end justify-between mb-8 gap-4">
          <div>
            <h1 className="text-3xl font-bold text-slate-900 dark:text-white tracking-tight mb-2 font-heading">{t('opportunities.title')}</h1>
            <p className="text-slate-600 dark:text-slate-300">
              {t('opportunities.subtitle')}</p>
          </div>
          <button
            onClick={() => load(true)}
            disabled={loading}
            className="inline-flex items-center gap-2 px-4 py-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl text-sm font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 shadow-sm dark:shadow-none transition-all disabled:opacity-50"
          >
            <RefreshCw className={cn("w-4 h-4", loading && "animate-spin")} />
            {loading ? t('opportunities.analyzing') : t('opportunities.rerun')}
          </button>
        </div>

        {/* Catalog Status / Fallback Notices */}
        {catalogStatus?.error && opportunities.length > 0 && (
          <div className="mb-6 flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 rounded-2xl border border-amber-200 dark:border-amber-800/60 bg-amber-50 dark:bg-amber-950/30 text-amber-800 dark:text-amber-300 text-sm">
            <div className="flex items-start gap-2.5">
              <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" />
              <span>{catalogStatus.error}</span>
            </div>
            <button
              onClick={() => load(true)}
              disabled={loading}
              className="self-start sm:self-auto px-3 py-1.5 rounded-lg text-xs font-semibold bg-amber-100 dark:bg-amber-900/50 hover:bg-amber-200 dark:hover:bg-amber-900 transition-colors shrink-0"
            >
              {t('opportunities.retryFirestore')}
            </button>
          </div>
        )}

        {!catalogStatus?.error && catalogStatus?.firestoreEmpty && opportunities.length > 0 && (
          <div className="mb-6 flex items-start gap-2.5 p-4 rounded-2xl border border-blue-200 dark:border-blue-800/60 bg-blue-50 dark:bg-blue-950/30 text-blue-800 dark:text-blue-300 text-sm">
            <Info className="w-4 h-4 mt-0.5 shrink-0" />
            <span>
              Firestore <code className="font-mono text-xs px-1 py-0.5 rounded bg-blue-100 dark:bg-blue-900/50">benefits</code> catalog is not seeded yet — displaying bundled baseline schemes.
            </span>
          </div>
        )}

        {/* Stats Row */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-8">
          {[
            { label: t('opportunities.statTotal'), value: opportunities.length, icon: Activity, color: 'text-slate-600 dark:text-slate-300' },
            { label: t('opportunities.statEligible'), value: eligibleCount, icon: CheckCircle2, color: 'text-emerald-600 dark:text-emerald-400' },
            { label: t('opportunities.statPotential'), value: potentialCount, icon: AlertTriangle, color: 'text-amber-600 dark:text-amber-400' },
            { label: t('opportunities.statValue'), value: '+' + opportunities.filter(o=>o.result.status !== 'Not Eligible').reduce((acc, curr) => acc + (parseInt(curr.benefit.benefitAmount.replace(/\D/g, '')) || 0), 0).toLocaleString('en-IN'), icon: BadgeIndianRupee, color: 'text-blue-600 dark:text-blue-400' },
          ].map((stat, i) => (
            <div key={i} className="bg-white dark:bg-slate-900 rounded-2xl p-4 border border-slate-200 dark:border-slate-800 shadow-sm dark:shadow-none">
              <div className="flex items-center gap-2 text-sm font-medium text-slate-500 dark:text-slate-400 mb-2">
                <stat.icon className="w-4 h-4" /> {stat.label}
              </div>
              <div className={cn("text-2xl font-bold font-heading", stat.color)}>{stat.value}</div>
            </div>
          ))}
        </div>

        {/* Filters */}
        <div className="flex flex-col gap-3 mb-6">
          <div className="flex flex-col md:flex-row gap-3">
            <div className="flex bg-slate-100 dark:bg-slate-900 p-1 rounded-xl border border-slate-200 dark:border-slate-800 w-full md:w-auto overflow-x-auto">
              {STATUS_FILTERS.map(f => (
                <button
                  key={f}
                  type="button"
                  onClick={() => setFilter(f)}
                  className={cn(
                    "flex-1 md:flex-none whitespace-nowrap px-4 py-1.5 rounded-lg text-sm font-medium transition-colors relative",
                    filter === f
                      ? "text-slate-900 dark:text-white"
                      : "text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-300"
                  )}
                >
                  {filter === f && (
                    <motion.div layoutId="statusFilter" className="absolute inset-0 bg-white dark:bg-slate-800 rounded-lg shadow-sm dark:shadow-none z-0" />
                  )}
                  <span className="relative z-10">{t(STATUS_FILTER_KEYS[f])}</span>
                </button>
              ))}
            </div>

            <div className="flex bg-slate-100 dark:bg-slate-900 p-1 rounded-xl border border-slate-200 dark:border-slate-800 w-full md:w-auto overflow-x-auto">
              {categories.map(s => (
                <button
                  key={s}
                  type="button"
                  onClick={() => {
                    setSectorFilter(s);
                    if (s !== 'All') {
                      setPreferredOnly(false);
                    }
                  }}
                  className={cn(
                    "whitespace-nowrap px-4 py-1.5 rounded-lg text-sm font-medium transition-colors relative",
                    activeSectorFilter === s
                      ? "text-slate-900 dark:text-white"
                      : "text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-300"
                  )}
                >
                  {activeSectorFilter === s && (
                    <motion.div layoutId="sectorFilter" className="absolute inset-0 bg-white dark:bg-slate-800 rounded-lg shadow-sm dark:shadow-none z-0" />
                  )}
                  <span className="relative z-10">{s === 'All' ? t('opportunities.filterAll') : s}</span>
                </button>
              ))}
            </div>
          </div>

          {profileInterests.length > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl bg-emerald-50/60 dark:bg-emerald-950/20 border border-emerald-200/70 dark:border-emerald-800/40">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <button
                  type="button"
                  onClick={() => {
                    setPreferredOnly((prev) => !prev);
                    setSectorFilter('All');
                  }}
                  className={cn(
                    'inline-flex items-center gap-1.5 px-3 py-1 rounded-lg font-semibold border transition-colors cursor-pointer',
                    preferredOnly
                      ? 'bg-emerald-600 text-white border-emerald-600'
                      : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-emerald-400'
                  )}
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>My Preferences ({preferredEligibleCount})</span>
                </button>
                <span className="text-slate-600 dark:text-slate-400">
                  Selected: {profileInterests.join(', ')}
                </span>
              </div>
              <button
                type="button"
                onClick={() => navigate('/profile')}
                className="text-xs font-semibold text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer"
              >
                Edit preferences
              </button>
            </div>
          )}
        </div>

        {/* Results */}
        <div className="space-y-4">
          {loading && opportunities.length === 0 && (
            <div className="py-20 text-center text-slate-500 dark:text-slate-400">
              <Loader2 className="w-8 h-8 animate-spin mx-auto mb-4" />
              <p>{t('opportunities.loadingText')}</p>
            </div>
          )}

          {errorMessage && opportunities.length === 0 && !loading && (
            <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-sm dark:shadow-none border border-red-200 dark:border-red-900/60 p-12 text-center">
              <XCircle className="w-12 h-12 mx-auto text-red-400 mb-4" />
              <h3 className="text-lg font-semibold text-slate-900 dark:text-white mb-2 font-heading">{t('opportunities.errorTitle')}</h3>
              <p className="text-slate-500 dark:text-slate-400 text-sm mb-5">{errorMessage}</p>
              <button
                onClick={() => load(true)}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold bg-slate-900 dark:bg-white text-white dark:text-slate-900 hover:bg-slate-700 dark:hover:bg-slate-200 transition-colors"
              >
                <RefreshCw className="w-4 h-4" /> {t('opportunities.tryAgain')}
              </button>
            </div>
          )}

          {profileMissing && !errorMessage && !loading && (
            <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-sm dark:shadow-none border border-slate-200 dark:border-slate-800 p-12 text-center">
              <Info className="w-12 h-12 mx-auto text-amber-500 mb-4" />
              <h3 className="text-lg font-semibold text-slate-900 dark:text-white mb-2 font-heading">{t('opportunities.profileReqTitle')}</h3>
              <p className="text-slate-500 dark:text-slate-400 text-sm mb-5">{t('opportunities.profileReqDesc')}</p>
              <button
                onClick={() => navigate('/profile')}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold bg-emerald-600 text-white hover:bg-emerald-700 transition-colors"
              >
                {t('opportunities.completeProfile')} <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          )}

          {filtered.map((opp, index) => (
            <motion.div
              key={opp.benefit.id}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: index * 0.05 }}
              className={cn(
                "bg-white dark:bg-slate-900 rounded-2xl p-5 md:p-6 shadow-sm dark:shadow-none border transition-all relative overflow-hidden group hover:-translate-y-1 hover:shadow-xl",
                opp.result.status === 'Not Eligible' ? 'border-slate-200 dark:border-slate-800 opacity-75' : 'border-slate-200 dark:border-slate-800 hover:border-emerald-300 dark:hover:border-emerald-700/50'
              )}
            >
              {/* Spotlight Glow */}
              {opp.result.status !== 'Not Eligible' && (
                <div className="absolute inset-0 bg-gradient-to-br from-emerald-50 to-transparent dark:from-emerald-900/10 dark:to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-500 pointer-events-none z-0"></div>
              )}
              <div className="flex flex-col md:flex-row md:items-start gap-5 relative z-10">
                <div className="md:w-[120px] shrink-0 space-y-3 flex flex-col items-center justify-center">
                  <div className="text-4xl font-black text-slate-200 dark:text-slate-800 leading-none font-heading mb-2">#{opp.rank}</div>
                  <MatchScoreRing score={opp.priorityScore} label={opp.priorityLabel} />
                </div>

                <div className="flex-1 min-w-0 space-y-3">
                  <div className="flex flex-wrap items-center gap-2">
                    {opp.rank === 1 && opp.result.status !== 'Not Eligible' && (
                      <span className="bg-red-600 dark:bg-red-500/20 text-white dark:text-red-400 text-[10px] font-bold uppercase tracking-wider px-2 py-1 rounded shadow-sm dark:shadow-none">
                        🔥 {t('opportunities.topPriority')}</span>
                    )}
                    <StatusBadge status={opp.result.status} />
                    <ConfidenceBadge level={opp.result.confidenceLevel} />
                    <ReadinessBadge readiness={opp.applicationReadiness} />
                    <SourceTrustBadge benefit={opp.benefit} />
                    <span className="text-[10px] text-slate-500 dark:text-slate-400 bg-slate-100 dark:bg-slate-800 px-2 py-0.5 rounded font-medium">
                      {opp.benefit.category}
                    </span>
                    {opp.matchesPreference && opp.result.status !== 'Not Eligible' && (
                      <span className="inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800/60">
                        <Sparkles className="w-3 h-3" /> Matches Preference
                      </span>
                    )}
                  </div>

                  <div>
                    <h2 className="text-lg font-bold text-slate-900 dark:text-white leading-snug font-heading">{opp.benefit.title}</h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{opp.benefit.issuer}</p>
                  </div>

                  <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">{opp.benefit.description}</p>

                  <div className="flex flex-wrap gap-3 text-sm">
                    <div className="flex items-center gap-1.5 text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-900/30 px-3 py-1.5 rounded-lg border border-emerald-100 dark:border-emerald-800/50 font-medium">
                      <BadgeIndianRupee className="w-4 h-4" />
                      {opp.benefit.benefitAmount}
                    </div>
                    <div className="flex items-center gap-1.5 text-slate-600 dark:text-slate-300 bg-slate-50 dark:bg-slate-900 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 font-medium">
                      <Calendar className="w-4 h-4 text-slate-400 dark:text-slate-500" />
                      {opp.benefit.deadline}
                    </div>
                    <DocumentReadinessBadge
                      requiredDocuments={opp.benefit.requiredDocuments}
                      uploadedDocs={uploadedDocs}
                    />
                  </div>

                  {opp.matchReason && opp.result.status !== 'Not Eligible' && (
                    <p className="text-xs font-medium text-emerald-700 dark:text-emerald-400 bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200/60 dark:border-emerald-800/40 rounded-lg px-3 py-1.5">
                      {opp.matchReason}
                    </p>
                  )}

                  {opp.prioritySummary && (
                    <p className="text-xs text-slate-500 dark:text-slate-400 italic">💡 {opp.prioritySummary}</p>
                  )}

                  {(opp.result.satisfiedCriteria.length > 0 || opp.result.missingCriteria.length > 0 || opp.result.unmetCriteria.length > 0) && (
                    <div className="mt-3 space-y-1.5 border-t border-slate-100 dark:border-slate-800/50 pt-3">
                      {opp.result.satisfiedCriteria.map((c, i) => (
                        <div key={i} className="flex items-start gap-2 text-xs text-emerald-700 dark:text-emerald-400">
                          <CheckCircle2 className="w-3.5 h-3.5 mt-0.5 shrink-0" /> {c}
                        </div>
                      ))}
                      {opp.result.missingCriteria.map((c, i) => (
                        <div key={i} className="flex items-start gap-2 text-xs text-amber-700 dark:text-amber-400">
                          <Info className="w-3.5 h-3.5 mt-0.5 shrink-0" /> {c}
                        </div>
                      ))}
                      {opp.result.unmetCriteria.map((c, i) => (
                        <div key={i} className="flex items-start gap-2 text-xs text-red-600 dark:text-red-400">
                          <XCircle className="w-3.5 h-3.5 mt-0.5 shrink-0" /> {c}
                        </div>
                      ))}
                    </div>
                  )}

                  {opp.result.missingDocuments.length > 0 && (
                    <div className="mt-2 p-3 bg-blue-50 dark:bg-blue-900/20 border border-blue-100 dark:border-blue-800/50 rounded-xl">
                      <p className="text-xs font-semibold text-blue-700 dark:text-blue-400 mb-1 flex items-center gap-1">
                        <FileWarning className="w-3.5 h-3.5" /> {t('opportunities.docsNeeded')}
                      </p>
                      <ul className="list-disc list-inside text-xs text-blue-700 dark:text-blue-400 space-y-0.5">
                        {opp.result.missingDocuments.map((doc, i) => (
                          <li key={i}>{doc}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>

                {opp.result.status !== 'Not Eligible' && (
                  <div className="md:w-[130px] shrink-0 flex flex-col gap-2 md:border-l md:border-slate-100 dark:md:border-slate-800 md:pl-5 pt-4 md:pt-0 border-t md:border-t-0">
                    <button
                      onClick={() => handleOpenApplyModal(opp)}
                      className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-bold bg-slate-900 dark:bg-white text-white dark:text-slate-900 hover:bg-slate-700 dark:hover:bg-slate-200 transition-all shadow-md dark:shadow-none"
                    >
                      {t('opportunities.applyNow')} <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}
              </div>
            </motion.div>
          ))}

          {filtered.length === 0 && !loading && !errorMessage && !profileMissing && (
            <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-sm dark:shadow-none border border-slate-200 dark:border-slate-800 p-12 text-center">
              <Activity className="w-12 h-12 mx-auto text-slate-200 dark:text-slate-700 mb-4" />
              <h3 className="text-lg font-semibold text-slate-900 dark:text-white mb-2 font-heading">
                {opportunities.length === 0 ? t('opportunities.noSchemes') : t('opportunities.noMatches')}
              </h3>
              <p className="text-slate-500 dark:text-slate-400 text-sm mb-4">
                {opportunities.length === 0
                  ? 'No active benefit schemes were returned. Try refreshing or check your Firestore catalog.'
                  : 'Try adjusting your eligibility status or category filters.'}
              </p>
              {opportunities.length > 0 && (filter !== 'All' || activeSectorFilter !== 'All' || preferredOnly) && (
                <button
                  type="button"
                  onClick={() => {
                    setFilter('All');
                    setSectorFilter('All');
                    setPreferredOnly(false);
                  }}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors"
                >
                  {t('opportunities.resetFilters')}
                </button>
              )}
            </div>
          )}
        </div>
      </div>

      {/* ── APPLICATION PREPARATION MODAL (SECTION 5) ─────────────────────────── */}
      <AnimatePresence>
        {selectedOpp && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm">
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 20 }}
              className="bg-white dark:bg-slate-900 rounded-3xl max-w-xl w-full border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden relative"
            >
              {/* Modal Header */}
              <div className="p-6 bg-gradient-to-r from-slate-900 to-slate-800 text-white relative">
                <button
                  onClick={() => {
                    setShowRedirectConfirm(false);
                    setSelectedOpp(null);
                  }}
                  className="absolute top-5 right-5 text-slate-400 hover:text-white p-1 rounded-full bg-slate-800/60 hover:bg-slate-700 transition-colors"
                >
                  <X className="w-5 h-5" />
                </button>
                <div className="flex items-center gap-2 mb-1">
                  <span className="text-[10px] font-bold uppercase tracking-widest text-emerald-400 bg-emerald-950/60 px-2.5 py-0.5 rounded-full border border-emerald-800/50">
                    {t('opportunities.modalPrepBadge')}
                  </span>
                  <span className="text-[10px] font-medium text-slate-300">
                    {selectedOpp.benefit.category}
                  </span>
                </div>
                <h2 className="text-xl font-bold text-white font-heading leading-tight">{selectedOpp.benefit.title}</h2>
                <p className="text-xs text-slate-300 mt-1">{selectedOpp.benefit.issuer}</p>
                <div className="mt-2.5">
                  <SourceTrustBadge benefit={selectedOpp.benefit} />
                </div>
              </div>

              {/* Modal Content */}
              <div className="p-6 space-y-5 max-h-[65vh] overflow-y-auto">
                {/* Readiness summary */}
                <div className="flex items-center justify-between p-4 bg-slate-50 dark:bg-slate-950/60 rounded-2xl border border-slate-100 dark:border-slate-800">
                  <div>
                    <div className="text-xs font-semibold text-slate-400 uppercase tracking-wider">{t('opportunities.modalReadiness')}</div>
                    <div className="text-2xl font-black text-slate-900 dark:text-white mt-0.5">
                      {selectedOpp.priorityScore ? Math.min(100, Math.round((selectedOpp.priorityScore / 2000) * 100)) : 80}%
                    </div>
                  </div>
                  <div className="text-right">
                    <StatusBadge status={selectedOpp.result.status} />
                    <div className="text-[11px] text-slate-400 mt-1">{t('opportunities.modalDeadline')} {selectedOpp.benefit.deadline}</div>
                  </div>
                </div>

                {/* Share & Print Actions */}
                <BenefitSharePrintActions
                  benefit={selectedOpp.benefit}
                  eligibilityResult={selectedOpp.result}
                  uploadedDocs={uploadedDocs}
                />

                {/* Documents Checklist */}
                <DocumentReadinessChecklist
                  benefit={selectedOpp.benefit}
                  eligibilityResult={selectedOpp.result}
                  uploadedDocs={uploadedDocs}
                />

                <div className="hidden">
                  <h3 className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-2.5 flex items-center gap-1.5">
                    <FileText className="w-3.5 h-3.5 text-emerald-500" /> {t('opportunities.modalDocCheck')}
                  </h3>
                  <div className="space-y-2">
                    {selectedOpp.benefit.requiredDocuments.map((doc, idx) => {
                      const isMissing = selectedOpp.result.missingDocuments.includes(doc);
                      return (
                        <div
                          key={idx}
                          className={cn(
                            "flex items-center justify-between p-3 rounded-xl text-xs font-medium border",
                            isMissing
                              ? "bg-amber-50/50 dark:bg-amber-950/20 border-amber-200 dark:border-amber-900/50 text-amber-800 dark:text-amber-300"
                              : "bg-emerald-50/50 dark:bg-emerald-950/20 border-emerald-200 dark:border-emerald-900/50 text-emerald-800 dark:text-emerald-300"
                          )}
                        >
                          <div className="flex items-center gap-2">
                            {isMissing ? (
                              <XCircle className="w-4 h-4 text-amber-500 shrink-0" />
                            ) : (
                              <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                            )}
                            <span>{doc}</span>
                          </div>
                          <span className={cn(
                            "text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded",
                            isMissing ? "bg-amber-200/60 dark:bg-amber-900/60 text-amber-900 dark:text-amber-200" : "bg-emerald-200/60 dark:bg-emerald-900/60 text-emerald-900 dark:text-emerald-200"
                          )}>
                            {isMissing ? t('opportunities.missingInVault') : t('opportunities.readyInVault')}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* What BenefitBridge will do */}
                <div className="p-3.5 bg-blue-50 dark:bg-blue-950/30 border border-blue-100 dark:border-blue-900/40 rounded-xl text-xs text-blue-800 dark:text-blue-300 space-y-1">
                  <p className="font-bold flex items-center gap-1.5">
                    <ShieldCheck className="w-4 h-4 text-blue-600" /> {t('opportunities.modalWorkflowTitle')}
                  </p>
                  <p className="text-[11px] leading-relaxed">
                    Clicking <strong>{t('opportunities.openPortalBtn')}</strong> will create a live application tracking record in your workspace, preserve your progress, and take you to the verified government portal. When you finish, BenefitBridge will record your reference number and manage monitoring.
                  </p>
                </div>
                {/* Scam-Protection Notice */}
                <div className="p-3.5 bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900/50 rounded-xl text-xs text-amber-900 dark:text-amber-200 space-y-1">
                  <p className="font-bold flex items-center gap-1.5">
                    <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" /> {t('trust.scamNoticeTitle')}
                  </p>
                  <p className="text-[11px] leading-relaxed">
                    {t('trust.scamNoticeBody')}
                  </p>
                </div>
              </div>

              {/* Safe External Redirect Confirmation or Modal Actions */}
              {showRedirectConfirm ? (
                <div className="p-5 border-t border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/70 dark:bg-emerald-950/30 space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-xs font-bold text-emerald-900 dark:text-emerald-200 flex items-center gap-1.5">
                        <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                        {t('trust.redirectConfirmTitle')}
                      </p>
                      <p className="text-[11px] text-slate-600 dark:text-slate-300 mt-1">
                        <span className="font-semibold">{t('trust.redirectDestination')}:</span>{' '}
                        <span className="font-mono break-all underline decoration-dotted text-emerald-800 dark:text-emerald-300">
                          {selectedOpp.benefit.provenance.applicationUrl}
                        </span>
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2 text-[11px]">
                    <span className="px-2 py-0.5 rounded bg-emerald-100 dark:bg-emerald-900/50 text-emerald-800 dark:text-emerald-200 font-semibold">
                      {t('trust.docsReadySummary')}: {selectedOpp.benefit.requiredDocuments.length - selectedOpp.result.missingDocuments.length}/{selectedOpp.benefit.requiredDocuments.length}
                    </span>
                    {selectedOpp.result.missingDocuments.length > 0 && (
                      <span className="px-2 py-0.5 rounded bg-amber-100 dark:bg-amber-900/50 text-amber-800 dark:text-amber-200 font-semibold">
                        {t('trust.docsMissingSummary')}: {selectedOpp.result.missingDocuments.join(', ')}
                      </span>
                    )}
                  </div>
                  <div className="flex flex-col sm:flex-row gap-2.5 pt-1">
                    <button
                      type="button"
                      onClick={() => setShowRedirectConfirm(false)}
                      disabled={preparingAction}
                      className="flex-1 px-4 py-2.5 rounded-xl text-xs font-semibold border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-800 transition-colors"
                    >
                      {t('trust.stayHere')}
                    </button>
                    <button
                      type="button"
                      onClick={handleProceedToOfficialPortal}
                      disabled={preparingAction}
                      className="flex-1 px-4 py-2.5 rounded-xl text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white transition-all shadow-md flex items-center justify-center gap-2"
                    >
                      {preparingAction ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <>
                          {t('trust.continueToOfficialSite')} <ExternalLink className="w-4 h-4" />
                        </>
                      )}
                    </button>
                  </div>
                </div>
              ) : (
                <div className="p-6 border-t border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/40 flex flex-col sm:flex-row gap-3">
                  <button
                    type="button"
                    onClick={handlePrepareOnly}
                    disabled={preparingAction}
                    className="flex-1 px-4 py-3 rounded-xl text-xs font-semibold border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors flex items-center justify-center gap-2"
                  >
                    <FileText className="w-4 h-4" /> {t('opportunities.prepareBtn')}
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowRedirectConfirm(true)}
                    disabled={preparingAction}
                    className="flex-1 px-4 py-3 rounded-xl text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white transition-all shadow-md flex items-center justify-center gap-2"
                  >
                    {t('opportunities.openPortalBtn')} <ExternalLink className="w-4 h-4" />
                  </button>
                </div>
              )}
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </Layout>
  );
}
