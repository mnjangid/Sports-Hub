import type { ReactNode } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import LogoMark from "../components/layout/LogoMark";
import { getValidRoles, ROLE_META, ROLE_ROUTES } from "../lib/roles";
import { useAppDispatch, useAppSelector } from "../store/hooks";
import { logout, setActiveRole } from "../store/slices/authSlice";
import type { UserRoleName } from "../types/auth";

const roleIcons: Record<UserRoleName, ReactNode> = {
  STUDENT: (
    <svg viewBox="0 0 24 24" className="h-6 w-6 stroke-primary" fill="none" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M22 10v6M2 10l10-5 10 5-10 5z" />
      <path d="M6 12v5c3 3 9 3 12 0v-5" />
    </svg>
  ),
  COORDINATOR: (
    <svg viewBox="0 0 24 24" className="h-6 w-6 stroke-primary" fill="none" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M9 11l3 3L22 4" />
      <path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11" />
    </svg>
  ),
  ADMIN: (
    <svg viewBox="0 0 24 24" className="h-6 w-6 stroke-primary" fill="none" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M3 21h18M5 21V7l8-4v18M19 21V11l-6-4" />
      <path d="M9 9v.01M9 12v.01M9 15v.01M9 18v.01" />
    </svg>
  ),
  SUPER_ADMIN: (
    <svg viewBox="0 0 24 24" className="h-6 w-6 stroke-primary" fill="none" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
    </svg>
  ),
};

export default function SelectRolePage() {
  const navigate = useNavigate();
  const dispatch = useAppDispatch();
  const queryClient = useQueryClient();
  const { user } = useAppSelector((state) => state.auth);

  const validRoles = getValidRoles(user?.roles);

  if (validRoles.length === 1) {
    return <Navigate to={ROLE_ROUTES[validRoles[0]]} replace />;
  }

  const handleSelectRole = (role: UserRoleName) => {
    dispatch(setActiveRole(role));
    navigate(ROLE_ROUTES[role]);
  };

  const handleLogout = () => {
    dispatch(logout());
    queryClient.removeQueries({ queryKey: ["auth"] });
    navigate("/login", { replace: true });
  };

  return (
    <main className="flex min-h-[calc(100svh-80px)] items-center justify-center bg-paper px-4 pb-16 pt-28 sm:px-6">
      <div className="w-full max-w-[760px]">
        <div className="card shadow-card">
          <div className="mb-8 text-center">
            <Link
              to="/"
              className="mx-auto mb-4 inline-flex items-center justify-center gap-2.5"
            >
              <LogoMark className="h-10 w-10" />
              <span className="font-display text-xl font-extrabold text-ink">
                SportsHub
              </span>
            </Link>
            <h1 className="font-display text-[clamp(26px,3.2vw,34px)] font-extrabold leading-tight text-ink">
              Choose your <em className="text-primary">workspace.</em>
            </h1>
            <p className="mt-2 text-[15px] leading-relaxed text-secondary">
              Select how you want to access Sports-Hub.
            </p>
          </div>

          {validRoles.length === 0 ? (
            <div className="rounded-xl border border-live/20 bg-[#FDECEA] p-5 text-center text-sm font-semibold text-live">
              <p>
                Your account does not have an assigned workspace role. Please
                contact your university administrator.
              </p>
              <button
                type="button"
                onClick={handleLogout}
                className="btn btn-outline mt-4"
              >
                Log out
              </button>
            </div>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2">
              {validRoles.map((role) => {
                const meta = ROLE_META[role];
                return (
                  <button
                    key={role}
                    type="button"
                    onClick={() => handleSelectRole(role)}
                    className="group flex flex-col justify-between rounded-2xl border border-line bg-card p-6 text-left transition-all duration-200 hover:-translate-y-0.5 hover:border-primary hover:shadow-nav"
                  >
                    <div>
                      <div className="mb-4 inline-flex h-11 w-11 items-center justify-center rounded-xl bg-soft">
                        {roleIcons[role]}
                      </div>
                      <h2 className="font-display text-lg font-extrabold text-ink">
                        {meta.label}
                      </h2>
                      <p className="mt-1.5 text-sm leading-relaxed text-secondary">
                        {meta.description}
                      </p>
                    </div>
                    <span className="mt-5 inline-flex items-center text-sm font-bold text-primary group-hover:text-primary-hover">
                      Continue &rarr;
                    </span>
                  </button>
                );
              })}
            </div>
          )}

          <div className="mt-7 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-5 text-sm">
            <Link
              to="/"
              className="font-semibold text-secondary transition-colors hover:text-primary"
            >
              &larr; Back to home
            </Link>
            <button
              type="button"
              onClick={handleLogout}
              className="font-semibold text-secondary transition-colors hover:text-live"
            >
              Log out
            </button>
          </div>
        </div>
      </div>
    </main>
  );
}
