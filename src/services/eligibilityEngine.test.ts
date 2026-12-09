// @ts-nocheck
import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluateEligibility } from './eligibilityEngine.ts';
import { rankOpportunities } from './prioritizationEngine.ts';
import { isProfileOnboardingComplete, normalizeStateCode } from '../lib/profileUtils.ts';
import { CURATED_BENEFITS } from '../data/benefits.ts';
import type { UserProfile } from '../types/user.ts';

function makeProfile(overrides: Partial<UserProfile>): UserProfile {
  return {
    uid: 'test-user',
    email: 'test@example.com',
    displayName: 'Test User',
    createdAt: Date.now(),
    updatedAt: Date.now(),
    ...overrides,
  };
}

test('low-income OBC undergraduate matches OBC scholarship and not SC-only or Farmer-only schemes', () => {
  const obcStudent = makeProfile({
    state: 'MH',
    gender: 'Female',
    category: 'OBC',
    annualIncome: 180000,
    primaryRole: 'Undergraduate',
    educationLevel: 'Undergraduate',
    dateOfBirth: '2005-05-15',
    areaType: 'Urban',
  });

  const pmKisan = CURATED_BENEFITS.find((b) => b.id === 'pm-kisan-samman-nidhi')!;
  const obcScholarship = CURATED_BENEFITS.find((b) =>
    b.eligibilityCriteria.casteCriteria?.includes('OBC')
  );
  const scOnlyScheme = CURATED_BENEFITS.find(
    (b) =>
      b.eligibilityCriteria.casteCriteria &&
      b.eligibilityCriteria.casteCriteria.includes('SC') &&
      !b.eligibilityCriteria.casteCriteria.includes('OBC')
  );

  const farmerResult = evaluateEligibility(obcStudent, pmKisan);
  assert.equal(farmerResult.status, 'Not Eligible');
  assert.ok(farmerResult.ineligibleReasons.length > 0);

  if (obcScholarship) {
    const obcResult = evaluateEligibility(obcStudent, obcScholarship);
    assert.equal(obcResult.status, 'Eligible');
    assert.ok(obcResult.matchedReasons.length > 0);
  }

  if (scOnlyScheme) {
    const scResult = evaluateEligibility(obcStudent, scOnlyScheme);
    assert.equal(scResult.status, 'Not Eligible');
    assert.ok(scResult.ineligibleReasons.some((r) => r.includes('SC')));
  }
});

test('high-income salaried user is marked Not Eligible for low-income schemes', () => {
  const highIncomeSalaried = makeProfile({
    state: 'KA',
    gender: 'Male',
    category: 'General',
    annualIncome: 1800000,
    primaryRole: 'Salaried',
    educationLevel: 'Postgraduate',
    dateOfBirth: '1990-01-10',
  });

  const lowIncomeScheme = CURATED_BENEFITS.find(
    (b) => b.eligibilityCriteria.maxAnnualIncome !== undefined && b.eligibilityCriteria.maxAnnualIncome <= 300000
  )!;

  const result = evaluateEligibility(highIncomeSalaried, lowIncomeScheme);
  assert.equal(result.status, 'Not Eligible');
  assert.ok(result.ineligibleReasons.some((r) => r.includes('exceeds limit')));
});

test('rural farmer matches PM-KISAN as Eligible', () => {
  const farmer = makeProfile({
    state: 'UP',
    gender: 'Male',
    category: 'General',
    annualIncome: 120000,
    primaryRole: 'Farmer',
    areaType: 'Rural',
    ownsAgriculturalLand: true,
    dateOfBirth: '1982-03-20',
  });

  const pmKisan = CURATED_BENEFITS.find((b) => b.id === 'pm-kisan-samman-nidhi')!;
  const result = evaluateEligibility(farmer, pmKisan);
  assert.equal(result.status, 'Eligible');
  assert.ok(result.matchedReasons.length > 0);
});

test('incomplete profile returns Potentially Eligible with exact missingFields', () => {
  const incompleteUser = makeProfile({
    state: 'MH',
  });

  const lowIncomeScheme = CURATED_BENEFITS.find(
    (b) => b.eligibilityCriteria.maxAnnualIncome !== undefined
  )!;

  const result = evaluateEligibility(incompleteUser, lowIncomeScheme);
  assert.equal(result.status, 'Potentially Eligible');
  assert.ok(result.missingFields.includes('annualIncome'));
});

test('state normalization matches full state names and codes, and onboarding guard ignores partial profiles', () => {
  assert.equal(normalizeStateCode('Telangana'), 'TS');
  assert.equal(normalizeStateCode('TS'), 'TS');
  assert.equal(isProfileOnboardingComplete(makeProfile({ state: 'TS', annualIncome: 180000 })), false);
  assert.equal(isProfileOnboardingComplete(makeProfile({ onboardingCompleted: true })), true);

  const mahadbt = CURATED_BENEFITS.find((b) => b.id === 'mahadbt-post-matric')!;
  const mhUserFullName = makeProfile({
    state: 'Maharashtra',
    annualIncome: 300000,
    primaryRole: 'Undergraduate',
    educationLevel: 'Undergraduate',
  });
  const tsUser = makeProfile({
    state: 'TS',
    annualIncome: 300000,
    primaryRole: 'Undergraduate',
    educationLevel: 'Undergraduate',
  });

  assert.equal(evaluateEligibility(mhUserFullName, mahadbt).status, 'Eligible');
  assert.equal(evaluateEligibility(tsUser, mahadbt).status, 'Not Eligible');
});

test('minority and rural rules strictly qualify or disqualify schemes', () => {
  const nspMinority = CURATED_BENEFITS.find((b) => b.id === 'nsp-post-matric-minority')!;
  const pmayGramin = CURATED_BENEFITS.find((b) => b.id === 'pm-awas-yojana-gramin')!;

  const nonMinorityStudent = makeProfile({
    state: 'TS',
    annualIncome: 150000,
    primaryRole: 'Undergraduate',
    educationLevel: 'Undergraduate',
    isMinority: false,
    areaType: 'Urban',
  });
  const minorityStudent = { ...nonMinorityStudent, isMinority: true };

  assert.equal(evaluateEligibility(nonMinorityStudent, nspMinority).status, 'Not Eligible');
  assert.equal(evaluateEligibility(minorityStudent, nspMinority).status, 'Eligible');

  const urbanSelfEmployed = makeProfile({
    state: 'TS',
    annualIncome: 150000,
    primaryRole: 'Self-Employed / MSME',
    areaType: 'Urban',
  });
  assert.equal(evaluateEligibility(urbanSelfEmployed, pmayGramin).status, 'Not Eligible');
});

test('rankOpportunities boosts selected preferences and generates personalized matchReason without NaN', () => {
  const obcTelanganaStudent = makeProfile({
    state: 'TS',
    category: 'OBC',
    annualIncome: 180000,
    primaryRole: 'Undergraduate',
    educationLevel: 'Undergraduate',
    areaType: 'Urban',
    isMinority: false,
    interestedCategories: ['Scholarships'],
  });

  const evaluations = CURATED_BENEFITS.map((benefit) => ({
    benefit,
    result: evaluateEligibility(obcTelanganaStudent, benefit),
  }));
  const ranked = rankOpportunities(evaluations, obcTelanganaStudent);
  const topEligible = ranked.find((r) => r.result.status === 'Eligible')!;

  assert.equal(topEligible.benefit.category, 'Education');
  assert.equal(topEligible.matchesPreference, true);
  assert.ok(topEligible.matchReason.includes('OBC category'));
  assert.ok(topEligible.matchReason.includes('Telangana residency'));
  assert.ok(topEligible.matchReason.includes('Undergraduate status'));
  assert.ok(topEligible.matchReason.includes('Scholarships preference'));
  for (const item of ranked) {
    assert.ok(!item.prioritySummary.includes('NaN'));
  }
});
