import { Link, useNavigate } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { getValidRoles, ROLE_META } from "../lib/roles";
import { useAppDispatch, useAppSelector } from "../store/hooks";
import { logout } from "../store/slices/authSlice";
import type { UserRoleName } from "../types/auth";

interface WorkspacePlaceholderPageProps {
  role: UserRoleName;
}

export default function WorkspacePlaceholderPage({
  role,
}: WorkspacePlaceholderPageProps) {
  const navigate = useNavigate();
  const dispatch = useAppDispatch();
  const queryClient = useQueryClient();
  const { user, activeRole } = useAppSelector((state) => state.auth);

  const meta = ROLE_META[role];
  const validRoles = getValidRoles(user?.roles);

  const handleLogout = () => {
    dispatch(logout());
    queryClient.removeQueries({ queryKey: ["auth"] });
    navigate("/login", { replace: true });
  };

  return (
    <main className="min-h-[calc(100svh-80px)] bg-paper px-4 pb-16 pt-28 sm:px-6">
      <div className="wrap max-w-[840px]">
        <div className="card shadow-card">
          <div className="flex flex-wrap items-start justify-between gap-4 border-b border-line pb-6">
            <div>
              <span className="chip">{meta.label}</span>
              <h1 className="mt-3 font-display text-2xl font-extrabold text-ink sm:text-3xl">
                {meta.workspaceTitle}
              </h1>
              <p className="mt-1.5 text-sm text-secondary">
                Signed in as{" "}
                <strong className="text-ink">
                  {user?.fullName ?? "Authenticated User"}
                </strong>
                {" · "}Active role:{" "}
                <strong className="text-primary">
                  {activeRole ?? role}
                </strong>
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              {validRoles.length > 1 && (
                <Link to="/select-role" className="btn btn-outline !px-4 !py-2.5">
                  Switch workspace
                </Link>
              )}
              <button
                type="button"
                onClick={handleLogout}
                className="btn btn-ghost border !border-line !px-4 !py-2.5"
              >
                Log out
              </button>
            </div>
          </div>

          <div className="mt-6 rounded-2xl border border-line bg-subtle p-6">
            <h2 className="font-display text-lg font-bold text-ink">
              Dashboard coming soon
            </h2>
            <p className="mt-1.5 text-sm leading-relaxed text-secondary">
              {meta.description} Full {meta.label.toLowerCase()} dashboard
              features will be implemented in a later step.
            </p>
          </div>
        </div>
      </div>
    </main>
  );
}
