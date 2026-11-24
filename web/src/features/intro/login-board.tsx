import { zodResolver } from "@hookform/resolvers/zod";
import { useEffect, useRef, useState } from "react";
import { useForm } from "react-hook-form";
import { Link } from "react-router";

import styles from "@/features/intro/intro.module.css";
import { WoodBoard } from "@/features/intro/wood-board";
import { loginFormSchema, type LoginFormValues } from "@/lib/auth-redirect";
import { signInWithPassword } from "@/services/auth";

// Turns Supabase errors into something an organizer can act on.
function describeLoginError(error: unknown): string {
  const code = typeof error === "object" && error && "code" in error ? String(error.code) : "";
  if (code === "invalid_credentials") {
    return "Wrong email or password.";
  }
  if (code === "over_request_rate_limit") {
    return "Too many login attempts. Please wait a few minutes and try again.";
  }
  return "Could not log in. Check your connection and try again.";
}

// Eye icons for the show/hide password knob (same 24px outline style as the navbar icons).
function EyeIcon({ crossed }: { crossed: boolean }) {
  return (
    <svg width="22" height="22" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} aria-hidden="true">
      {crossed ? (
        <path strokeLinecap="round" strokeLinejoin="round" d="M3.98 8.223A10.477 10.477 0 0 0 1.934 12C3.226 16.338 7.244 19.5 12 19.5c.993 0 1.953-.138 2.863-.395M6.228 6.228A10.451 10.451 0 0 1 12 4.5c4.756 0 8.773 3.162 10.065 7.498a10.522 10.522 0 0 1-4.293 5.774M6.228 6.228 3 3m3.228 3.228 3.65 3.65m7.894 7.894L21 21m-3.228-3.228-3.65-3.65m0 0a3 3 0 1 0-4.243-4.243m4.242 4.242L9.88 9.88" />
      ) : (
        <>
          <path strokeLinecap="round" strokeLinejoin="round" d="M2.036 12.322a1.012 1.012 0 0 1 0-.639C3.423 7.51 7.36 4.5 12 4.5c4.638 0 8.573 3.007 9.963 7.178.07.207.07.431 0 .639C20.577 16.49 16.64 19.5 12 19.5c-4.638 0-8.573-3.007-9.963-7.178Z" />
          <path strokeLinecap="round" strokeLinejoin="round" d="M15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z" />
        </>
      )}
    </svg>
  );
}

interface Props {
  isOpen: boolean;
  // Changes every time someone presses a Log in button, to focus the form again.
  openKey: string;
}

// The back of the queue board: organizer login (email + password, invite-only).
// Typing goes in paper slots behind brass frames; errors are red label tape.
// Once logged in, RootPage sees the new session and moves on.
export function LoginBoard({ isOpen, openKey }: Props) {
  const {
    register,
    handleSubmit,
    setError,
    setFocus,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<LoginFormValues>({
    resolver: zodResolver(loginFormSchema),
    defaultValues: { email: "", password: "" },
  });
  // Typing a password on a phone is error-prone, so let people check it.
  const [showPassword, setShowPassword] = useState(false);
  // Hide the password again whenever the board turns.
  const [wasOpen, setWasOpen] = useState(isOpen);
  if (wasOpen !== isOpen) {
    setWasOpen(isOpen);
    setShowPassword(false);
  }
  const titleRef = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    // On touch screens don't pop up the keyboard before they tap a field.
    if (window.matchMedia?.("(pointer: coarse)").matches) {
      titleRef.current?.focus({ preventScroll: true });
    } else {
      // Not RHF's setFocus: that one would scroll the page while the board turns.
      document.getElementById("login-email")?.focus({ preventScroll: true });
    }
  }, [isOpen, openKey]);

  // Turned back: don't keep a typed password around.
  useEffect(() => {
    if (!isOpen) reset();
  }, [isOpen, reset]);

  const onSubmit = async ({ email, password }: LoginFormValues) => {
    try {
      await signInWithPassword(email, password);
    } catch (error) {
      setError("root", { message: describeLoginError(error) });
      setFocus("password");
    }
  };

  return (
    <WoodBoard label="Organizer login" className={styles.loginFace}>
      <form className={styles.login} onSubmit={handleSubmit(onSubmit)} noValidate>
        <h2 ref={titleRef} tabIndex={-1} className={`${styles.plate} ${styles.loginPlate}`}>
          Organizer login
        </h2>
        <p className={styles.engraved}>Use the account given to you by the admin.</p>

        <label htmlFor="login-email" className={styles.fieldLabel}>
          Email
        </label>
        <div className={styles.holder}>
          <input
            id="login-email"
            type="email"
            autoComplete="username"
            placeholder="you@example.com"
            aria-invalid={errors.email ? true : undefined}
            aria-describedby={errors.email ? "login-email-error" : undefined}
            className={styles.paper}
            {...register("email")}
          />
        </div>
        {errors.email && (
          <p id="login-email-error" className={styles.dymo}>
            {errors.email.message}
          </p>
        )}

        <label htmlFor="login-password" className={styles.fieldLabel}>
          Password
        </label>
        <div className={styles.holderRow}>
          <div className={styles.holder}>
            <input
              id="login-password"
              type={showPassword ? "text" : "password"}
              autoComplete="current-password"
              aria-invalid={errors.password ? true : undefined}
              aria-describedby={errors.password ? "login-password-error" : undefined}
              className={styles.paper}
              {...register("password")}
            />
          </div>
          <button
            type="button"
            onClick={() => setShowPassword((current) => !current)}
            aria-label={showPassword ? "Hide password" : "Show password"}
            aria-controls="login-password"
            className={styles.knob}
          >
            <EyeIcon crossed={showPassword} />
          </button>
        </div>
        {errors.password && (
          <p id="login-password-error" className={styles.dymo}>
            {errors.password.message}
          </p>
        )}

        {errors.root && (
          <p role="alert" className={styles.dymo}>
            {errors.root.message}
          </p>
        )}

        <button type="submit" disabled={isSubmitting} className={`${styles.key} ${styles.loginKey}`}>
          {isSubmitting ? "Logging in…" : "Log in"}
        </button>
        <Link to="/" className={styles.turnBack}>
          Back to the queue board
        </Link>
      </form>
    </WoodBoard>
  );
}
