import type {
  AreaType,
  BenefitInterestCategory,
  Gender,
  InstitutionType,
  MaritalStatus,
  PrimaryRole,
  SocialCategory,
  UserProfile,
} from '../types/user';

export const INDIAN_STATES_AND_UTS: { code: string; name: string }[] = [
  { code: 'AN', name: 'Andaman & Nicobar Islands' },
  { code: 'AP', name: 'Andhra Pradesh' },
  { code: 'AR', name: 'Arunachal Pradesh' },
  { code: 'AS', name: 'Assam' },
  { code: 'BR', name: 'Bihar' },
  { code: 'CH', name: 'Chandigarh' },
  { code: 'CG', name: 'Chhattisgarh' },
  { code: 'DN', name: 'Dadra & Nagar Haveli and Daman & Diu' },
  { code: 'DL', name: 'Delhi' },
  { code: 'GA', name: 'Goa' },
  { code: 'GJ', name: 'Gujarat' },
  { code: 'HR', name: 'Haryana' },
  { code: 'HP', name: 'Himachal Pradesh' },
  { code: 'JK', name: 'Jammu & Kashmir' },
  { code: 'JH', name: 'Jharkhand' },
  { code: 'KA', name: 'Karnataka' },
  { code: 'KL', name: 'Kerala' },
  { code: 'LA', name: 'Ladakh' },
  { code: 'LD', name: 'Lakshadweep' },
  { code: 'MP', name: 'Madhya Pradesh' },
  { code: 'MH', name: 'Maharashtra' },
  { code: 'MN', name: 'Manipur' },
  { code: 'ML', name: 'Meghalaya' },
  { code: 'MZ', name: 'Mizoram' },
  { code: 'NL', name: 'Nagaland' },
  { code: 'OR', name: 'Odisha' },
  { code: 'PY', name: 'Puducherry' },
  { code: 'PB', name: 'Punjab' },
  { code: 'RJ', name: 'Rajasthan' },
  { code: 'SK', name: 'Sikkim' },
  { code: 'TN', name: 'Tamil Nadu' },
  { code: 'TS', name: 'Telangana' },
  { code: 'TR', name: 'Tripura' },
  { code: 'UP', name: 'Uttar Pradesh' },
  { code: 'UK', name: 'Uttarakhand' },
  { code: 'WB', name: 'West Bengal' },
];

export const GENDERS: Gender[] = ['Male', 'Female', 'Other'];
export const AREA_TYPES: AreaType[] = ['Rural', 'Urban'];
export const MARITAL_STATUSES: MaritalStatus[] = ['Single', 'Married', 'Widowed', 'Divorced'];
export const SOCIAL_CATEGORIES: SocialCategory[] = ['General', 'OBC', 'SC', 'ST', 'EWS'];

export const PRIMARY_ROLES: PrimaryRole[] = [
  'School Student',
  'Undergraduate',
  'Postgraduate',
  'PhD / Research',
  'Farmer',
  'Salaried',
  'Self-Employed / MSME',
  'Unemployed',
];

export const EDUCATION_LEVELS: string[] = [
  'Below 9th',
  '9th',
  '10th',
  '11th',
  '12th',
  'Diploma / ITI',
  'Undergraduate',
  'Graduate',
  'Postgraduate',
  'PhD / Research',
];

export const INSTITUTION_TYPES: InstitutionType[] = ['Government', 'Private', 'N/A'];

export const INTEREST_CATEGORIES: BenefitInterestCategory[] = [
  'Scholarships',
  'Government Schemes',
  'Education & Business Loans',
  'Healthcare',
  'Agriculture',
  'Women & Youth',
];

const STATE_NAME_ALIASES: Record<string, string> = {
  orissa: 'OR',
  pondicherry: 'PY',
  uttaranchal: 'UK',
  'nct of delhi': 'DL',
  'new delhi': 'DL',
  'andaman and nicobar islands': 'AN',
  'andaman and nicobar': 'AN',
  'dadra and nagar haveli': 'DN',
  'daman and diu': 'DN',
  'dadra and nagar haveli and daman and diu': 'DN',
  'jammu and kashmir': 'JK',
};

/**
 * Normalizes a state code or full state/UT name to its canonical 2-letter code.
 */
export function normalizeStateCode(value?: string | null): string | undefined {
  if (!value) return undefined;
  const trimmed = value.trim();
  if (!trimmed) return undefined;
  const upper = trimmed.toUpperCase();
  const lower = trimmed.toLowerCase();

  if (lower === 'all' || lower === 'all india' || lower === 'pan india' || lower === 'india') {
    return 'ALL';
  }

  const byCode = INDIAN_STATES_AND_UTS.find((s) => s.code === upper);
  if (byCode) return byCode.code;

  const byName = INDIAN_STATES_AND_UTS.find(
    (s) => s.name.toLowerCase() === lower || s.name.toLowerCase().replace('&', 'and') === lower.replace('&', 'and')
  );
  if (byName) return byName.code;

  return STATE_NAME_ALIASES[lower] ?? upper;
}

/**
 * Returns the display name for a 2-letter state/UT code, or the original value if unknown.
 */
export function getStateName(value?: string | null): string | undefined {
  if (!value) return undefined;
  const code = normalizeStateCode(value);
  if (!code || code === 'ALL') return value.trim();
  const match = INDIAN_STATES_AND_UTS.find((s) => s.code === code);
  return match ? match.name : value.trim();
}

/**
 * Returns true only when onboarding was explicitly completed or skipped.
 * Never infers onboarding completion from partial Step 1/2 fields.
 */
export function isProfileOnboardingComplete(profile: UserProfile | null | undefined): boolean {
  if (!profile) return false;
  return profile.onboardingCompleted === true || profile.onboardingSkipped === true;
}

/**
 * Derives current education level from a student primaryRole when applicable.
 */
export function deriveEducationFromRole(primaryRole?: string): string | undefined {
  switch (primaryRole?.trim()) {
    case 'Undergraduate':
      return 'Undergraduate';
    case 'Postgraduate':
      return 'Postgraduate';
    case 'PhD / Research':
      return 'PhD / Research';
    default:
      return undefined;
  }
}

/**
 * Derives legacy `employmentStatus` from `primaryRole` so existing
 * benefit criteria (`Student`, `Farmer`, `Employed`, `Self-Employed`, `Unemployed`)
 * match seamlessly.
 */
export function deriveEmploymentStatus(
  primaryRole?: string,
  fallback?: string
): string | undefined {
  const normalized = primaryRole?.trim();
  if (!normalized) return fallback?.trim() || undefined;
  switch (normalized) {
    case 'School Student':
    case 'Undergraduate':
    case 'Postgraduate':
    case 'PhD / Research':
    case 'Student':
      return 'Student';
    case 'Farmer':
      return 'Farmer';
    case 'Salaried':
    case 'Employed':
      return 'Employed';
    case 'Self-Employed / MSME':
    case 'Self-Employed':
      return 'Self-Employed';
    case 'Unemployed':
      return 'Unemployed';
    default:
      return fallback?.trim() || undefined;
  }
}

export function parseAnnualIncome(income?: number | string): number | null {
  if (income === undefined || income === null || income === '') return null;
  if (typeof income === 'number') {
    return Number.isFinite(income) && income >= 0 ? income : null;
  }
  const trimmed = income.trim();
  if (trimmed === '0-250000') return 250000;
  if (trimmed === '250001-500000') return 500000;
  if (trimmed === '500001-800000') return 800000;
  if (trimmed === '800001+') return 800001;
  const parsed = Number(trimmed.replace(/[,₹\s]/g, ''));
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : null;
}

export function calculateAgeFromDob(dobString?: string, explicitAge?: number): number | null {
  if (typeof explicitAge === 'number' && Number.isFinite(explicitAge) && explicitAge > 0) {
    return explicitAge;
  }
  if (!dobString) return null;
  const dob = new Date(dobString);
  if (Number.isNaN(dob.getTime())) return null;
  const diffMs = Date.now() - dob.getTime();
  const ageDt = new Date(diffMs);
  return Math.abs(ageDt.getUTCFullYear() - 1970);
}

const COMPLETENESS_FIELDS: { key: keyof UserProfile; label: string }[] = [
  { key: 'fullName', label: 'Full Name' },
  { key: 'dateOfBirth', label: 'Date of Birth' },
  { key: 'gender', label: 'Gender' },
  { key: 'state', label: 'State / UT' },
  { key: 'areaType', label: 'Area Type (Rural / Urban)' },
  { key: 'category', label: 'Social Category' },
  { key: 'annualIncome', label: 'Annual Family Income' },
  { key: 'primaryRole', label: 'Primary Role / Occupation' },
  { key: 'educationLevel', label: 'Education Level' },
  { key: 'interestedCategories', label: 'Benefit Interests' },
];

export function calculateProfileCompleteness(profile: UserProfile | null): {
  percentage: number;
  completedCount: number;
  totalCount: number;
  missingFields: { key: keyof UserProfile; label: string }[];
} {
  if (!profile) {
    return {
      percentage: 0,
      completedCount: 0,
      totalCount: COMPLETENESS_FIELDS.length,
      missingFields: COMPLETENESS_FIELDS,
    };
  }

  const missingFields: { key: keyof UserProfile; label: string }[] = [];
  let completedCount = 0;

  for (const field of COMPLETENESS_FIELDS) {
    const val =
      field.key === 'fullName'
        ? profile.fullName || profile.displayName
        : field.key === 'areaType'
          ? profile.areaType || profile.ruralUrban
          : field.key === 'primaryRole'
            ? profile.primaryRole || profile.employmentStatus
            : profile[field.key];

    const isFilled = Array.isArray(val)
      ? val.length > 0
      : val !== undefined && val !== null && val !== '';

    if (isFilled) {
      completedCount += 1;
    } else {
      missingFields.push(field);
    }
  }

  return {
    percentage: Math.round((completedCount / COMPLETENESS_FIELDS.length) * 100),
    completedCount,
    totalCount: COMPLETENESS_FIELDS.length,
    missingFields,
  };
}
