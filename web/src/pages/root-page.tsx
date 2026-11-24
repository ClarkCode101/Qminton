import { lazy, Suspense } from "react";
import { Navigate, useLocation, useSearchParams } from "react-router";

import { FullScreenMessage } from "@/components/full-screen-message";
import { useAuth } from "@/features/auth/auth-context";
import { LOGIN_PATH, safeNextPath } from "@/lib/auth-redirect";

// Loaded separately, so organizers don't download the intro page and visitors
// don't download the organizer screens.
const HomePage = lazy(async () => ({ default: (await import("@/pages/home-page")).HomePage }));
const IntroPage = lazy(async () => ({ default: (await import("@/pages/intro-page")).IntroPage }));

// "/" and "/login".
// Logged out: the public intro page (on "/login" its board shows the login form).
// Logged in: "/" = the latest queue; "/login" = on to the page they wanted. The
// second one also runs right after logging in, when AuthProvider gets the session.
export function RootPage() {
  const { session, isLoading } = useAuth();
  const { pathname } = useLocation();
  const [searchParams] = useSearchParams();
  const loading = <FullScreenMessage title="Loading…" />;

  if (isLoading) return loading;
  if (session && pathname === LOGIN_PATH) {
    return <Navigate to={safeNextPath(searchParams.get("next"))} replace />;
  }
  return <Suspense fallback={loading}>{session ? <HomePage /> : <IntroPage />}</Suspense>;
}
