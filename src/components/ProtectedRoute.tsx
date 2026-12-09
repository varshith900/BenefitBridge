import React from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import { isProfileOnboardingComplete } from '../lib/profileUtils';
import { Loader2 } from 'lucide-react';

interface ProtectedRouteProps {
  children: React.ReactNode;
  requireOnboarding?: boolean;
}

export function ProtectedRoute({ children, requireOnboarding = true }: ProtectedRouteProps) {
  const { user, userProfile, loading, isOnboarded } = useAuth();
  const location = useLocation();

  if (loading || (user && requireOnboarding && isOnboarded === null)) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-950">
        <Loader2 className="w-8 h-8 animate-spin text-emerald-600" />
      </div>
    );
  }

  if (!user) {
    // Redirect them to the /login page, but save the current location they were
    // trying to go to when they were redirected. This allows us to send them
    // along to that page after they login, which is a nicer user experience
    // than dropping them off on the home page.
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  const onboardingComplete = isProfileOnboardingComplete(userProfile);
  if (requireOnboarding && (isOnboarded === false || !onboardingComplete)) {
    return <Navigate to="/onboarding" replace />;
  }

  return <>{children}</>;
}


