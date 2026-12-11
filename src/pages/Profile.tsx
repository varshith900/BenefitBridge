import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  EmailAuthProvider,
  GoogleAuthProvider,
  reauthenticateWithCredential,
  reauthenticateWithPopup,
  signOut,
} from 'firebase/auth';
import { auth } from '../lib/firebase';
import { isPhoneAuthEmail, toPhoneAuthPassword, validatePin } from '../lib/phonePinAuth';
import { useAuth } from '../hooks/useAuth';
import { useLanguage } from '../hooks/useLanguage';
import { Input } from '../components/ui/Input';
import { Button } from '../components/ui/Button';
import {
  deleteUserAccountPermanently,
  getUserProfile,
  updateUserProfile,
} from '../services/userService';
import { getUserDocuments } from '../services/documentService';
import type { BenefitInterestCategory, UserProfile } from '../types/user';
import type { DocumentMetadata } from '../types/document';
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
  calculateProfileCompleteness,
  deriveEmploymentStatus,
} from '../lib/profileUtils';
import {
  Loader2,
  User,
  Save,
  MapPin,
  GraduationCap,
  IndianRupee,
  FileText,
  CheckCircle2,
  AlertCircle,
  Sparkles,
  Trash2,
  AlertTriangle,
  X,
} from 'lucide-react';
import { Layout } from '../components/Layout';

export function Profile() {
  const { user, refreshOnboardingStatus } = useAuth();
  const { t } = useLanguage();
  const navigate = useNavigate();
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [documents, setDocuments] = useState<DocumentMetadata[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [deleteConfirmText, setDeleteConfirmText] = useState('');
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [needsReauth, setNeedsReauth] = useState(false);
  const [reauthPassword, setReauthPassword] = useState('');

  useEffect(() => {
    async function load() {
      if (!user) return;
      try {
        const [p, docs] = await Promise.all([
          getUserProfile(user.uid),
          getUserDocuments(user.uid),
        ]);
        if (p) {
          setProfile(p);
        } else {
          setProfile({
            uid: user.uid,
            email: user.email,
            displayName: user.displayName,
            fullName: user.displayName || '',
            createdAt: Date.now(),
            updatedAt: Date.now(),
          });
        }
        setDocuments(docs);
      } catch (err) {
        console.error('Error loading profile:', err);
      } finally {
        setLoading(false);
      }
    }
    load();
  }, [user]);

  const handleFieldChange = <K extends keyof UserProfile>(field: K, value: UserProfile[K]) => {
    setProfile((prev) => (prev ? { ...prev, [field]: value } : null));
  };

  const toggleInterest = (cat: BenefitInterestCategory) => {
    setProfile((prev) => {
      if (!prev) return null;
      const current = prev.interestedCategories || [];
      const next = current.includes(cat)
        ? current.filter((item) => item !== cat)
        : [...current, cat];
      return { ...prev, interestedCategories: next };
    });
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !profile) return;
    setSaving(true);
    setMessage(null);
    try {
      const updatedPayload: Partial<UserProfile> = {
        ...profile,
        displayName: profile.fullName || profile.displayName || null,
        ruralUrban: profile.areaType || undefined,
        employmentStatus: deriveEmploymentStatus(profile.primaryRole),
        onboardingCompleted: true,
        onboardingSkipped: false,
      };
      await updateUserProfile(user.uid, updatedPayload, { clearEmptyFields: true });
      await refreshOnboardingStatus();
      setMessage({ type: 'success', text: t('profile.saveSuccess') });
    } catch (err) {
      console.error('Error saving profile:', err);
      setMessage({ type: 'error', text: t('profile.saveError') });
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <Layout>
        <div className="flex items-center justify-center min-h-[60vh]">
          <Loader2 className="h-8 w-8 animate-spin text-blue-600" />
        </div>
      </Layout>
    );
  }

  const completeness = calculateProfileCompleteness(profile);

  const selectClassName =
    'flex h-10 w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500';
  const labelClassName =
    'block text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1.5';

  return (
    <Layout>
      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-8 font-sans">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-8">
          <div>
            <h1 className="font-serif text-3xl text-slate-900 dark:text-white tracking-tight">
              {t('profile.title')}
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
              {t('profile.subtitle')}
            </p>
          </div>
          <Button onClick={handleSave} disabled={saving}>
            {saving ? (
              <>
                <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                {t('common.saving')}
              </>
            ) : (
              <>
                <Save className="h-4 w-4 mr-2" />
                {t('common.saveChanges')}
              </>
            )}
          </Button>
        </div>

        {message && (
          <div
            className={`mb-6 rounded-xl p-4 flex items-center gap-3 border ${
              message.type === 'success'
                ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200'
                : 'bg-red-50 dark:bg-red-950/40 border-red-200 dark:border-red-800 text-red-800 dark:text-red-200'
            }`}
          >
            {message.type === 'success' ? (
              <CheckCircle2 className="h-5 w-5 shrink-0" />
            ) : (
              <AlertCircle className="h-5 w-5 shrink-0" />
            )}
            <span className="text-sm font-medium">{message.text}</span>
          </div>
        )}

        {/* Profile Completeness Card */}
        <div className="mb-8 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 shadow-sm">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <div className="flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-blue-600" />
                <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                  {t('profile.completeness')}
                </h2>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                {completeness.completedCount} {t('profile.completenessOf')} {completeness.totalCount} {t('profile.completenessCount')}
              </p>
            </div>
            <div className="font-mono text-2xl font-bold text-blue-600 dark:text-blue-400">
              {completeness.percentage}%
            </div>
          </div>

          <div className="mt-4 h-2.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
            <div
              className="h-full rounded-full bg-blue-600 transition-all duration-300"
              style={{ width: `${completeness.percentage}%` }}
            />
          </div>

          {completeness.missingFields.length > 0 && (
            <div className="mt-4">
              <p className="text-xs font-medium text-slate-600 dark:text-slate-400 mb-2">
                {t('profile.missingHint')}
              </p>
              <div className="flex flex-wrap gap-2">
                {completeness.missingFields.map((f) => (
                  <span
                    key={f.key}
                    className="inline-flex items-center px-2.5 py-1 rounded-full text-xs bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800"
                  >
                    {f.label}
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>

        <form onSubmit={handleSave} className="space-y-6">
          {/* Section 1: Identity & Location */}
          <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 shadow-sm">
            <div className="flex items-center gap-2.5 mb-5">
              <User className="h-5 w-5 text-blue-600" />
              <h2 className="font-serif text-xl text-slate-900 dark:text-white">
                {t('profile.section1')}
              </h2>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              <div>
                <label className={labelClassName}>{t('profile.fullName')}</label>
                <Input
                  value={profile?.fullName || profile?.displayName || ''}
                  onChange={(e) => handleFieldChange('fullName', e.target.value)}
                  placeholder={t('profile.fullName')}
                />
              </div>
              <div>
                <label className={labelClassName}>{t('profile.dob')}</label>
                <Input
                  type="date"
                  value={profile?.dateOfBirth || ''}
                  onChange={(e) => handleFieldChange('dateOfBirth', e.target.value)}
                />
              </div>
              <div>
                <label className={labelClassName}>{t('profile.gender')}</label>
                <select
                  value={profile?.gender || ''}
                  onChange={(e) => handleFieldChange('gender', e.target.value)}
                  className={selectClassName}
                >
                  <option value="">{t('profile.gender')}</option>
                  {GENDERS.map((g) => (
                    <option key={g} value={g}>
                      {g}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className={labelClassName}>{t('profile.state')}</label>
                <select
                  value={profile?.state || ''}
                  onChange={(e) => handleFieldChange('state', e.target.value)}
                  className={selectClassName}
                >
                  <option value="">{t('profile.state')}</option>
                  {INDIAN_STATES_AND_UTS.map((s) => (
                    <option key={s.code} value={s.code}>
                      {s.name} ({s.code})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className={labelClassName}>{t('profile.areaType')}</label>
                <select
                  value={profile?.areaType || profile?.ruralUrban || ''}
                  onChange={(e) => handleFieldChange('areaType', e.target.value)}
                  className={selectClassName}
                >
                  <option value="">{t('profile.areaType')}</option>
                  {AREA_TYPES.map((a) => (
                    <option key={a} value={a}>
                      {a}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className={labelClassName}>{t('profile.maritalStatus')}</label>
                <select
                  value={profile?.maritalStatus || ''}
                  onChange={(e) => handleFieldChange('maritalStatus', e.target.value)}
                  className={selectClassName}
                >
                  <option value="">{t('profile.maritalStatus')}</option>
                  {MARITAL_STATUSES.map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className={labelClassName}>{t('profile.district')}</label>
                <Input
                  value={profile?.district || ''}
                  onChange={(e) => handleFieldChange('district', e.target.value)}
                  placeholder="e.g. Pune"
                />
              </div>
              <div>
                <label className={labelClassName}>{t('profile.pinCode')}</label>
                <Input
                  value={profile?.pinCode || ''}
                  onChange={(e) => handleFieldChange('pinCode', e.target.value)}
                  placeholder="e.g. 411001"
                />
              </div>
              <div>
                <label className={labelClassName}>{t('profile.contactNumber')}</label>
                <Input
                  value={profile?.contactNumber || ''}
                  onChange={(e) => handleFieldChange('contactNumber', e.target.value)}
                  placeholder="+91 98765 43210"
                />
              </div>
            </div>
          </div>

          {/* Section 2: Category & Financial */}
          <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 shadow-sm">
            <div className="flex items-center gap-2.5 mb-5">
              <IndianRupee className="h-5 w-5 text-emerald-600" />
              <h2 className="font-serif text-xl text-slate-900 dark:text-white">
                {t('profile.section2')}
              </h2>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              <div>
                <label className={labelClassName}>{t('profile.socialCategory')}</label>
                <select
                  value={profile?.category || ''}
                  onChange={(e) => handleFieldChange('category', e.target.value)}
                  className={selectClassName}
                >
                  <option value="">{t('profile.socialCategory')}</option>
                  {SOCIAL_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className={labelClassName}>{t('profile.annualIncome')}</label>
                <Input
                  type="number"
                  min={0}
                  step={1000}
                  value={profile?.annualIncome !== undefined ? String(profile.annualIncome) : ''}
                  onChange={(e) =>
                    handleFieldChange(
                      'annualIncome',
                      e.target.value === '' ? undefined : Number(e.target.value)
                    )
                  }
                  placeholder="e.g. 240000"
                />
              </div>
              {profile?.hasDisability && (
                <div>
                  <label className={labelClassName}>{t('profile.disabilityPct')}</label>
                  <Input
                    type="number"
                    min={1}
                    max={100}
                    value={
                      profile?.disabilityPercentage !== undefined
                        ? String(profile.disabilityPercentage)
                        : ''
                    }
                    onChange={(e) =>
                      handleFieldChange(
                        'disabilityPercentage',
                        e.target.value === '' ? undefined : Number(e.target.value)
                      )
                    }
                    placeholder="e.g. 40"
                  />
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mt-4">
              <label className="flex items-center gap-2.5 p-3 rounded-xl border border-slate-200 dark:border-slate-800 cursor-pointer">
                <input
                  type="checkbox"
                  checked={Boolean(profile?.isBpl)}
                  onChange={(e) => handleFieldChange('isBpl', e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                />
                <span className="text-sm text-slate-700 dark:text-slate-300">{t('profile.isBpl')}</span>
              </label>

              <label className="flex items-center gap-2.5 p-3 rounded-xl border border-slate-200 dark:border-slate-800 cursor-pointer">
                <input
                  type="checkbox"
                  checked={Boolean(profile?.isMinority)}
                  onChange={(e) => handleFieldChange('isMinority', e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                />
                <span className="text-sm text-slate-700 dark:text-slate-300">{t('profile.isMinority')}</span>
              </label>

              <label className="flex items-center gap-2.5 p-3 rounded-xl border border-slate-200 dark:border-slate-800 cursor-pointer">
                <input
                  type="checkbox"
                  checked={Boolean(profile?.hasDisability)}
                  onChange={(e) => handleFieldChange('hasDisability', e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                />
                <span className="text-sm text-slate-700 dark:text-slate-300">{t('profile.hasDisability')}</span>
              </label>
            </div>
          </div>

          {/* Section 3: Education & Livelihood */}
          <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 shadow-sm">
            <div className="flex items-center gap-2.5 mb-5">
              <GraduationCap className="h-5 w-5 text-indigo-600" />
              <h2 className="font-serif text-xl text-slate-900 dark:text-white">
                {t('profile.section3')}
              </h2>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              <div>
                <label className={labelClassName}>{t('profile.primaryRole')}</label>
                <select
                  value={profile?.primaryRole || ''}
                  onChange={(e) => handleFieldChange('primaryRole', e.target.value)}
                  className={selectClassName}
                >
                  <option value="">{t('profile.primaryRole')}</option>
                  {PRIMARY_ROLES.map((r) => (
                    <option key={r} value={r}>
                      {r}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className={labelClassName}>{t('profile.educationLevel')}</label>
                <select
                  value={profile?.educationLevel || ''}
                  onChange={(e) => handleFieldChange('educationLevel', e.target.value)}
                  className={selectClassName}
                >
                  <option value="">{t('profile.educationLevel')}</option>
                  {EDUCATION_LEVELS.map((lvl) => (
                    <option key={lvl} value={lvl}>
                      {lvl}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className={labelClassName}>{t('profile.institutionType')}</label>
                <select
                  value={profile?.institutionType || ''}
                  onChange={(e) => handleFieldChange('institutionType', e.target.value)}
                  className={selectClassName}
                >
                  <option value="">{t('profile.institutionType')}</option>
                  {INSTITUTION_TYPES.map((inst) => (
                    <option key={inst} value={inst}>
                      {inst}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className={labelClassName}>{t('profile.lastExamPct')}</label>
                <Input
                  type="number"
                  min={0}
                  max={100}
                  step={0.1}
                  value={
                    profile?.lastExamPercentage !== undefined
                      ? String(profile.lastExamPercentage)
                      : ''
                  }
                  onChange={(e) =>
                    handleFieldChange(
                      'lastExamPercentage',
                      e.target.value === '' ? undefined : Number(e.target.value)
                    )
                  }
                  placeholder="e.g. 78.5"
                />
              </div>
              <div>
                <label className={labelClassName}>{t('profile.institutionName')}</label>
                <Input
                  value={profile?.institution || ''}
                  onChange={(e) => handleFieldChange('institution', e.target.value)}
                  placeholder="Optional"
                />
              </div>
              <div>
                <label className={labelClassName}>{t('profile.courseStream')}</label>
                <Input
                  value={profile?.course || ''}
                  onChange={(e) => handleFieldChange('course', e.target.value)}
                  placeholder="e.g. B.Tech CSE"
                />
              </div>
            </div>

            <div className="mt-4">
              <label className="flex items-center gap-2.5 p-3 rounded-xl border border-slate-200 dark:border-slate-800 cursor-pointer max-w-sm">
                <input
                  type="checkbox"
                  checked={Boolean(profile?.ownsAgriculturalLand)}
                  onChange={(e) => handleFieldChange('ownsAgriculturalLand', e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                />
                <span className="text-sm text-slate-700 dark:text-slate-300">
                  {t('profile.ownsAgriLand')}
                </span>
              </label>
            </div>
          </div>

          {/* Section 4: Preferences & Documents */}
          <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 shadow-sm">
            <div className="flex items-center gap-2.5 mb-4">
              <MapPin className="h-5 w-5 text-violet-600" />
              <h2 className="font-serif text-xl text-slate-900 dark:text-white">
                {t('profile.section4')}
              </h2>
            </div>

            <div className="flex flex-wrap gap-2 mb-6">
              {INTEREST_CATEGORIES.map((cat) => {
                const selected = (profile?.interestedCategories || []).includes(cat);
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => toggleInterest(cat)}
                    className={`px-3.5 py-1.5 rounded-full text-xs font-medium border transition-colors ${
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

            <div className="pt-4 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <div className="flex items-center gap-2 text-sm text-slate-600 dark:text-slate-400">
                <FileText className="h-4 w-4" />
                <span>{documents.length} {t('profile.docsUploadedCount')}</span>
              </div>
              <Button type="submit" disabled={saving}>
                {saving ? t('common.saving') : t('profile.saveProfile')}
              </Button>
            </div>
          </div>
        </form>

        {/* Danger Zone */}
        <section
          aria-label={t('profile.dangerZone')}
          className="mt-8 rounded-2xl bg-white dark:bg-slate-900 border border-red-200 dark:border-red-900/50 p-6 shadow-sm"
        >
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div>
              <div className="flex items-center gap-2 text-red-600 dark:text-red-400 mb-1">
                <AlertTriangle className="h-5 w-5" />
                <h2 className="font-serif text-xl text-slate-900 dark:text-white">{t('profile.dangerZone')}</h2>
              </div>
              <p className="text-sm text-slate-600 dark:text-slate-400">
                {t('profile.dangerDesc')}
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setShowDeleteModal(true);
                setDeleteConfirmText('');
                setDeleteError(null);
                setNeedsReauth(false);
                setReauthPassword('');
              }}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-sm font-medium bg-red-600 hover:bg-red-700 text-white transition-colors cursor-pointer shrink-0"
            >
              <Trash2 className="h-4 w-4" />
              <span>{t('profile.deleteAccountBtn')}</span>
            </button>
          </div>
        </section>

        {showDeleteModal && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs"
            role="dialog"
            aria-modal="true"
            aria-labelledby="delete-account-title"
          >
            <div className="w-full max-w-md rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 shadow-xl">
              <div className="flex items-start justify-between gap-3 mb-4">
                <div className="flex items-center gap-2.5 text-red-600 dark:text-red-400">
                  <AlertTriangle className="h-5 w-5 shrink-0" />
                  <h3
                    id="delete-account-title"
                    className="font-serif text-xl text-slate-900 dark:text-white"
                  >
                    {t('profile.deleteAccountBtn')}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => !deleting && setShowDeleteModal(false)}
                  aria-label="Close modal"
                  className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed mb-4">
                {t('profile.deleteModalDesc')}
              </p>

              {deleteError && (
                <div className="mb-4 p-3 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 text-xs text-red-700 dark:text-red-300">
                  {deleteError}
                </div>
              )}

              {!needsReauth ? (
                <div className="space-y-4">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                      Type <span className="font-mono font-bold">DELETE</span> to confirm
                    </label>
                    <Input
                      type="text"
                      value={deleteConfirmText}
                      onChange={(e) => setDeleteConfirmText(e.target.value)}
                      placeholder="DELETE"
                      disabled={deleting}
                    />
                  </div>

                  <div className="flex items-center justify-end gap-2.5 pt-2">
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => setShowDeleteModal(false)}
                      disabled={deleting}
                    >
                      {t('common.cancel')}
                    </Button>
                    <button
                      type="button"
                      disabled={deleting || deleteConfirmText.trim() !== 'DELETE' || !user}
                      onClick={async () => {
                        if (!user) return;
                        setDeleting(true);
                        setDeleteError(null);
                        try {
                          await deleteUserAccountPermanently(user);
                          try {
                            await signOut(auth);
                          } catch {
                            // User is already deleted
                          }
                          navigate('/', { replace: true });
                        } catch (err: unknown) {
                          const code =
                            err && typeof err === 'object' && 'code' in err
                              ? String((err as { code?: unknown }).code)
                              : '';
                          if (code === 'auth/requires-recent-login') {
                            setNeedsReauth(true);
                            setDeleteError(
                              'For security, please re-authenticate to complete account deletion.',
                            );
                          } else {
                            setDeleteError(
                              err instanceof Error
                                ? err.message
                                : 'Failed to delete account. Please try again.',
                            );
                          }
                        } finally {
                          setDeleting(false);
                        }
                      }}
                      className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl text-sm font-medium bg-red-600 hover:bg-red-700 text-white disabled:opacity-50 disabled:cursor-not-allowed transition-colors cursor-pointer"
                    >
                      {deleting ? (
                        <>
                          <Loader2 className="h-4 w-4 animate-spin" />
                          <span>Deleting...</span>
                        </>
                      ) : (
                        <span>{t('profile.confirmDeleteBtn')}</span>
                      )}
                    </button>
                  </div>
                </div>
              ) : (
                <div className="space-y-4">
                  {user?.providerData.some((p) => p.providerId === 'password') ? (
                    <div>
                      <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                        Enter your password to re-authenticate
                      </label>
                      <Input
                        type="password"
                        value={reauthPassword}
                        onChange={(e) => {
                          const val = e.target.value;
                          setReauthPassword(
                            isPhoneAuthEmail(user?.email) ? val.replace(/\D/g, '').slice(0, 4) : val,
                          );
                        }}
                        inputMode={isPhoneAuthEmail(user?.email) ? 'numeric' : undefined}
                        maxLength={isPhoneAuthEmail(user?.email) ? 4 : undefined}
                        placeholder={
                          isPhoneAuthEmail(user?.email)
                            ? 'Enter your 4-digit PIN'
                            : 'Your account password'
                        }
                        disabled={deleting}
                      />
                    </div>
                  ) : (
                    <p className="text-xs text-slate-600 dark:text-slate-400">
                      Click below to verify your Google account and complete deletion.
                    </p>
                  )}

                  <div className="flex items-center justify-end gap-2.5 pt-2">
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => setShowDeleteModal(false)}
                      disabled={deleting}
                    >
                      Cancel
                    </Button>
                    <button
                      type="button"
                      disabled={
                        deleting ||
                        !user ||
                        (user.providerData.some((p) => p.providerId === 'password') &&
                          !reauthPassword)
                      }
                      onClick={async () => {
                        if (!user) return;
                        setDeleting(true);
                        setDeleteError(null);
                        try {
                          const hasPasswordProvider = user.providerData.some(
                            (p) => p.providerId === 'password',
                          );
                          if (hasPasswordProvider && user.email) {
                            const secret = isPhoneAuthEmail(user.email)
                              ? toPhoneAuthPassword(validatePin(reauthPassword))
                              : reauthPassword;
                            const cred = EmailAuthProvider.credential(user.email, secret);
                            await reauthenticateWithCredential(user, cred);
                          } else {
                            await reauthenticateWithPopup(user, new GoogleAuthProvider());
                          }
                          await deleteUserAccountPermanently(user);
                          try {
                            await signOut(auth);
                          } catch {
                            // User is already deleted
                          }
                          navigate('/', { replace: true });
                        } catch (err: unknown) {
                          setDeleteError(
                            err instanceof Error
                              ? err.message
                              : 'Re-authentication failed. Please try again.',
                          );
                        } finally {
                          setDeleting(false);
                        }
                      }}
                      className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl text-sm font-medium bg-red-600 hover:bg-red-700 text-white disabled:opacity-50 disabled:cursor-not-allowed transition-colors cursor-pointer"
                    >
                      {deleting ? (
                        <>
                          <Loader2 className="h-4 w-4 animate-spin" />
                          <span>Verifying &amp; Deleting...</span>
                        </>
                      ) : (
                        <span>Verify &amp; Delete Account</span>
                      )}
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </Layout>
  );
}
