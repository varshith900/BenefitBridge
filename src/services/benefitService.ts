import { collection, doc, getDoc, getDocs } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { CURATED_BENEFITS } from '../data/benefits';
import type {
  Benefit,
  BenefitCriteria,
  BenefitProvenance,
  BenefitsCatalogResult,
} from '../types/benefit';

export const BENEFITS_COLLECTION = 'benefits';

const CACHE_TTL_MS = 5 * 60 * 1000;

interface CachedCatalog {
  benefits: Benefit[];
  fetchedAt: number;
}

let cachedCatalog: CachedCatalog | null = null;
let inFlightFetch: Promise<BenefitsCatalogResult> | null = null;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function toStringArray(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.filter((item): item is string => typeof item === 'string' && item.trim().length > 0);
}

function normalizeCriteria(raw: unknown): BenefitCriteria {
  if (!isRecord(raw)) return {};
  const criteria: BenefitCriteria = {};

  const states = toStringArray(raw.states);
  if (states.length > 0) criteria.states = states;

  const areaTypes = toStringArray(raw.areaTypes);
  if (areaTypes.length > 0) criteria.areaTypes = areaTypes;

  if (typeof raw.maxAnnualIncome === 'number') criteria.maxAnnualIncome = raw.maxAnnualIncome;
  if (typeof raw.minAnnualIncome === 'number') criteria.minAnnualIncome = raw.minAnnualIncome;

  const educationLevels = toStringArray(raw.educationLevels);
  if (educationLevels.length > 0) criteria.educationLevels = educationLevels;

  const employmentStatuses = toStringArray(raw.employmentStatuses);
  if (employmentStatuses.length > 0) criteria.employmentStatuses = employmentStatuses;

  const eligibleRoles = toStringArray(raw.eligibleRoles);
  if (eligibleRoles.length > 0) criteria.eligibleRoles = eligibleRoles;

  if (typeof raw.ageMin === 'number') criteria.ageMin = raw.ageMin;
  if (typeof raw.ageMax === 'number') criteria.ageMax = raw.ageMax;

  const genders = toStringArray(raw.genders);
  if (genders.length > 0) criteria.genders = genders;

  const casteCriteria = toStringArray(raw.casteCriteria);
  if (casteCriteria.length > 0) criteria.casteCriteria = casteCriteria;

  const maritalStatuses = toStringArray(raw.maritalStatuses);
  if (maritalStatuses.length > 0) criteria.maritalStatuses = maritalStatuses;

  const institutionTypes = toStringArray(raw.institutionTypes);
  if (institutionTypes.length > 0) criteria.institutionTypes = institutionTypes;

  if (typeof raw.minPercentage === 'number') criteria.minPercentage = raw.minPercentage;

  if (typeof raw.requiresDisability === 'boolean') {
    criteria.requiresDisability = raw.requiresDisability;
  }
  if (typeof raw.bplRequired === 'boolean') {
    criteria.bplRequired = raw.bplRequired;
  }
  if (typeof raw.minorityRequired === 'boolean') {
    criteria.minorityRequired = raw.minorityRequired;
  }
  if (typeof raw.requiresAgriculturalLand === 'boolean') {
    criteria.requiresAgriculturalLand = raw.requiresAgriculturalLand;
  }

  return criteria;
}

function normalizeProvenance(raw: unknown): BenefitProvenance {
  const data = isRecord(raw) ? raw : {};
  const dataType =
    data.dataType === 'Official Government Portal' ||
    data.dataType === 'Verified Scheme Database' ||
    data.dataType === 'Curated Research'
      ? data.dataType
      : 'Verified Scheme Database';

  return {
    sourceName: typeof data.sourceName === 'string' ? data.sourceName : 'Official Portal',
    sourceUrl: typeof data.sourceUrl === 'string' ? data.sourceUrl : '',
    applicationUrl: typeof data.applicationUrl === 'string' ? data.applicationUrl : '',
    lastVerified: typeof data.lastVerified === 'string' ? data.lastVerified : '',
    dataType,
  };
}

const VALID_CATEGORIES = new Set<Benefit['category']>([
  'Education',
  'Healthcare',
  'Financial Assistance',
  'Employment',
  'Agriculture',
  'Housing',
  'Social Welfare',
]);

const CATEGORY_ALIASES: Record<string, Benefit['category']> = {
  scholarships: 'Education',
  'scholarships & education': 'Education',
  education: 'Education',
  'healthcare & insurance': 'Healthcare',
  healthcare: 'Healthcare',
  'financial assistance & pensions': 'Financial Assistance',
  'financial assistance': 'Financial Assistance',
  'employment & skill loans': 'Employment',
  employment: 'Employment',
  'agriculture & farmers': 'Agriculture',
  agriculture: 'Agriculture',
  'housing & urban/rural welfare': 'Housing',
  housing: 'Housing',
  'social welfare & women/child': 'Social Welfare',
  'social welfare': 'Social Welfare',
};

function normalizeCategory(value: unknown): Benefit['category'] {
  if (typeof value === 'string') {
    if (VALID_CATEGORIES.has(value as Benefit['category'])) {
      return value as Benefit['category'];
    }
    const alias = CATEGORY_ALIASES[value.trim().toLowerCase()];
    if (alias) return alias;
  }
  return 'Social Welfare';
}

function normalizeBenefitDoc(docId: string, raw: Record<string, unknown>): Benefit {
  return {
    id: typeof raw.id === 'string' && raw.id.trim().length > 0 ? raw.id : docId,
    title: typeof raw.title === 'string' ? raw.title : docId,
    issuer: typeof raw.issuer === 'string' ? raw.issuer : 'Government of India',
    category: normalizeCategory(raw.category),
    description: typeof raw.description === 'string' ? raw.description : '',
    eligibilityCriteria: normalizeCriteria(raw.eligibilityCriteria),
    deadline: typeof raw.deadline === 'string' && raw.deadline.trim().length > 0 ? raw.deadline : 'Ongoing',
    benefitAmount: typeof raw.benefitAmount === 'string' ? raw.benefitAmount : 'Varies by scheme',
    requiredDocuments: toStringArray(raw.requiredDocuments),
    provenance: normalizeProvenance(raw.provenance),
    isRenewable: Boolean(raw.isRenewable),
    ...(isRecord(raw.renewalInfo)
      ? { renewalInfo: raw.renewalInfo as unknown as Benefit['renewalInfo'] }
      : {}),
    isActive: typeof raw.isActive === 'boolean' ? raw.isActive : true,
    ...(typeof raw.schemaVersion === 'number' ? { schemaVersion: raw.schemaVersion } : {}),
    ...(typeof raw.createdAt === 'number' ? { createdAt: raw.createdAt } : {}),
    ...(typeof raw.updatedAt === 'number' ? { updatedAt: raw.updatedAt } : {}),
  };
}

function getReadableFirestoreError(error: unknown): string {
  if (error instanceof Error && error.message.trim().length > 0) {
    return error.message;
  }
  return 'Unable to fetch benefit schemes from Firestore.';
}

/**
 * Clears the in-memory benefit schemes cache.
 */
export function invalidateBenefitsCache(): void {
  cachedCatalog = null;
}

async function fetchBenefitsFromFirestore(): Promise<BenefitsCatalogResult> {
  try {
    const snapshot = await getDocs(collection(db, BENEFITS_COLLECTION));
    const allDocs = snapshot.docs.map(docSnap =>
      normalizeBenefitDoc(docSnap.id, docSnap.data() as Record<string, unknown>)
    );
    const activeBenefits = allDocs.filter(benefit => benefit.isActive !== false);

    if (activeBenefits.length === 0) {
      cachedCatalog = null;
      return {
        benefits: CURATED_BENEFITS,
        source: 'fallback',
        firestoreEmpty: true,
        error: null,
        lastUpdated: Date.now(),
      };
    }

    const fetchedAt = Date.now();
    cachedCatalog = {
      benefits: activeBenefits,
      fetchedAt,
    };

    return {
      benefits: activeBenefits,
      source: 'firestore',
      firestoreEmpty: false,
      error: null,
      lastUpdated: fetchedAt,
    };
  } catch (error) {
    const message = getReadableFirestoreError(error);
    console.warn('Failed to load benefit schemes from Firestore; using fallback catalog:', error);

    if (cachedCatalog) {
      return {
        benefits: cachedCatalog.benefits,
        source: 'cache',
        firestoreEmpty: false,
        error: `Firestore unavailable (${message}). Showing cached benefit schemes.`,
        lastUpdated: cachedCatalog.fetchedAt,
      };
    }

    return {
      benefits: CURATED_BENEFITS,
      source: 'fallback',
      firestoreEmpty: false,
      error: `Firestore unavailable (${message}). Showing offline baseline schemes.`,
      lastUpdated: Date.now(),
    };
  }
}

/**
 * Fetches active benefit schemes from Firestore with in-memory caching and safe fallback
 * to bundled CURATED_BENEFITS if Firestore is empty or temporarily unreachable.
 */
export async function getBenefitsCatalog(options?: {
  forceRefresh?: boolean;
}): Promise<BenefitsCatalogResult> {
  const forceRefresh = options?.forceRefresh ?? false;
  const now = Date.now();

  if (!forceRefresh && cachedCatalog && now - cachedCatalog.fetchedAt < CACHE_TTL_MS) {
    return {
      benefits: cachedCatalog.benefits,
      source: 'cache',
      firestoreEmpty: false,
      error: null,
      lastUpdated: cachedCatalog.fetchedAt,
    };
  }

  if (!forceRefresh && inFlightFetch) {
    return inFlightFetch;
  }

  const fetchPromise = fetchBenefitsFromFirestore();
  inFlightFetch = fetchPromise;
  try {
    return await fetchPromise;
  } finally {
    if (inFlightFetch === fetchPromise) {
      inFlightFetch = null;
    }
  }
}

/**
 * Convenience helper returning only the active list of Benefit schemes.
 */
export async function getActiveBenefits(options?: {
  forceRefresh?: boolean;
}): Promise<Benefit[]> {
  const catalog = await getBenefitsCatalog(options);
  return catalog.benefits;
}

/**
 * Looks up a single active benefit scheme by ID, checking cache, Firestore document,
 * and fallback catalog.
 */
export async function getBenefitById(benefitId: string): Promise<Benefit | null> {
  if (!benefitId) return null;

  if (cachedCatalog) {
    const fromCache = cachedCatalog.benefits.find(b => b.id === benefitId);
    if (fromCache) return fromCache;
  }

  try {
    const snap = await getDoc(doc(db, BENEFITS_COLLECTION, benefitId));
    if (snap.exists()) {
      const normalized = normalizeBenefitDoc(snap.id, snap.data() as Record<string, unknown>);
      return normalized.isActive === false ? null : normalized;
    }
  } catch (error) {
    console.warn(`Failed to fetch benefit "${benefitId}" from Firestore:`, error);
  }

  const fallbackList = await getActiveBenefits();
  return fallbackList.find(b => b.id === benefitId) ?? null;
}
