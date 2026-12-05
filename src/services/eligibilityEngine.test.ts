// @ts-nocheck
import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluateEligibility } from './eligibilityEngine.ts';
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
