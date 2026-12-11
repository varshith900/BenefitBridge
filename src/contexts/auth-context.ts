import { createContext } from 'react';
import type { User } from 'firebase/auth';
import type { UserProfile } from '../types/user';

export interface AuthContextType {
  user: User | null;
  userProfile: UserProfile | null;
  loading: boolean;
  isOnboarded: boolean | null; // null means we are still checking
  signInWithGoogle: () => Promise<void>;
  signUpWithPhonePin: (phone: string, pin: string, fullName?: string) => Promise<void>;
  signInWithPhonePin: (phone: string, pin: string) => Promise<void>;
  signOut: () => Promise<void>;
  refreshOnboardingStatus: () => Promise<void>;
}

export const AuthContext = createContext<AuthContextType | undefined>(undefined);
