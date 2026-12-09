import type { Benefit, BenefitsCatalogResult, EligibilityResult } from '../types/benefit';
import type { UserProfile } from '../types/user';
import { getStateName, parseAnnualIncome } from '../lib/profileUtils';
import { getBenefitsCatalog } from './benefitService';
import { evaluateAllBenefitsWithCatalog } from './eligibilityEngine';
import { getUserProfile } from './userService';

// ─── Ranked Opportunity Model ────────────────────────────────────────────────

export interface RankedOpportunity {
  benefit: Benefit;
  result: EligibilityResult;
  priorityScore: number;  // 0–2000 composite score
  priorityLabel: 'Urgent' | 'High' | 'Medium' | 'Low';
  prioritySummary: string; // Short human-readable reason
  matchReason: string;     // Personalized profile + preference match explanation
  matchesPreference: boolean;
  matchedPreferences: string[];
  applicationReadiness: 'Ready' | 'Needs Documents' | 'Needs Profile Info' | 'Not Eligible';
  rank: number;
}

// ─── Scoring Weights ─────────────────────────────────────────────────────────

const WEIGHTS = {
  ELIGIBLE: 800,
  POTENTIALLY_ELIGIBLE: 400,
  NOT_ELIGIBLE: 0,
  CONFIDENCE_HIGH: 100,
  CONFIDENCE_MEDIUM: 50,
  CONFIDENCE_LOW: 0,
  DEADLINE_WITHIN_30_DAYS: 400,
  DEADLINE_WITHIN_90_DAYS: 200,
  DEADLINE_WITHIN_365_DAYS: 100,
  DEADLINE_ONGOING: 50,
  DEADLINE_PASSED: -600,
  DEADLINE_PASSED_RENEWABLE: -250,
  DOCS_COMPLETE: 150,
  DOCS_PARTIAL: 50,
  DOCS_MISSING_ALL: 0,
  INTEREST_MATCH: 500,
  SCHOLARSHIP_SPECIFIC_BONUS: 50,
};

// ─── Interest Matching & Personalized Reasons ────────────────────────────────

export function matchesUserInterest(benefit: Benefit, interest: string): boolean {
  const normalized = interest.trim();
  const titleAndDesc = `${benefit.title} ${benefit.description}`.toLowerCase();

  switch (normalized) {
    case 'Scholarships':
    case 'Scholarships & Education':
      return benefit.category === 'Education' || titleAndDesc.includes('scholarship');
    case 'Healthcare':
    case 'Healthcare & Insurance':
      return benefit.category === 'Healthcare';
    case 'Agriculture':
    case 'Agriculture & Farmers':
      return (
        benefit.category === 'Agriculture' ||
        Boolean(benefit.eligibilityCriteria.employmentStatuses?.includes('Farmer')) ||
        benefit.eligibilityCriteria.requiresAgriculturalLand === true ||
        benefit.issuer.toLowerCase().includes('agriculture')
      );
    case 'Education & Business Loans':
      return (
        benefit.category === 'Employment' ||
        benefit.id.includes('loan') ||
        benefit.id.includes('mudra') ||
        benefit.id.includes('udyam') ||
        benefit.id.includes('svanidhi') ||
        benefit.id.includes('kisan-credit-card') ||
        /\b(loan|credit|msme|mudra|udyam|vending|business|self-employed)\b/i.test(titleAndDesc)
      );
    case 'Government Schemes':
      return (
        benefit.category === 'Financial Assistance' ||
        benefit.category === 'Housing' ||
        benefit.category === 'Social Welfare' ||
        benefit.category === 'Employment'
      );
    case 'Women & Youth':
      return (
        benefit.category === 'Social Welfare' ||
        Boolean(benefit.eligibilityCriteria.genders?.some((g) => g.toLowerCase() === 'female')) ||
        (benefit.eligibilityCriteria.ageMax !== undefined && benefit.eligibilityCriteria.ageMax <= 35) ||
        Boolean(benefit.eligibilityCriteria.employmentStatuses?.includes('Student')) ||
        /\b(women|girl|female|youth|student)\b/i.test(titleAndDesc)
      );
    case 'Employment & Skill Loans':
      return benefit.category === 'Employment';
    case 'Housing & Urban/Rural Welfare':
      return benefit.category === 'Housing';
    case 'Financial Assistance & Pensions':
      return benefit.category === 'Financial Assistance';
    case 'Social Welfare & Women/Child':
      return benefit.category === 'Social Welfare';
    default:
      return benefit.category.toLowerCase() === normalized.toLowerCase();
  }
}

function formatTraitList(traits: string[], matchedPreferences: string[]): string {
  const prefText =
    matchedPreferences.length > 0
      ? `${matchedPreferences.join(', ')} ${matchedPreferences.length === 1 ? 'preference' : 'preferences'}`
      : '';

  if (traits.length === 0 && !prefText) {
    return '';
  }
  if (traits.length === 0 && prefText) {
    return `Matches your ${prefText}`;
  }
  if (traits.length > 0 && prefText) {
    return `Matches your ${traits.join(', ')} & ${prefText}`;
  }
  if (traits.length === 1) {
    return `Matches your ${traits[0]}`;
  }
  const last = traits[traits.length - 1];
  const rest = traits.slice(0, -1);
  return `Matches your ${rest.join(', ')} & ${last}`;
}

function buildMatchReason(
  benefit: Benefit,
  result: EligibilityResult,
  profile: Partial<UserProfile> | null | undefined,
  matchedPreferences: string[]
): string {
  if (result.status === 'Not Eligible') {
    return result.unmetCriteria[0] || 'Does not meet current profile eligibility criteria';
  }

  const traits: string[] = [];
  const { eligibilityCriteria: c } = benefit;

  if (profile?.category?.trim() && (c.casteCriteria?.length || traits.length < 3)) {
    traits.push(`${profile.category.trim()} category`);
  }

  const stateName = getStateName(profile?.state || profile?.domicileState);
  if (stateName) {
    traits.push(`${stateName} residency`);
  }

  const roleOrEdu = (profile?.primaryRole || profile?.educationLevel || '').trim();
  if (roleOrEdu) {
    traits.push(`${roleOrEdu} status`);
  }

  if (c.bplRequired && profile?.isBpl) {
    traits.push('BPL status');
  }
  if (c.minorityRequired && profile?.isMinority) {
    traits.push('Minority status');
  }
  if (c.requiresDisability && profile?.hasDisability) {
    traits.push('Disability eligibility');
  }
  if (c.requiresAgriculturalLand && profile?.ownsAgriculturalLand) {
    traits.push('agricultural land ownership');
  }
  if (
    traits.length < 3 &&
    c.maxAnnualIncome !== undefined &&
    parseAnnualIncome(profile?.annualIncome) !== null
  ) {
    traits.push('income limit');
  }

  const formatted = formatTraitList(traits, matchedPreferences);
  if (formatted) {
    return formatted;
  }

  return result.status === 'Eligible'
    ? 'Eligible based on your current profile'
    : 'Likely eligible — add missing profile details to verify';
}

export function rankOpportunities(
  opportunities: { benefit: Benefit; result: EligibilityResult }[],
  profile?: Partial<UserProfile> | null
): RankedOpportunity[] {
  const userInterests = profile?.interestedCategories ?? [];

  const scored = opportunities.map((opp) => {
    const { benefit, result } = opp;
    let score = 0;
    const reasons: string[] = [];

    // 1. Eligibility Status
    if (result.status === 'Eligible') {
      score += WEIGHTS.ELIGIBLE;
      reasons.push('Confirmed eligible');
    } else if (result.status === 'Potentially Eligible') {
      score += WEIGHTS.POTENTIALLY_ELIGIBLE;
      reasons.push('Likely eligible — some details unverified');
    } else {
      score += WEIGHTS.NOT_ELIGIBLE;
      reasons.push('Not eligible based on current profile');
    }

    // 2. Confidence Level
    if (result.confidenceLevel === 'HIGH') score += WEIGHTS.CONFIDENCE_HIGH;
    else if (result.confidenceLevel === 'MEDIUM') score += WEIGHTS.CONFIDENCE_MEDIUM;

    // 3. Deadline Urgency (only if not Not Eligible)
    if (result.status !== 'Not Eligible') {
      const normalizedDeadline = benefit.deadline.trim();
      const isOngoing = normalizedDeadline.toLowerCase().startsWith('ongoing');
      const deadlineDate = isOngoing ? null : new Date(normalizedDeadline.split(' ')[0]);

      if (isOngoing || !deadlineDate || Number.isNaN(deadlineDate.getTime())) {
        score += WEIGHTS.DEADLINE_ONGOING;
        reasons.push(normalizedDeadline === 'Ongoing' ? 'Always open' : normalizedDeadline);
      } else {
        const today = new Date();
        const diffDays = Math.ceil((deadlineDate.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));

        if (diffDays < 0) {
          score += benefit.isRenewable
            ? WEIGHTS.DEADLINE_PASSED_RENEWABLE
            : WEIGHTS.DEADLINE_PASSED;
          reasons.push(
            benefit.isRenewable
              ? 'Previous cycle deadline passed — verify next cycle'
              : 'Deadline has passed — verify if scheme reopened'
          );
        } else if (diffDays <= 30) {
          score += WEIGHTS.DEADLINE_WITHIN_30_DAYS;
          reasons.push(`Deadline closing in ${diffDays} days — apply now`);
        } else if (diffDays <= 90) {
          score += WEIGHTS.DEADLINE_WITHIN_90_DAYS;
          reasons.push(`Deadline in ${diffDays} days`);
        } else {
          score += WEIGHTS.DEADLINE_WITHIN_365_DAYS;
          reasons.push(`Deadline in ${diffDays} days`);
        }
      }
    }

    // 4. Document Readiness
    const totalDocs = benefit.requiredDocuments.length;
    const missingDocs = result.missingDocuments.length;
    const docsHave = totalDocs - missingDocs;

    if (totalDocs === 0 || missingDocs === 0) {
      score += WEIGHTS.DOCS_COMPLETE;
    } else if (docsHave > 0) {
      score += WEIGHTS.DOCS_PARTIAL;
    }

    // 5. Category Interest Preference
    const matchedPreferences = userInterests.filter((interest) =>
      matchesUserInterest(benefit, interest)
    );
    const matchesPreference = matchedPreferences.length > 0;

    if (result.status !== 'Not Eligible' && matchesPreference) {
      score += WEIGHTS.INTEREST_MATCH;
      if (
        matchedPreferences.includes('Scholarships') &&
        benefit.title.toLowerCase().includes('scholarship')
      ) {
        score += WEIGHTS.SCHOLARSHIP_SPECIFIC_BONUS;
      }
      reasons.push(`Matches ${matchedPreferences.join(', ')} preference`);
    }

    const matchReason = buildMatchReason(benefit, result, profile, matchedPreferences);

    // ── Application Readiness Label ─────────────────────────────────────────
    let applicationReadiness: RankedOpportunity['applicationReadiness'];
    if (result.status === 'Not Eligible') {
      applicationReadiness = 'Not Eligible';
    } else if (result.missingDocuments.length > 0) {
      applicationReadiness = 'Needs Documents';
    } else if (result.missingCriteria.length > 0) {
      applicationReadiness = 'Needs Profile Info';
    } else {
      applicationReadiness = 'Ready';
    }

    // ── Priority Label ──────────────────────────────────────────────────────
    let priorityLabel: RankedOpportunity['priorityLabel'];
    if (score >= 1100) priorityLabel = 'Urgent';
    else if (score >= 700) priorityLabel = 'High';
    else if (score >= 300) priorityLabel = 'Medium';
    else priorityLabel = 'Low';

    return {
      benefit,
      result,
      priorityScore: Math.max(0, score),
      priorityLabel,
      prioritySummary: reasons.join(' · '),
      matchReason,
      matchesPreference,
      matchedPreferences,
      applicationReadiness,
      rank: 0,
    } satisfies Omit<RankedOpportunity, 'rank'> & { rank: number };
  });

  // Sort descending
  scored.sort((a, b) => b.priorityScore - a.priorityScore);
  scored.forEach((opp, i) => { opp.rank = i + 1; });

  return scored as RankedOpportunity[];
}

// ─── Convenience async helpers ────────────────────────────────────────────────

export interface RankedBenefitsResult {
  opportunities: RankedOpportunity[];
  catalog: BenefitsCatalogResult;
  profileMissing: boolean;
  profile: UserProfile | null;
}

export async function getRankedBenefitsWithStatus(
  uid: string,
  options?: { forceRefresh?: boolean },
): Promise<RankedBenefitsResult> {
  const profile = await getUserProfile(uid);
  if (!profile) {
    const catalog = await getBenefitsCatalog({ forceRefresh: options?.forceRefresh });
    return {
      opportunities: [],
      catalog,
      profileMissing: true,
      profile: null,
    };
  }
  const { evaluations, catalog } = await evaluateAllBenefitsWithCatalog(uid, profile, options);
  return {
    opportunities: rankOpportunities(evaluations, profile),
    catalog,
    profileMissing: false,
    profile,
  };
}

export async function getRankedBenefits(
  uid: string,
  options?: { forceRefresh?: boolean },
): Promise<RankedOpportunity[]> {
  const { opportunities } = await getRankedBenefitsWithStatus(uid, options);
  return opportunities;
}

export async function getTopPriorityAction(uid: string): Promise<RankedOpportunity | null> {
  const ranked = await getRankedBenefits(uid);
  const eligiblePreferred = ranked.find(
    (r) => r.result.status === 'Eligible' && r.matchesPreference
  );
  if (eligiblePreferred) return eligiblePreferred;

  const eligibleAny = ranked.find((r) => r.result.status === 'Eligible');
  if (eligibleAny) return eligibleAny;

  const potentialPreferred = ranked.find(
    (r) => r.result.status === 'Potentially Eligible' && r.matchesPreference
  );
  if (potentialPreferred) return potentialPreferred;

  return ranked.find((r) => r.result.status !== 'Not Eligible') ?? null;
}
