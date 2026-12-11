import { useState, useEffect, useRef } from 'react';
import { useAuth } from '../hooks/useAuth';
import { useLocation, useNavigate } from 'react-router-dom';
import type { EligibilityPreviewState } from '../components/QuickEligibilityPreview';
import { Button } from '../components/ui/Button';
import { Input } from '../components/ui/Input';
import { updateUserProfile } from '../services/userService';
import {
  AREA_TYPES,
  EDUCATION_LEVELS,
  GENDERS,
  INDIAN_STATES_AND_UTS,
  INSTITUTION_TYPES,
  INTEREST_CATEGORIES,
  MARITAL_STATUSES,
  PRIMARY_ROLES,
  SOCIAL_CATEGORIES,
  deriveEmploymentStatus,
  isProfileOnboardingComplete,
} from '../lib/profileUtils';
import type { BenefitInterestCategory } from '../types/user';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  GraduationCap,
  IndianRupee,
  MapPin,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';

const STEPS = [
  { id: 1, title: 'Basic & Location', subtitle: 'Identity & residency', icon: MapPin },
  { id: 2, title: 'Category & Income', subtitle: 'Financial & social status', icon: IndianRupee },
  { id: 3, title: 'Role & Interests', subtitle: 'Education, livelihood & goals', icon: GraduationCap },
];

export function Onboarding() {
  const { user, userProfile, isOnboarded, refreshOnboardingStatus } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const preview = (location.state as { eligibilityPreview?: EligibilityPreviewState } | null)
    ?.eligibilityPreview;
  const [step, setStep] = useState(1);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const ownProfile =
    user && userProfile && userProfile.uid === user.uid ? userProfile : null;
  const activeUidRef = useRef<string | null>(user?.uid ?? null);

  // Step 1
  const [fullName, setFullName] = useState(
    ownProfile?.fullName || ownProfile?.displayName || user?.displayName || ''
  );
  const [dateOfBirth, setDateOfBirth] = useState(ownProfile?.dateOfBirth || '');
  const [gender, setGender] = useState(ownProfile?.gender || '');
  const [state, setState] = useState(ownProfile?.state || preview?.state || '');
  const [areaType, setAreaType] = useState(ownProfile?.areaType || ownProfile?.ruralUrban || '');
  const [maritalStatus, setMaritalStatus] = useState(ownProfile?.maritalStatus || '');

  // Step 2
  const [category, setCategory] = useState(ownProfile?.category || '');
  const [annualIncome, setAnnualIncome] = useState(
    ownProfile?.annualIncome !== undefined
      ? String(ownProfile.annualIncome)
      : preview?.annualIncome || ''
  );
  const [isBpl, setIsBpl] = useState(Boolean(ownProfile?.isBpl));
  const [isMinority, setIsMinority] = useState(Boolean(ownProfile?.isMinority));
  const [hasDisability, setHasDisability] = useState(Boolean(ownProfile?.hasDisability));
  const [disabilityPercentage, setDisabilityPercentage] = useState(
    ownProfile?.disabilityPercentage !== undefined ? String(ownProfile.disabilityPercentage) : ''
  );

  // Step 3
  const [primaryRole, setPrimaryRole] = useState(ownProfile?.primaryRole || preview?.primaryRole || '');
  const [educationLevel, setEducationLevel] = useState(ownProfile?.educationLevel || '');
  const [institutionType, setInstitutionType] = useState(ownProfile?.institutionType || '');
  const [lastExamPercentage, setLastExamPercentage] = useState(
    ownProfile?.lastExamPercentage !== undefined ? String(ownProfile.lastExamPercentage) : ''
  );
  const [ownsAgriculturalLand, setOwnsAgriculturalLand] = useState(
    Boolean(ownProfile?.ownsAgriculturalLand)
  );
  const [interestedCategories, setInterestedCategories] = useState<BenefitInterestCategory[]>(
    ownProfile?.interestedCategories || []
  );

  // Reset form cleanly if the authenticated user changes so no prior user's state leaks
  useEffect(() => {
    const nextUid = user?.uid ?? null;
    if (activeUidRef.current === nextUid) return;
    activeUidRef.current = nextUid;
    setStep(1);
    setError('');
    setFullName(user?.displayName || '');
    setDateOfBirth('');
    setGender('');
    setState('');
    setAreaType('');
    setMaritalStatus('');
    setCategory('');
    setAnnualIncome('');
    setIsBpl(false);
    setIsMinority(false);
    setHasDisability(false);
    setDisabilityPercentage('');
    setPrimaryRole('');
    setEducationLevel('');
    setInstitutionType('');
    setLastExamPercentage('');
    setOwnsAgriculturalLand(false);
    setInterestedCategories([]);
  }, [user]);

  useEffect(() => {
    if (isOnboarded === true && isProfileOnboardingComplete(userProfile)) {
      navigate('/dashboard', { replace: true });
    }
  }, [isOnboarded, userProfile, navigate]);

  const toggleInterest = (cat: BenefitInterestCategory) => {
    setInterestedCategories((prev) =>
      prev.includes(cat) ? prev.filter((item) => item !== cat) : [...prev, cat]
    );
  };

  const handleSkip = async () => {
    if (!user) return;
    setLoading(true);
    setError('');
    try {
      await updateUserProfile(user.uid, {
        uid: user.uid,
        email: user.email ?? null,
        displayName: user.displayName ?? null,
        onboardingCompleted: true,
        onboardingSkipped: true,
      });
      await refreshOnboardingStatus();
      navigate('/dashboard', { replace: true });
    } catch (err) {
      console.error('Failed to skip onboarding:', err);
      setError('Could not skip right now. Please try again.');
      setLoading(false);
    }
  };

  const validateStep = (targetStep: number): string | null => {
    if (targetStep === 1) {
      if (!fullName.trim()) {
        return 'Please enter your full name in Step 1.';
      }
      if (!state) {
        return 'Please select your State / Union Territory in Step 1.';
      }
      if (dateOfBirth) {
        const dob = new Date(dateOfBirth);
        if (Number.isNaN(dob.getTime()) || dob > new Date()) {
          return 'Please enter a valid date of birth (not in the future).';
        }
      }
    }

    if (targetStep === 2) {
      if (annualIncome.trim() !== '') {
        const parsedIncome = Number(annualIncome);
        if (!Number.isFinite(parsedIncome) || parsedIncome < 0) {
          return 'Please enter a valid non-negative annual income in Step 2.';
        }
      }
      if (hasDisability && disabilityPercentage.trim() !== '') {
        const parsedDisability = Number(disabilityPercentage);
        if (!Number.isFinite(parsedDisability) || parsedDisability < 0 || parsedDisability > 100) {
          return 'Disability percentage must be between 0 and 100.';
        }
      }
    }

    if (targetStep === 3) {
      if (lastExamPercentage.trim() !== '') {
        const parsedExam = Number(lastExamPercentage);
        if (!Number.isFinite(parsedExam) || parsedExam < 0 || parsedExam > 100) {
          return 'Last exam percentage must be between 0 and 100.';
        }
      }
    }

    return null;
  };

  const handleNextStep = () => {
    const validationError = validateStep(step);
    if (validationError) {
      setError(validationError);
      return;
    }
    setError('');
    setStep((s) => Math.min(3, s + 1));
  };

  const handleComplete = async (e?: React.SyntheticEvent) => {
    e?.preventDefault();
    if (!user || step !== 3) return;

    for (const s of [1, 2, 3]) {
      const validationError = validateStep(s);
      if (validationError) {
        setError(validationError);
        setStep(s);
        return;
      }
    }

    setLoading(true);
    setError('');
    try {
      const parsedIncome = annualIncome.trim() !== '' ? Number(annualIncome) : undefined;
      const parsedDisabilityPct =
        hasDisability && disabilityPercentage.trim() !== ''
          ? Number(disabilityPercentage)
          : undefined;
      const parsedExamPct =
        lastExamPercentage.trim() !== '' ? Number(lastExamPercentage) : undefined;

      await updateUserProfile(user.uid, {
        uid: user.uid,
        email: user.email ?? null,
        displayName: fullName.trim() || user.displayName || null,
        fullName: fullName.trim() || undefined,
        dateOfBirth: dateOfBirth || undefined,
        gender: gender || undefined,
        state: state || undefined,
        areaType: areaType || undefined,
        ruralUrban: areaType || undefined,
        maritalStatus: maritalStatus || undefined,
        category: category || undefined,
        annualIncome: Number.isFinite(parsedIncome) ? parsedIncome : undefined,
        isBpl,
        isMinority,
        hasDisability,
        disabilityPercentage: Number.isFinite(parsedDisabilityPct) ? parsedDisabilityPct : undefined,
        primaryRole: primaryRole || undefined,
        employmentStatus: deriveEmploymentStatus(primaryRole, userProfile?.employmentStatus),
        educationLevel: educationLevel || undefined,
        institutionType: institutionType || undefined,
        lastExamPercentage: Number.isFinite(parsedExamPct) ? parsedExamPct : undefined,
        ownsAgriculturalLand,
        interestedCategories,
        onboardingCompleted: true,
        onboardingSkipped: false,
      }, { clearEmptyFields: true });
      await refreshOnboardingStatus();
      navigate('/dashboard', { replace: true });
    } catch (err) {
      console.error('Failed to save eligibility profile:', err);
      const code =
        err && typeof err === 'object' && 'code' in err ? String((err as { code: unknown }).code) : '';
      if (code === 'permission-denied' || code === 'unauthenticated') {
        setError('Your session expired or lacks permission. Please sign out and sign in again.');
      } else if (code === 'unavailable' || code === 'deadline-exceeded') {
        setError('Network or database connection timed out. Your answers are preserved—please try again.');
      } else {
        const message =
          err instanceof Error && err.message ? ` (${err.message})` : '';
        setError(`Failed to save your eligibility profile${message}. Your answers are preserved—please try again.`);
      }
      setLoading(false);
    }
  };

  const selectClassName =
    'flex h-11 w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500 transition-colors';
  const labelClassName =
    'block text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-400 mb-1.5';

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex flex-col justify-center py-10 px-4 sm:px-6 lg:px-8 relative overflow-hidden font-sans">
      <div className="absolute inset-0 bg-mesh opacity-30 pointer-events-none" />

      <div className="sm:mx-auto sm:w-full sm:max-w-2xl relative z-10">
        <div className="flex items-center justify-between mb-6">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-blue-50 dark:bg-blue-950/60 border border-blue-200 dark:border-blue-800 text-blue-700 dark:text-blue-300 text-xs font-mono">
            <Sparkles className="h-3.5 w-3.5" />
            ELIGIBILITY PROFILE SETUP
          </div>
          <button
            type="button"
            onClick={handleSkip}
            disabled={loading}
            className="text-xs font-medium text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200 underline underline-offset-4 transition-colors"
          >
            Skip for now (complete later in Profile)
          </button>
        </div>

        <h1 className="font-serif text-3xl sm:text-4xl text-slate-900 dark:text-white tracking-tight">
          Tailor your benefit matches
        </h1>
        <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
          Accurate profile details ensure you only see scholarships, schemes, and loans you truly qualify for.
        </p>

        {/* Stepper */}
        <div className="mt-6 grid grid-cols-3 gap-3">
          {STEPS.map((s) => {
            const isActive = step === s.id;
            const isDone = step > s.id;
            return (
              <button
                key={s.id}
                type="button"
                onClick={() => {
                  if (s.id < step) {
                    setError('');
                    setStep(s.id);
                  } else if (s.id === step + 1) {
                    handleNextStep();
                  }
                }}
                className={`text-left p-3 rounded-xl border transition-all ${
                  isActive
                    ? 'bg-white dark:bg-slate-900 border-blue-500 shadow-sm'
                    : isDone
                      ? 'bg-emerald-50/70 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800'
                      : 'bg-white/60 dark:bg-slate-900/40 border-slate-200 dark:border-slate-800 opacity-75'
                }`}
              >
                <div className="flex items-center gap-2">
                  <span
                    className={`h-6 w-6 rounded-full flex items-center justify-center text-xs font-mono ${
                      isDone
                        ? 'bg-emerald-600 text-white'
                        : isActive
                          ? 'bg-blue-600 text-white'
                          : 'bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    {isDone ? <Check className="h-3.5 w-3.5" /> : s.id}
                  </span>
                  <span className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                    {s.title}
                  </span>
                </div>
                <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400 truncate pl-8">
                  {s.subtitle}
                </p>
              </button>
            );
          })}
        </div>

        {/* Form Card */}
        <div className="mt-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xl p-6 sm:p-8">
          {error && (
            <div className="mb-5 rounded-xl bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800 p-3 text-sm text-red-700 dark:text-red-300">
              {error}
            </div>
          )}

          <form onSubmit={(e) => e.preventDefault()} autoComplete="off">
            <AnimatePresence mode="wait">
              {step === 1 && (
                <motion.div
                  key="step-1"
                  initial={{ opacity: 0, x: 12 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: -12 }}
                  transition={{ duration: 0.18 }}
                  className="space-y-4"
                >
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className={labelClassName}>Full Name</label>
                      <Input
                        value={fullName}
                        onChange={(e) => setFullName(e.target.value)}
                        placeholder="e.g. Aarav Sharma"
                        autoComplete="off"
                      />
                    </div>
                    <div>
                      <label className={labelClassName}>Date of Birth</label>
                      <Input
                        type="date"
                        value={dateOfBirth}
                        onChange={(e) => setDateOfBirth(e.target.value)}
                        autoComplete="off"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className={labelClassName}>Gender</label>
                      <select
                        value={gender}
                        onChange={(e) => setGender(e.target.value)}
                        className={selectClassName}
                      >
                        <option value="">Select gender</option>
                        {GENDERS.map((g) => (
                          <option key={g} value={g}>
                            {g}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className={labelClassName}>State / Union Territory</label>
                      <select
                        value={state}
                        onChange={(e) => setState(e.target.value)}
                        className={selectClassName}
                      >
                        <option value="">Select state / UT</option>
                        {INDIAN_STATES_AND_UTS.map((s) => (
                          <option key={s.code} value={s.code}>
                            {s.name} ({s.code})
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className={labelClassName}>Area Type</label>
                      <select
                        value={areaType}
                        onChange={(e) => setAreaType(e.target.value)}
                        className={selectClassName}
                      >
                        <option value="">Select area type</option>
                        {AREA_TYPES.map((a) => (
                          <option key={a} value={a}>
                            {a}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className={labelClassName}>Marital Status</label>
                      <select
                        value={maritalStatus}
                        onChange={(e) => setMaritalStatus(e.target.value)}
                        className={selectClassName}
                      >
                        <option value="">Select marital status</option>
                        {MARITAL_STATUSES.map((m) => (
                          <option key={m} value={m}>
                            {m}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                </motion.div>
              )}

              {step === 2 && (
                <motion.div
                  key="step-2"
                  initial={{ opacity: 0, x: 12 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: -12 }}
                  transition={{ duration: 0.18 }}
                  className="space-y-4"
                >
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className={labelClassName}>Social Category</label>
                      <select
                        value={category}
                        onChange={(e) => setCategory(e.target.value)}
                        className={selectClassName}
                      >
                        <option value="">Select category</option>
                        {SOCIAL_CATEGORIES.map((c) => (
                          <option key={c} value={c}>
                            {c}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className={labelClassName}>Annual Family Income (INR)</label>
                      <Input
                        type="number"
                        min={0}
                        step={1000}
                        value={annualIncome}
                        onChange={(e) => setAnnualIncome(e.target.value)}
                        placeholder="e.g. 240000"
                        autoComplete="off"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2">
                    <label className="flex items-center gap-2.5 p-3 rounded-xl border border-slate-200 dark:border-slate-800 cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/50">
                      <input
                        type="checkbox"
                        checked={isBpl}
                        onChange={(e) => setIsBpl(e.target.checked)}
                        className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                      />
                      <span className="text-sm text-slate-700 dark:text-slate-300">BPL Card Holder</span>
                    </label>

                    <label className="flex items-center gap-2.5 p-3 rounded-xl border border-slate-200 dark:border-slate-800 cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/50">
                      <input
                        type="checkbox"
                        checked={isMinority}
                        onChange={(e) => setIsMinority(e.target.checked)}
                        className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                      />
                      <span className="text-sm text-slate-700 dark:text-slate-300">Minority Community</span>
                    </label>

                    <label className="flex items-center gap-2.5 p-3 rounded-xl border border-slate-200 dark:border-slate-800 cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/50">
                      <input
                        type="checkbox"
                        checked={hasDisability}
                        onChange={(e) => setHasDisability(e.target.checked)}
                        className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                      />
                      <span className="text-sm text-slate-700 dark:text-slate-300">Person with Disability</span>
                    </label>
                  </div>

                  {hasDisability && (
                    <div className="max-w-xs">
                      <label className={labelClassName}>Disability Percentage (%)</label>
                      <Input
                        type="number"
                        min={1}
                        max={100}
                        value={disabilityPercentage}
                        onChange={(e) => setDisabilityPercentage(e.target.value)}
                        placeholder="e.g. 40"
                        autoComplete="off"
                      />
                    </div>
                  )}
                </motion.div>
              )}

              {step === 3 && (
                <motion.div
                  key="step-3"
                  initial={{ opacity: 0, x: 12 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: -12 }}
                  transition={{ duration: 0.18 }}
                  className="space-y-4"
                >
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className={labelClassName}>Primary Role / Occupation</label>
                      <select
                        value={primaryRole}
                        onChange={(e) => setPrimaryRole(e.target.value)}
                        className={selectClassName}
                      >
                        <option value="">Select primary role</option>
                        {PRIMARY_ROLES.map((r) => (
                          <option key={r} value={r}>
                            {r}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className={labelClassName}>Highest / Current Education</label>
                      <select
                        value={educationLevel}
                        onChange={(e) => setEducationLevel(e.target.value)}
                        className={selectClassName}
                      >
                        <option value="">Select education level</option>
                        {EDUCATION_LEVELS.map((lvl) => (
                          <option key={lvl} value={lvl}>
                            {lvl}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className={labelClassName}>Institution Type</label>
                      <select
                        value={institutionType}
                        onChange={(e) => setInstitutionType(e.target.value)}
                        className={selectClassName}
                      >
                        <option value="">Select institution type</option>
                        {INSTITUTION_TYPES.map((t) => (
                          <option key={t} value={t}>
                            {t}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className={labelClassName}>Last Exam Percentage (%)</label>
                      <Input
                        type="number"
                        min={0}
                        max={100}
                        step={0.1}
                        value={lastExamPercentage}
                        onChange={(e) => setLastExamPercentage(e.target.value)}
                        placeholder="e.g. 78.5"
                        autoComplete="off"
                      />
                    </div>
                  </div>

                  <label className="flex items-center gap-2.5 p-3 rounded-xl border border-slate-200 dark:border-slate-800 cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/50">
                    <input
                      type="checkbox"
                      checked={ownsAgriculturalLand}
                      onChange={(e) => setOwnsAgriculturalLand(e.target.checked)}
                      className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                    />
                    <span className="text-sm text-slate-700 dark:text-slate-300">
                      Family owns agricultural land
                    </span>
                  </label>

                  <div>
                    <label className={labelClassName}>Interested Benefit Categories</label>
                    <div className="flex flex-wrap gap-2">
                      {INTEREST_CATEGORIES.map((cat) => {
                        const selected = interestedCategories.includes(cat);
                        return (
                          <button
                            key={cat}
                            type="button"
                            onClick={() => toggleInterest(cat)}
                            className={`px-3 py-1.5 rounded-full text-xs font-medium border transition-colors ${
                              selected
                                ? 'bg-blue-600 text-white border-blue-600'
                                : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-blue-400'
                            }`}
                          >
                            {cat}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>

            {/* Footer Navigation */}
            <div className="mt-8 pt-5 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <Button
                key={`step-${step}-back`}
                type="button"
                variant="outline"
                onClick={() => {
                  setError('');
                  setStep((s) => Math.max(1, s - 1));
                }}
                disabled={step === 1 || loading}
              >
                <ArrowLeft className="h-4 w-4 mr-1.5" />
                Back
              </Button>

              {step < 3 ? (
                <Button
                  key={`step-${step}-next`}
                  type="button"
                  onClick={handleNextStep}
                >
                  Next Step
                  <ArrowRight className="h-4 w-4 ml-1.5" />
                </Button>
              ) : (
                <Button
                  key="step-3-submit"
                  type="button"
                  onClick={handleComplete}
                  disabled={loading}
                >
                  {loading ? 'Saving Profile...' : 'Complete Setup & Find Benefits'}
                  <ShieldCheck className="h-4 w-4 ml-1.5" />
                </Button>
              )}
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
