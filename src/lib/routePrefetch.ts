import type { ComponentType } from 'react';

type LazyComponentModule = { default: ComponentType };
type RouteLoader = () => Promise<LazyComponentModule>;

export const routeLoaders = {
  '/about': () => import('../pages/About').then((m) => ({ default: m.About })),
  '/privacy': () => import('../pages/Privacy').then((m) => ({ default: m.Privacy })),
  '/terms': () => import('../pages/Terms').then((m) => ({ default: m.Terms })),
  '/onboarding': () => import('../pages/Onboarding').then((m) => ({ default: m.Onboarding })),
  '/dashboard': () => import('../pages/Dashboard').then((m) => ({ default: m.Dashboard })),
  '/profile': () => import('../pages/Profile').then((m) => ({ default: m.Profile })),
  '/opportunities': () => import('../pages/Opportunities').then((m) => ({ default: m.Opportunities })),
  '/vault': () => import('../pages/DocumentVault').then((m) => ({ default: m.DocumentVault })),
  '/tasks': () => import('../pages/Tasks').then((m) => ({ default: m.Tasks })),
  '/audit': () => import('../pages/AuditLog').then((m) => ({ default: m.AuditLog })),
  '/applications': () => import('../pages/Applications').then((m) => ({ default: m.Applications })),
  '/applications/:applicationId': () =>
    import('../pages/ApplicationDetail').then((m) => ({ default: m.ApplicationDetail })),
  '*': () => import('../pages/NotFound').then((m) => ({ default: m.NotFound })),
} satisfies Record<string, RouteLoader>;

export type LazyRouteKey = keyof typeof routeLoaders;

const prefetchedRoutes = new Set<LazyRouteKey>();

function normalizeRouteKey(path: string): LazyRouteKey | null {
  if (path in routeLoaders) {
    return path as LazyRouteKey;
  }
  if (path.startsWith('/applications/')) {
    return '/applications/:applicationId';
  }
  return null;
}

export function prefetchRoute(path: string): void {
  const key = normalizeRouteKey(path);
  if (!key || prefetchedRoutes.has(key)) {
    return;
  }
  prefetchedRoutes.add(key);
  void routeLoaders[key]().catch(() => {
    // Allow retry if a transient network error occurs during prefetch.
    prefetchedRoutes.delete(key);
  });
}

export function scheduleRoutePrefetch(path: string): () => void {
  if (typeof window === 'undefined') {
    return () => {};
  }

  if (typeof window.requestIdleCallback === 'function') {
    const idleId = window.requestIdleCallback(() => prefetchRoute(path), { timeout: 1500 });
    return () => window.cancelIdleCallback(idleId);
  }

  const timeoutId = window.setTimeout(() => prefetchRoute(path), 300);
  return () => window.clearTimeout(timeoutId);
}
