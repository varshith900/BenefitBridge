import { Suspense, lazy } from 'react';
import { useLocation, Routes, Route } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { Loader2 } from 'lucide-react';
import { Landing } from '../../pages/Landing';
import { Login } from '../../pages/Login';
import { SignUp } from '../../pages/SignUp';
import { ProtectedRoute } from '../ProtectedRoute';
import { ErrorBoundary } from './ErrorBoundary';
import { routeLoaders } from '../../lib/routePrefetch';

const About = lazy(routeLoaders['/about']);
const Privacy = lazy(routeLoaders['/privacy']);
const Terms = lazy(routeLoaders['/terms']);
const Onboarding = lazy(routeLoaders['/onboarding']);
const Dashboard = lazy(routeLoaders['/dashboard']);
const Profile = lazy(routeLoaders['/profile']);
const Opportunities = lazy(routeLoaders['/opportunities']);
const DocumentVault = lazy(routeLoaders['/vault']);
const Tasks = lazy(routeLoaders['/tasks']);
const AuditLog = lazy(routeLoaders['/audit']);
const Applications = lazy(routeLoaders['/applications']);
const ApplicationDetail = lazy(routeLoaders['/applications/:applicationId']);
const NotFound = lazy(routeLoaders['*']);

function RouteLoadingFallback() {
  return (
    <div
      role="status"
      aria-live="polite"
      className="min-h-screen w-full flex flex-col items-center justify-center gap-3 bg-slate-50 dark:bg-slate-950 text-slate-600 dark:text-slate-300 font-sans"
    >
      <Loader2 className="w-8 h-8 animate-spin text-emerald-600 dark:text-emerald-400" />
      <span className="text-sm font-medium tracking-tight">Loading page...</span>
    </div>
  );
}

export function PageTransition({ children }: { children: React.ReactNode }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -8 }}
      transition={{ duration: 0.2, ease: "easeOut" }}
      className="h-full w-full"
    >
      <ErrorBoundary fullScreen>
        <Suspense fallback={<RouteLoadingFallback />}>
          {children}
        </Suspense>
      </ErrorBoundary>
    </motion.div>
  );
}

export function AnimatedRoutes() {
  const location = useLocation();

  return (
    <AnimatePresence mode="wait">
      <Routes location={location} key={location.pathname}>
        <Route path="/" element={<PageTransition><Landing /></PageTransition>} />
        
        {/* Public Routes */}
        <Route path="/login" element={<PageTransition><Login /></PageTransition>} />
        <Route path="/signup" element={<PageTransition><SignUp /></PageTransition>} />
        <Route path="/about" element={<PageTransition><About /></PageTransition>} />
        <Route path="/privacy" element={<PageTransition><Privacy /></PageTransition>} />
        <Route path="/terms" element={<PageTransition><Terms /></PageTransition>} />

        {/* Semi-Protected Route (Requires Auth, but onboarding is handled inside) */}
        <Route 
          path="/onboarding" 
          element={
            <ProtectedRoute requireOnboarding={false}>
              <PageTransition><Onboarding /></PageTransition>
            </ProtectedRoute>
          } 
        />

        {/* Fully Protected Routes (Requires Auth + Onboarding) */}
        <Route 
          path="/dashboard" 
          element={
            <ProtectedRoute>
              <PageTransition><Dashboard /></PageTransition>
            </ProtectedRoute>
          } 
        />
        <Route 
          path="/profile" 
          element={
            <ProtectedRoute>
              <PageTransition><Profile /></PageTransition>
            </ProtectedRoute>
          } 
        />
        <Route 
          path="/opportunities" 
          element={
            <ProtectedRoute>
              <PageTransition><Opportunities /></PageTransition>
            </ProtectedRoute>
          } 
        />
        <Route 
          path="/vault" 
          element={
            <ProtectedRoute>
              <PageTransition><DocumentVault /></PageTransition>
            </ProtectedRoute>
          } 
        />
        <Route 
          path="/tasks" 
          element={
            <ProtectedRoute>
              <PageTransition><Tasks /></PageTransition>
            </ProtectedRoute>
          } 
        />
        <Route 
          path="/audit" 
          element={
            <ProtectedRoute>
              <PageTransition><AuditLog /></PageTransition>
            </ProtectedRoute>
          } 
        />
        <Route 
          path="/applications" 
          element={
            <ProtectedRoute>
              <PageTransition><Applications /></PageTransition>
            </ProtectedRoute>
          } 
        />
        <Route 
          path="/applications/:applicationId" 
          element={
            <ProtectedRoute>
              <PageTransition><ApplicationDetail /></PageTransition>
            </ProtectedRoute>
          } 
        />

        {/* 404 Catch-All Route */}
        <Route path="*" element={<PageTransition><NotFound /></PageTransition>} />
      </Routes>
    </AnimatePresence>
  );
}
