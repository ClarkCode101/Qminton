import type { Session } from "@supabase/supabase-js";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { AuthContext, type AuthState } from "@/features/auth/auth-context";
import { RootPage } from "@/pages/root-page";
import { signInWithPassword } from "@/services/auth";

// Never talk to the real Supabase in tests.
vi.mock("@/services/auth", () => ({ signInWithPassword: vi.fn() }));
vi.mock("@/pages/home-page", () => ({ HomePage: () => <p>organizer home</p> }));
const signInMock = vi.mocked(signInWithPassword);

const LOGGED_OUT: AuthState = { session: null, isLoading: false };
const LOGGED_IN: AuthState = { session: { user: { email: "juan@example.com" } } as Session, isLoading: false };

function renderAt(path: string, auth = LOGGED_OUT) {
  const router = createMemoryRouter(
    [
      {
        element: <RootPage />,
        children: [
          { path: "/", element: null },
          { path: "/login", element: null },
        ],
      },
      { path: "/queue/:queueId", element: <p>queue page</p> },
    ],
    { initialEntries: [path] },
  );
  const tree = (state: AuthState) => (
    <AuthContext.Provider value={state}>
      <RouterProvider router={router} />
    </AuthContext.Provider>
  );
  const { rerender } = render(tree(auth));
  return { router, setAuth: (state: AuthState) => rerender(tree(state)) };
}

const loginSide = () => screen.getByRole("group", { name: "Organizer login", hidden: true }).parentElement;
const boardSide = () => screen.getByRole("group", { name: "Sample queue board", hidden: true }).parentElement;

async function submitLogin(email: string, password: string) {
  fireEvent.change(await screen.findByLabelText("Email"), { target: { value: email } });
  fireEvent.change(screen.getByLabelText("Password"), { target: { value: password } });
  await act(async () => {
    fireEvent.click(screen.getByRole("button", { name: "Log in" }));
  });
}

function rejectWithCode(code: string) {
  signInMock.mockImplementation(async () => {
    throw Object.assign(new Error(code), { code });
  });
}

describe("login on the back of the board", () => {
  // Block body on purpose: if beforeEach *returns* a function, Vitest runs it
  // as cleanup after the test, and mockReset() returns the mock itself.
  beforeEach(() => {
    signInMock.mockReset();
  });

  it("turns to the login form and back, only one side usable at a time", async () => {
    const { router } = renderAt("/");
    await screen.findByRole("heading", { name: "Everyone gets a fair game." });
    expect(loginSide()).toHaveAttribute("inert");
    expect(boardSide()).not.toHaveAttribute("inert");

    fireEvent.click(screen.getAllByRole("link", { name: "Log in as organizer" })[0]);
    await vi.waitFor(() => expect(loginSide()).not.toHaveAttribute("inert"));
    expect(boardSide()).toHaveAttribute("inert");
    expect(router.state.location.pathname).toBe("/login");
    expect(screen.getByLabelText("Email")).toHaveFocus();

    fireEvent.change(screen.getByLabelText("Password"), { target: { value: "secret" } });
    fireEvent.click(screen.getByRole("link", { name: "Back to the queue board" }));
    await vi.waitFor(() => expect(loginSide()).toHaveAttribute("inert"));
    expect(router.state.location.pathname).toBe("/");
    expect(screen.getByLabelText("Password")).toHaveValue("");
  });

  it("opening /login directly shows the form right away", async () => {
    renderAt("/login");
    await screen.findByLabelText("Email");
    expect(loginSide()).not.toHaveAttribute("inert");
    expect(screen.getByLabelText("Email")).toHaveFocus();
  });

  it("keeps ?next= when a Log in button is pressed again, and goes there after logging in", async () => {
    const { router, setAuth } = renderAt("/login?next=%2Fqueue%2Fabc");
    await screen.findByLabelText("Email");
    fireEvent.click(screen.getByRole("link", { name: "Log in" }));
    expect(router.state.location.search).toBe("?next=%2Fqueue%2Fabc");

    setAuth(LOGGED_IN);
    expect(await screen.findByText("queue page")).toBeInTheDocument();
  });

  it("sends an already logged-in organizer from /login to home", async () => {
    const { router } = renderAt("/login", LOGGED_IN);
    expect(await screen.findByText("organizer home")).toBeInTheDocument();
    expect(router.state.location.pathname).toBe("/");
  });

  it("logs in with the trimmed email and the password as typed", async () => {
    signInMock.mockResolvedValue();
    renderAt("/login");

    await submitLogin("  juan@example.com ", " secret ");

    expect(signInMock).toHaveBeenCalledWith("juan@example.com", " secret ");
  });

  it("can show and hide the password", async () => {
    renderAt("/login");
    const passwordInput = await screen.findByLabelText("Password");
    expect(passwordInput).toHaveAttribute("type", "password");

    fireEvent.click(screen.getByRole("button", { name: "Show password" }));
    expect(passwordInput).toHaveAttribute("type", "text");

    fireEvent.click(screen.getByRole("button", { name: "Hide password" }));
    expect(passwordInput).toHaveAttribute("type", "password");
  });

  it("shows readable errors for missing fields and sends nothing", async () => {
    renderAt("/login");

    await submitLogin("juan", "");

    expect(screen.getByText("Please enter a valid email")).toBeInTheDocument();
    expect(screen.getByText("Please enter your password")).toBeInTheDocument();
    expect(signInMock).not.toHaveBeenCalled();
  });

  it("says 'Wrong email or password' for bad credentials", async () => {
    rejectWithCode("invalid_credentials");
    renderAt("/login");

    await submitLogin("juan@example.com", "wrong");

    expect(screen.getByRole("alert")).toHaveTextContent("Wrong email or password.");
  });

  it("explains the rate limit instead of showing a raw error", async () => {
    rejectWithCode("over_request_rate_limit");
    renderAt("/login");

    await submitLogin("juan@example.com", "secret");

    expect(screen.getByRole("alert")).toHaveTextContent(
      "Too many login attempts. Please wait a few minutes and try again.",
    );
  });
});
