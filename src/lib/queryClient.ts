import { QueryClient } from '@tanstack/react-query';

/** Shared React Query defaults — show cached data instantly, revalidate in background. */
export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 60_000,
      gcTime: 5 * 60_000,
      refetchOnWindowFocus: true,
      retry: 1,
    },
  },
});

/** List/dashboard pages — longer cache to avoid spinner flashes on navigation. */
export const LIST_STALE_MS = 2 * 60_000;
export const DASHBOARD_STALE_MS = 90_000;
