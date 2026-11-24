import type { Session } from "@supabase/supabase-js";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router";
import { describe, expect, it, vi } from "vitest";

import { AuthContext, type AuthState } from "@/features/auth/auth-context";
import { RootPage } from "@/pages/root-page";

vi.mock("@/services/auth", () => ({ signInWithPassword: vi.fn() }));
vi.mock("@/pages/home-page", () => ({ HomePage: () => <p>organizer home</p> }));

function renderRoot(auth: AuthState) {
  const router = createMemoryRouter(
    [
      {
        element: <RootPage />,
        children: [
          { path: "/", element: null },
          { path: "/login", element: null },
        ],
      },
    ],
    { initialEntries: ["/"] },
  );
  render(
    <AuthContext.Provider value={auth}>
      <RouterProvider router={router} />
    </AuthContext.Provider>,
  );
}

const fakeSession = { user: { email: "juan@example.com" } } as Session;

describe("/", () => {
  it("waits while the saved login is being checked", () => {
    renderRoot({ session: null, isLoading: true });
    expect(screen.getByText("Loading…")).toBeInTheDocument();
  });

  it("opens the organizer home when logged in, not the intro", async () => {
    renderRoot({ session: fakeSession, isLoading: false });
    expect(await screen.findByText("organizer home")).toBeInTheDocument();
    expect(screen.queryByText("Everyone gets a fair game.")).not.toBeInTheDocument();
  });

  it("shows the intro when logged out, with a way to log in", async () => {
    renderRoot({ session: null, isLoading: false });
    expect(await screen.findByRole("heading", { name: "Everyone gets a fair game." })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Log in" })).toHaveAttribute("href", "/login");
  });

  it("Finish game on the sample board brings on the next four and resets the timer", async () => {
    renderRoot({ session: null, isLoading: false });
    const board = await screen.findByRole("group", { name: "Sample queue board" });
    expect(screen.getByText(/^Playing for 12:/)).toBeInTheDocument();

    fireEvent.click(within(board).getByRole("button", { name: "Finish game" }));

    expect(within(board).getByText("On Court 1: Enzo + Faye vs Gus + Hana")).toBeInTheDocument();
    expect(screen.getByText("Playing for 0:00")).toBeInTheDocument();
  });
});
