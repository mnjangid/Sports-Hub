import { useState, type FormEvent } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useMutation } from "@tanstack/react-query";
import LogoMark from "../components/layout/LogoMark";
import {
  getPostAuthRedirect,
  getRoleForPath,
  getValidRoles,
} from "../lib/roles";
import { getAuthErrorMessage, login } from "../services/authService";
import { useAppDispatch } from "../store/hooks";
import { setActiveRole, setCredentials } from "../store/slices/authSlice";

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function LoginPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const dispatch = useAppDispatch();

  const fromPath = (
    location.state as { from?: { pathname?: string } } | null
  )?.from?.pathname;

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [validationError, setValidationError] = useState<string | null>(null);

  const loginMutation = useMutation({
    mutationFn: login,
    onSuccess: (data) => {
      const validRoles = getValidRoles(data.user.roles);
      if (validRoles.length === 0) {
        setValidationError(
          "Your account does not have an assigned workspace role. Please contact an administrator.",
        );
        return;
      }

      dispatch(setCredentials({ token: data.token, user: data.user }));

      const destination =
        getPostAuthRedirect(data.user, null, fromPath) ?? "/select-role";
      const targetRole = getRoleForPath(destination);
      if (targetRole && validRoles.includes(targetRole)) {
        dispatch(setActiveRole(targetRole));
      }

      navigate(destination, { replace: true });
    },
  });

  const handleSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setValidationError(null);
    loginMutation.reset();

    const trimmedEmail = email.trim();

    if (!trimmedEmail || !password) {
      setValidationError("Please enter both your email and password.");
      return;
    }

    if (!EMAIL_REGEX.test(trimmedEmail)) {
      setValidationError("Please enter a valid email address.");
      return;
    }

    loginMutation.mutate({
      email: trimmedEmail,
      password,
    });
  };

  const errorMessage =
    validationError ??
    (loginMutation.isError ? getAuthErrorMessage(loginMutation.error) : null);

  return (
    <main className="flex min-h-[calc(100svh-80px)] items-center justify-center bg-paper px-4 pb-16 pt-28 sm:px-6">
      <div className="w-full max-w-[440px]">
        <div className="card shadow-card">
          <div className="mb-7 text-center">
            <Link
              to="/"
              className="mx-auto mb-4 inline-flex items-center justify-center gap-2.5"
            >
              {/* <LogoMark className="h-10 w-10" />
              <span className="font-display text-xl font-extrabold text-ink">
                SportsHub
              </span> */}
            </Link>
            <h1 className="font-display text-[clamp(26px,3.2vw,32px)] font-extrabold leading-tight text-ink">
              Welcome <em className="text-primary">back.</em>
            </h1>
            <p className="mt-2 text-[15px] leading-relaxed text-secondary">
              Sign in to manage tournaments, teams, and live match scoring.
            </p>
          </div>

          {errorMessage && (
            <div
              role="alert"
              className="mb-5 rounded-xl border border-live/20 bg-[#FDECEA] px-4 py-3 text-sm font-semibold text-live"
            >
              {errorMessage}
            </div>
          )}

          <form onSubmit={handleSubmit} noValidate className="space-y-5">
            <div>
              <label htmlFor="login-email" className="label">
                Email address
              </label>
              <input
                id="login-email"
                type="email"
                autoComplete="email"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  if (validationError) setValidationError(null);
                }}
                placeholder="you@university.edu"
                className="input"
                disabled={loginMutation.isPending}
                required
              />
            </div>

            <div>
              <label htmlFor="login-password" className="label">
                Password
              </label>
              <div className="relative">
                <input
                  id="login-password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    if (validationError) setValidationError(null);
                  }}
                  placeholder="Enter your password"
                  className="input pr-12"
                  disabled={loginMutation.isPending}
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 rounded-lg px-2 py-1 text-xs font-bold text-secondary transition-colors hover:bg-subtle hover:text-ink"
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  disabled={loginMutation.isPending}
                >
                  {showPassword ? "Hide" : "Show"}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={loginMutation.isPending}
              className="btn btn-primary w-full disabled:cursor-not-allowed disabled:opacity-65"
            >
              {loginMutation.isPending ? "Signing in..." : "Sign In"}
            </button>

          </form>

          <div className="mt-6 space-y-3 border-t border-line pt-5 text-center">
            <p className=" text-sm text-secondary">
            New to SportsHub?{" "}
              <Link
                to="/register"
                className="font-bold text-primary transition-colors hover:text-primary-hover hover:underline"
              >
                Create an account
              </Link>
            </p>
            <div>
              <Link
                to="/"
                className="text-sm font-semibold text-secondary transition-colors hover:text-primary"
              >
                &larr; Back to home
              </Link>
            </div>
          </div>
        </div>
      </div>
    </main>
  );
}
