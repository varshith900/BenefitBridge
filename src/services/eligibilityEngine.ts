import type { Benefit, BenefitsCatalogResult, EligibilityResult, EligibilityStatus } from '../types/benefit';
import type { UserProfile } from '../types/user';
import { CURATED_BENEFITS } from '../data/benefits';
import { getBenefitsCatalog } from './benefitService';
import { getUserDocuments } from './documentService';
import {
  calculateAgeFromDob,
  deriveEmploymentStatus,
  parseAnnualIncome,
} from '../lib/profileUtils';

// ─── Core Eligibility Evaluator ──────────────────────────────────────────────

export function evaluateEligibility(
  user: UserProfile,
  benefit: Benefit,
  uploadedDocTypes: string[] = []
): EligibilityResult {
  const satisfied: string[] = [];
  const missing: string[] = [];
  const missingFieldsSet = new Set<string>();
  const unmet: string[] = [];
  const missingDocs: string[] = [];

  const { eligibilityCriteria: c } = benefit;
  const income = parseAnnualIncome(user.annualIncome);
  const age = calculateAgeFromDob(user.dateOfBirth, user.age);
  const effectiveEmployment = deriveEmploymentStatus(user.primaryRole, user.employmentStatus);
  const effectiveAreaType = user.areaType || user.ruralUrban;

  // ── State ─────────────────────────────────────────────────────────────────
  if (c.states && c.states.length > 0 && !c.states.includes('All')) {
    if (!user.state) {
      missing.push('State of residence not set in profile');
      missingFieldsSet.add('state');
    } else if (c.states.includes(user.state)) {
      satisfied.push(`Resident of eligible state (${user.state})`);
    } else {
      unmet.push(`Scheme available only in: ${c.states.join(', ')} (your state: ${user.state})`);
    }
  }

  // ── Area Type (Rural / Urban) ─────────────────────────────────────────────
  if (c.areaTypes && c.areaTypes.length > 0 && !c.areaTypes.includes('All')) {
    if (!effectiveAreaType) {
      missing.push('Area type (Rural/Urban) not set in profile');
      missingFieldsSet.add('areaType');
    } else if (c.areaTypes.includes(effectiveAreaType)) {
      satisfied.push(`Area type (${effectiveAreaType}) qualifies`);
    } else {
      unmet.push(`Scheme targets ${c.areaTypes.join('/')} residents (your area: ${effectiveAreaType})`);
    }
  }

  // ── Max Income ────────────────────────────────────────────────────────────
  if (c.maxAnnualIncome !== undefined) {
    if (income === null) {
      missing.push('Annual income not set in profile');
      missingFieldsSet.add('annualIncome');
    } else if (income <= c.maxAnnualIncome) {
      satisfied.push(
        `Income (₹${income.toLocaleString('en-IN')}) within limit of ₹${c.maxAnnualIncome.toLocaleString('en-IN')}`
      );
    } else {
      unmet.push(
        `Annual income (₹${income.toLocaleString('en-IN')}) exceeds limit of ₹${c.maxAnnualIncome.toLocaleString('en-IN')}`
      );
    }
  }

  // ── Min Income ────────────────────────────────────────────────────────────
  if (c.minAnnualIncome !== undefined) {
    if (income === null) {
      missing.push('Annual income not set in profile');
      missingFieldsSet.add('annualIncome');
    } else if (income >= c.minAnnualIncome) {
      satisfied.push(
        `Income meets minimum requirement of ₹${c.minAnnualIncome.toLocaleString('en-IN')}`
      );
    } else {
      unmet.push(
        `Annual income below minimum of ₹${c.minAnnualIncome.toLocaleString('en-IN')}`
      );
    }
  }

  // ── Gender ────────────────────────────────────────────────────────────────
  if (c.genders && c.genders.length > 0 && !c.genders.includes('All')) {
    if (!user.gender) {
      missing.push('Gender not set in profile');
      missingFieldsSet.add('gender');
    } else if (c.genders.includes(user.gender)) {
      satisfied.push(`Gender (${user.gender}) qualifies`);
    } else {
      unmet.push(`Scheme restricted to: ${c.genders.join(', ')} (your profile: ${user.gender})`);
    }
  }

  // ── Social Category (SC/ST/OBC/EWS/General) ───────────────────────────────
  if (c.casteCriteria && c.casteCriteria.length > 0 && !c.casteCriteria.includes('All')) {
    if (!user.category) {
      missing.push(`Social category not set (eligible: ${c.casteCriteria.join(', ')})`);
      missingFieldsSet.add('category');
    } else if (c.casteCriteria.includes(user.category)) {
      satisfied.push(`Social category (${user.category}) qualifies`);
    } else {
      unmet.push(
        `Scheme restricted to ${c.casteCriteria.join(', ')} (your category: ${user.category})`
      );
    }
  }

  // ── Education ─────────────────────────────────────────────────────────────
  if (c.educationLevels && c.educationLevels.length > 0 && !c.educationLevels.includes('All')) {
    if (!user.educationLevel) {
      missing.push('Education level not set in profile');
      missingFieldsSet.add('educationLevel');
    } else if (c.educationLevels.includes(user.educationLevel)) {
      satisfied.push(`Education level (${user.educationLevel}) qualifies`);
    } else {
      unmet.push(
        `Requires education level: ${c.educationLevels.join(', ')} (yours: ${user.educationLevel})`
      );
    }
  }

  // ── Employment / Primary Role ─────────────────────────────────────────────
  if (c.employmentStatuses && c.employmentStatuses.length > 0) {
    if (!effectiveEmployment) {
      missing.push('Primary role / employment status not set in profile');
      missingFieldsSet.add('primaryRole');
    } else if (c.employmentStatuses.includes(effectiveEmployment)) {
      satisfied.push(`Role/occupation (${user.primaryRole || effectiveEmployment}) qualifies`);
    } else {
      unmet.push(
        `Scheme targets: ${c.employmentStatuses.join(', ')} (your status: ${user.primaryRole || effectiveEmployment})`
      );
    }
  }

  if (c.eligibleRoles && c.eligibleRoles.length > 0) {
    if (!user.primaryRole) {
      missing.push('Primary role not set in profile');
      missingFieldsSet.add('primaryRole');
    } else if (c.eligibleRoles.includes(user.primaryRole)) {
      satisfied.push(`Primary role (${user.primaryRole}) qualifies`);
    } else {
      unmet.push(
        `Scheme restricted to roles: ${c.eligibleRoles.join(', ')} (yours: ${user.primaryRole})`
      );
    }
  }

  // ── Age Min & Max ─────────────────────────────────────────────────────────
  if (c.ageMin !== undefined) {
    if (age === null) {
      missing.push('Date of birth not set in profile');
      missingFieldsSet.add('dateOfBirth');
    } else if (age >= c.ageMin) {
      satisfied.push(`Age (${age}) meets minimum requirement of ${c.ageMin}`);
    } else {
      unmet.push(`Minimum age required: ${c.ageMin} (your age: ${age})`);
    }
  }

  if (c.ageMax !== undefined) {
    if (age === null) {
      missing.push('Date of birth not set in profile');
      missingFieldsSet.add('dateOfBirth');
    } else if (age <= c.ageMax) {
      satisfied.push(`Age (${age}) within maximum of ${c.ageMax}`);
    } else {
      unmet.push(`Maximum age allowed: ${c.ageMax} (your age: ${age})`);
    }
  }

  // ── Minimum Exam Percentage ───────────────────────────────────────────────
  if (c.minPercentage !== undefined) {
    if (user.lastExamPercentage === undefined || user.lastExamPercentage === null) {
      missing.push(`Last exam percentage not set (minimum ${c.minPercentage}% required)`);
      missingFieldsSet.add('lastExamPercentage');
    } else if (user.lastExamPercentage >= c.minPercentage) {
      satisfied.push(`Exam score (${user.lastExamPercentage}%) meets minimum ${c.minPercentage}%`);
    } else {
      unmet.push(
        `Minimum exam percentage required: ${c.minPercentage}% (yours: ${user.lastExamPercentage}%)`
      );
    }
  }

  // ── Disability / BPL / Minority / Agricultural Land ───────────────────────
  if (c.requiresDisability) {
    const hasDis = user.hasDisability ?? (user.disabilityStatus ? user.disabilityStatus === 'Yes' : undefined);
    if (hasDis === undefined) {
      missing.push('Disability status not set in profile');
      missingFieldsSet.add('hasDisability');
    } else if (hasDis) {
      satisfied.push('Disability criterion satisfied');
    } else {
      unmet.push('Scheme is reserved for Persons with Disabilities');
    }
  }

  if (c.bplRequired) {
    if (user.isBpl === undefined) {
      missing.push('BPL status not set in profile');
      missingFieldsSet.add('isBpl');
    } else if (user.isBpl) {
      satisfied.push('BPL household criterion satisfied');
    } else {
      unmet.push('Scheme is restricted to BPL (Below Poverty Line) households');
    }
  }

  if (c.minorityRequired) {
    if (user.isMinority === undefined) {
      missing.push('Minority status not set in profile');
      missingFieldsSet.add('isMinority');
    } else if (user.isMinority) {
      satisfied.push('Minority community criterion satisfied');
    } else {
      unmet.push('Scheme is restricted to notified minority communities');
    }
  }

  if (c.requiresAgriculturalLand) {
    if (user.ownsAgriculturalLand === undefined) {
      missing.push('Agricultural land ownership not set in profile');
      missingFieldsSet.add('ownsAgriculturalLand');
    } else if (user.ownsAgriculturalLand) {
      satisfied.push('Agricultural land ownership satisfied');
    } else {
      unmet.push('Scheme requires agricultural land ownership');
    }
  }

  // ── Required Documents ────────────────────────────────────────────────────
  for (const requiredDoc of benefit.requiredDocuments) {
    if (!uploadedDocTypes.includes(requiredDoc)) {
      missingDocs.push(requiredDoc);
    }
  }

  // ── Status Determination ──────────────────────────────────────────────────
  let status: EligibilityStatus;
  if (unmet.length > 0) {
    status = 'Not Eligible';
  } else if (missing.length > 0) {
    status = 'Potentially Eligible';
  } else {
    status = 'Eligible';
  }

  // ── Confidence ────────────────────────────────────────────────────────────
  const totalCriteriaCount = Object.values(c).filter(
    (v) => v !== undefined && (!Array.isArray(v) || v.length > 0)
  ).length;
  const verifiedCount = satisfied.length + unmet.length;
  const confidence: EligibilityResult['confidenceLevel'] =
    totalCriteriaCount === 0
      ? 'HIGH'
      : verifiedCount / totalCriteriaCount >= 0.7
        ? 'HIGH'
        : verifiedCount / totalCriteriaCount >= 0.4
          ? 'MEDIUM'
          : 'LOW';

  const missingFields = Array.from(missingFieldsSet);

  return {
    benefitId: benefit.id,
    status,
    confidenceLevel: confidence,
    satisfiedCriteria: satisfied,
    missingCriteria: missing,
    unmetCriteria: unmet,
    missingDocuments: missingDocs,
    matchedReasons: satisfied,
    missingFields,
    ineligibleReasons: unmet,
  };
}

// ─── Batch Evaluator ─────────────────────────────────────────────────────────

export async function evaluateAllBenefitsWithCatalog(
  uid: string,
  profile: UserProfile,
  options?: { forceRefresh?: boolean }
): Promise<{
  evaluations: { benefit: Benefit; result: EligibilityResult }[];
  catalog: BenefitsCatalogResult;
}> {
  const [docs, catalog] = await Promise.all([
    getUserDocuments(uid),
    getBenefitsCatalog({ forceRefresh: options?.forceRefresh }),
  ]);
  const uploadedDocTypes = docs.map((d) => d.type);

  const evaluations = catalog.benefits.map((benefit) => ({
    benefit,
    result: evaluateEligibility(profile, benefit, uploadedDocTypes),
  }));

  return { evaluations, catalog };
}

export async function evaluateAllBenefits(
  uid: string,
  profile: UserProfile,
  options?: { forceRefresh?: boolean }
): Promise<{ benefit: Benefit; result: EligibilityResult }[]> {
  const { evaluations } = await evaluateAllBenefitsWithCatalog(uid, profile, options);
  return evaluations;
}

// ─── Re-export dataset ───────────────────────────────────────────────────────
export { CURATED_BENEFITS };
