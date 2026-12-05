import React, { useEffect, useState } from 'react';
import type { User } from 'firebase/auth';
import { 
  onAuthStateChanged, 
  GoogleAuthProvider, 
  getAdditionalUserInfo,
  signInWithPopup, 
  signOut as firebaseSignOut 
} from 'firebase/auth';
import { auth } from '../lib/firebase';
import { getUserProfile, updateUserProfile } from '../services/userService';
import { triggerWelcomeEmail } from '../services/emailService';
import { scheduleRoutePrefetch } from '../lib/routePrefetch';
import type { UserProfile } from '../types/user';
import { AuthContext } from './auth-context';

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [isOnboarded, setIsOnboarded] = useState<boolean | null>(null);

  const checkOnboardingStatus = async (uid: string) => {
    try {
      const profile = await getUserProfile(uid);
      setUserProfile(profile);
      setIsOnboarded(!!profile);
    } catch (error) {
      console.error("Error checking onboarding status:", error);
      setUserProfile(null);
      setIsOnboarded(false);
    }
  };

  const refreshOnboardingStatus = async () => {
    if (user) {
      await checkOnboardingStatus(user.uid);
    }
  };

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (currentUser) => {
      setUser(currentUser);
      if (currentUser) {
        await checkOnboardingStatus(currentUser.uid);
      } else {
        setIsOnboarded(null);
      }
      setLoading(false);
    });

    return unsubscribe;
  }, []);

  useEffect(() => {
    if (loading || !user) {
      return;
    }

    const targetRoute = isOnboarded === false ? '/onboarding' : '/dashboard';
    return scheduleRoutePrefetch(targetRoute);
  }, [loading, user, isOnboarded]);

  const signInWithGoogle = async () => {
    const provider = new GoogleAuthProvider();
    const result = await signInWithPopup(auth, provider);
    const additionalInfo = getAdditionalUserInfo(result);
    if (additionalInfo?.isNewUser) {
      const existingProfile = await getUserProfile(result.user.uid).catch(() => null);
      if (!existingProfile?.welcomeEmailSent) {
        void triggerWelcomeEmail(result.user, result.user.displayName);
        if (existingProfile) {
          void updateUserProfile(result.user.uid, { welcomeEmailSent: true }).catch(() => {});
        }
      }
    }
  };

  const signOut = async () => {
    await firebaseSignOut(auth);
  };

  return (
    <AuthContext.Provider value={{ user, userProfile, loading, isOnboarded, signInWithGoogle, signOut, refreshOnboardingStatus }}>
      {children}
    </AuthContext.Provider>
  );
}


