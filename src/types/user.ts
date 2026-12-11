export type Gender = 'Male' | 'Female' | 'Other';
export type AreaType = 'Rural' | 'Urban';
export type MaritalStatus = 'Single' | 'Married' | 'Widowed' | 'Divorced';
export type SocialCategory = 'General' | 'OBC' | 'SC' | 'ST' | 'EWS';
export type PrimaryRole =
  | 'School Student'
  | 'Undergraduate'
  | 'Postgraduate'
  | 'PhD / Research'
  | 'Farmer'
  | 'Salaried'
  | 'Self-Employed / MSME'
  | 'Unemployed';
export type InstitutionType = 'Government' | 'Private' | 'N/A';
export type BenefitInterestCategory =
  | 'Scholarships'
  | 'Government Schemes'
  | 'Education & Business Loans'
  | 'Healthcare'
  | 'Agriculture'
  | 'Women & Youth';

export interface UserProfile {
  uid: string;
  email: string | null;
  displayName: string | null;
  phoneNumber?: string;
  authMethod?: 'phone-pin' | 'email' | 'google' | string;

  // IDENTITY & LOCATION
  fullName?: string;
  dateOfBirth?: string;
  age?: number;
  gender?: Gender | string;
  state?: string;
  district?: string;
  cityTownVillage?: string;
  pinCode?: string;
  contactNumber?: string;
  areaType?: AreaType | string;
  maritalStatus?: MaritalStatus | string;

  // CATEGORY & FINANCIAL
  category?: SocialCategory | string;
  annualIncome?: number | string; // Numeric INR preferred; string ranges supported for backwards compatibility
  isBpl?: boolean;
  isMinority?: boolean;
  hasDisability?: boolean;
  disabilityPercentage?: number;

  // EDUCATION & LIVELIHOOD
  primaryRole?: PrimaryRole | string;
  educationLevel?: string;
  course?: string;
  branchStream?: string;
  institution?: string;
  institutionType?: InstitutionType | string;
  academicYear?: string;
  yearOfStudy?: string;
  admissionYear?: string;
  expectedGraduationYear?: string;
  previousQualification?: string;
  academicPerformance?: string; // Percentage/CGPA
  lastExamPercentage?: number;
  ownsAgriculturalLand?: boolean;

  // LEGACY / BACKWARDS-COMPATIBLE FIELDS
  incomeSource?: string;
  numberOfFamilyMembers?: number;
  numberOfEarningMembers?: number;
  parentGuardianOccupation?: string;
  employmentStatus?: string;
  financialCategory?: string;
  ruralUrban?: string;
  residencyStatus?: string;
  domicileState?: string;
  disabilityStatus?: string;
  minorityStatus?: string;
  specialEligibilityCategories?: string[];
  studentStatus?: string;

  // PREFERENCES & ONBOARDING
  interestedCategories?: BenefitInterestCategory[];
  onboardingCompleted?: boolean;
  onboardingSkipped?: boolean;

  welcomeEmailSent?: boolean;
  createdAt: number;
  updatedAt: number;
}
