import { createBrowserRouter } from "react-router";

import { FullScreenMessage } from "@/components/full-screen-message";
import { RequireAuth } from "@/features/auth/require-auth";

// Each page is loaded lazily so a visitor only downloads the code for the
// screen they open (e.g. the public display never loads the billing code).
export const router = createBrowserRouter([
  {
    // "/" = public intro page when logged out, the latest queue when logged in.
    // "/login" = the same intro page with its board turned to the login form.
    // One shared parent, so going between the two can animate.
    lazy: async () => ({ Component: (await import("@/pages/root-page")).RootPage }),
    children: [
      { path: "/", element: null },
      { path: "/login", element: null },
    ],
  },
  {
    // Public: anyone with the link can watch the courts, no login needed.
    path: "/queue/:queueId/display",
    lazy: async () => ({ Component: (await import("@/pages/display-page")).DisplayPage }),
  },
  {
    // Public: player self check-in from the organizer's QR (owner's addition).
    path: "/join/:token",
    lazy: async () => ({ Component: (await import("@/pages/check-in-page")).CheckInPage }),
  },
  {
    // Organizer pages: only for logged-in users.
    element: <RequireAuth />,
    children: [
      {
        path: "/landing",
        lazy: async () => ({ Component: (await import("@/pages/landing-page")).LandingPage }),
      },
      {
        path: "/queue/:queueId",
        lazy: async () => ({ Component: (await import("@/pages/queue-page")).QueuePage }),
      },
    ],
  },
  {
    path: "*",
    element: <FullScreenMessage title="Page not found" linkTo="/" linkLabel="Back to Qminton" />,
  },
]);
