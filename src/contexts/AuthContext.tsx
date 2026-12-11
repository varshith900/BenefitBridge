import React, { useEffect, useState } from 'react';
import type { User } from 'firebase/auth';
import { 
  onAuthStateChanged, 
  GoogleAuthProvider, 
  getAdditionalUserInfo,
  signInWithPopup,
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  updateProfile,
  signOut as firebaseSignOut 
} from 'firebase/auth';
import { auth } from '../lib/firebase';
import { isProfileOnboardingComplete } from '../lib/profileUtils';
import {
  isPhoneAuthEmail,
  normalizeIndianMobile,
  toPhoneAuthEmail,
  toPhoneAuthPassword,
  translatePhonePinAuthError,
  validatePin,
} from '../lib/phonePinAuth';
import { createUserProfile, getUserProfile, updateUserProfile } from '../services/userService';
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
      setIsOnboarded(isProfileOnboardingComplete(profile));
    } catch (error) {
      console.error("Error checking onboarding status:", error);
      setUserProfile(null);
      setIsOnboarded(false);
    }
  };

  const refreshOnboardingStatus = async () => {
    const activeUid = auth.currentUser?.uid ?? user?.uid;
    if (activeUid) {
      await checkOnboardingStatus(activeUid);
    }
  };

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (currentUser) => {
      setUser(currentUser);
      if (currentUser) {
        setUserProfile(null);
        setIsOnboarded(null);
        await checkOnboardingStatus(currentUser.uid);
      } else {
        setUserProfile(null);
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
    if (additionalInfo?.isNewUser && !isPhoneAuthEmail(result.user.email)) {
      const existingProfile = await getUserProfile(result.user.uid).catch(() => null);
      if (!existingProfile?.welcomeEmailSent) {
        void triggerWelcomeEmail(result.user, result.user.displayName).then((res) => {
          if (res.ok && existingProfile) {
            void updateUserProfile(result.user.uid, { welcomeEmailSent: true }).catch(() => {});
          }
        });
      }
    }
  };

  const signUpWithPhonePin = async (phone: string, pin: string, fullName?: string) => {
    const digits = normalizeIndianMobile(phone);
    const validPin = validatePin(pin);
    const syntheticEmail = toPhoneAuthEmail(digits);
    const paddedPassword = toPhoneAuthPassword(validPin);
    const cleanName = fullName?.trim() || null;

    try {
      const credential = await createUserWithEmailAndPassword(auth, syntheticEmail, paddedPassword);
      if (cleanName) {
        await updateProfile(credential.user, { displayName: cleanName }).catch(() => {});
      }

      const formattedPhone = `+91 ${digits}`;
      await createUserProfile(credential.user.uid, {
        uid: credential.user.uid,
        email: null,
        displayName: cleanName,
        fullName: cleanName ?? undefined,
        phoneNumber: formattedPhone,
        contactNumber: formattedPhone,
        authMethod: 'phone-pin',
        onboardingCompleted: false,
      });
      await checkOnboardingStatus(credential.user.uid);
    } catch (err) {
      throw translatePhonePinAuthError(err);
    }
  };

  const signInWithPhonePin = async (phone: string, pin: string) => {
    const digits = normalizeIndianMobile(phone);
    const validPin = validatePin(pin);
    const syntheticEmail = toPhoneAuthEmail(digits);
    const paddedPassword = toPhoneAuthPassword(validPin);

    try {
      await signInWithEmailAndPassword(auth, syntheticEmail, paddedPassword);
    } catch (err) {
      throw translatePhonePinAuthError(err);
    }
  };

  const signOut = async () => {
    await firebaseSignOut(auth);
  };

  return (
    <AuthContext.Provider value={{ user, userProfile, loading, isOnboarded, signInWithGoogle, signUpWithPhonePin, signInWithPhonePin, signOut, refreshOnboardingStatus }}>
      {children}
    </AuthContext.Provider>
  );
}


