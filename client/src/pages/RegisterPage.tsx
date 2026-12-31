import { useEffect, useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useMutation, useQuery } from "@tanstack/react-query";
import LogoMark from "../components/layout/LogoMark";
import { getAuthErrorMessage, register } from "../services/authService";
import { listUniversities } from "../services/universityService";

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function RegisterPage() {
  const navigate = useNavigate();

  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [selectedUniversityId, setSelectedUniversityId] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [isSuccess, setIsSuccess] = useState(false);

  const universitiesQuery = useQuery({
    queryKey: ["universities"],
    queryFn: listUniversities,
    staleTime: 5 * 60_000,
  });

  const universities = universitiesQuery.data ?? [];
  const effectiveUniversityId =
    selectedUniversityId ||
    (universities.length === 1 ? universities[0].id : "");

  useEffect(() => {
    if (!isSuccess) return;
    const timer = setTimeout(() => {
      navigate("/login");
    }, 1500);
    return () => clearTimeout(timer);
  }, [isSuccess, navigate]);

  const registerMutation = useMutation({
    mutationFn: register,
    onSuccess: () => {
      setIsSuccess(true);
    },
  });

  const handleSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setValidationError(null);
    registerMutation.reset();

    const trimmedName = fullName.trim();
    const trimmedEmail = email.trim();

    if (!trimmedName) {
      setValidationError("Please enter your full name.");
      return;
    }

    if (!trimmedEmail || !EMAIL_REGEX.test(trimmedEmail)) {
      setValidationError("Please enter a valid email address.");
      return;
    }

    if (password.length < 8) {
      setValidationError("Password must be at least 8 characters long.");
      return;
    }

    if (password !== confirmPassword) {
      setValidationError("Passwords do not match.");
      return;
    }

    if (!effectiveUniversityId) {
      setValidationError("Please select your university.");
      return;
    }

    registerMutation.mutate({
      fullName: trimmedName,
      email: trimmedEmail,
      password,
      universityId: effectiveUniversityId,
    });
  };

  const canSubmit =
    !universitiesQuery.isLoading &&
    !universitiesQuery.isError &&
    universities.length > 0 &&
    !registerMutation.isPending &&
    !isSuccess;

  const errorMessage =
    validationError ??
    (registerMutation.isError
      ? getAuthErrorMessage(
          registerMutation.error,
          "Unable to create account. Please try again.",
        )
      : null);

  return (
    <main className="flex min-h-[calc(100svh-80px)] items-center justify-center bg-paper px-4 pb-16 pt-28 sm:px-6">
      <div className="w-full max-w-[480px]">
        <div className="card shadow-card">
          <div className="mb-7 text-center">
            {/* <Link
              to="/"
              className="mx-auto mb-4 inline-flex items-center justify-center gap-2.5"
            >
              <LogoMark className="h-10 w-10" />
              <span className="font-display text-xl font-extrabold text-ink">
                SportsHub
              </span>
            </Link> */}
            <h1 className="font-display text-[clamp(26px,3.2vw,32px)] font-extrabold leading-tight text-ink">
              Create your <em className="text-primary">account.</em>
            </h1>
            <p className="mt-2 text-[15px] leading-relaxed text-secondary">
              Join your university&apos;s sports community and stay connected with every match.
            </p>
          </div>

          {isSuccess && (
            <div
              role="status"
              className="mb-5 rounded-xl border border-primary/20 bg-soft px-4 py-3 text-sm font-semibold text-deep"
            >
              <p>Account created successfully! Redirecting you to login...</p>
              <Link
                to="/login"
                className="mt-1.5 inline-block text-primary underline hover:text-primary-hover"
              >
                Go to Login
              </Link>
            </div>
          )}

          {errorMessage && (
            <div
              role="alert"
              className="mb-5 rounded-xl border border-live/20 bg-[#FDECEA] px-4 py-3 text-sm font-semibold text-live"
            >
              {errorMessage}
            </div>
          )}

          <form onSubmit={handleSubmit} noValidate className="space-y-4">
            <div>
              <label htmlFor="register-full-name" className="label">
                Full name
              </label>
              <input
                id="register-full-name"
                type="text"
                autoComplete="name"
                value={fullName}
                onChange={(e) => {
                  setFullName(e.target.value);
                  if (validationError) setValidationError(null);
                }}
                placeholder="Enter your full name"
                className="input"
                disabled={registerMutation.isPending || isSuccess}
                required
              />
            </div>

            <div>
              <label htmlFor="register-email" className="label">
                Email address
              </label>
              <input
                id="register-email"
                type="email"
                autoComplete="email"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  if (validationError) setValidationError(null);
                }}
                placeholder="you@university.edu"
                className="input"
                disabled={registerMutation.isPending || isSuccess}
                required
              />
            </div>

            <div>
              <label htmlFor="register-university" className="label">
                University
              </label>
              {universitiesQuery.isLoading ? (
                <div className="input flex items-center text-secondary">
                  Loading universities...
                </div>
              ) : universitiesQuery.isError ? (
                <div className="rounded-xl border border-live/20 bg-[#FDECEA] px-4 py-3 text-sm text-live">
                  <p className="font-semibold">
                    Unable to load universities. Please try again.
                  </p>
                  <button
                    type="button"
                    onClick={() => universitiesQuery.refetch()}
                    className="mt-1.5 text-xs font-bold underline"
                  >
                    Retry
                  </button>
                </div>
              ) : universities.length === 0 ? (
                <div className="rounded-xl border border-line bg-subtle px-4 py-3 text-sm text-secondary">
                  No universities are currently available for registration.
                </div>
              ) : (
                <select
                  id="register-university"
                  value={effectiveUniversityId}
                  onChange={(e) => {
                    setSelectedUniversityId(e.target.value);
                    if (validationError) setValidationError(null);
                  }}
                  className="input"
                  disabled={registerMutation.isPending || isSuccess}
                  required
                >
                  {universities.length > 1 && (
                    <option value="">Select your university</option>
                  )}
                  {universities.map((university) => (
                    <option key={university.id} value={university.id}>
                      {university.name}
                    </option>
                  ))}
                </select>
              )}
            </div>

            <div>
              <label htmlFor="register-password" className="label">
                Password
              </label>
              <div className="relative">
                <input
                  id="register-password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="new-password"
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    if (validationError) setValidationError(null);
                  }}
                  placeholder="At least 8 characters"
                  className="input pr-16"
                  disabled={registerMutation.isPending || isSuccess}
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 rounded-lg px-2 py-1 text-xs font-bold text-secondary transition-colors hover:bg-subtle hover:text-ink"
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  disabled={registerMutation.isPending || isSuccess}
                >
                  {showPassword ? "Hide" : "Show"}
                </button>
              </div>
            </div>

            <div>
              <label htmlFor="register-confirm-password" className="label">
                Confirm password
              </label>
              <div className="relative">
                <input
                  id="register-confirm-password"
                  type={showConfirmPassword ? "text" : "password"}
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(e) => {
                    setConfirmPassword(e.target.value);
                    if (validationError) setValidationError(null);
                  }}
                  placeholder="Re-enter your password"
                  className="input pr-16"
                  disabled={registerMutation.isPending || isSuccess}
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowConfirmPassword((prev) => !prev)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 rounded-lg px-2 py-1 text-xs font-bold text-secondary transition-colors hover:bg-subtle hover:text-ink"
                  aria-label={
                    showConfirmPassword
                      ? "Hide confirm password"
                      : "Show confirm password"
                  }
                  disabled={registerMutation.isPending || isSuccess}
                >
                  {showConfirmPassword ? "Hide" : "Show"}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={!canSubmit}
              className="btn btn-primary mt-2 w-full disabled:cursor-not-allowed disabled:opacity-65"
            >
              {registerMutation.isPending
                ? "Creating account..."
                : "Create Account"}
            </button>
          </form>

          <div className="mt-6 space-y-3 border-t border-line pt-5 text-center">
            <p className="text-sm text-secondary">
              Already have an account?{" "}
              <Link
                to="/login"
                className="font-bold text-primary transition-colors hover:text-primary-hover hover:underline"
              >
                Log in
              </Link>
            </p>
            <div>
              <Link
                to="/"
                className="text-sm font-semibold text-secondary transition-colors hover:text-primary "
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
