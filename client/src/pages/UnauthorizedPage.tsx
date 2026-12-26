import { Link, useNavigate } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { getPostAuthRedirect } from "../lib/roles";
import { useAppDispatch, useAppSelector } from "../store/hooks";
import { logout } from "../store/slices/authSlice";

export default function UnauthorizedPage() {
  const navigate = useNavigate();
  const dispatch = useAppDispatch();
  const queryClient = useQueryClient();
  const { user, activeRole } = useAppSelector((state) => state.auth);

  const fallbackPath = user ? getPostAuthRedirect(user, activeRole) : "/";

  const handleLogout = () => {
    dispatch(logout());
    queryClient.removeQueries({ queryKey: ["auth"] });
    navigate("/login", { replace: true });
  };

  return (
    <main className="flex min-h-[calc(100svh-80px)] items-center justify-center bg-paper px-4 pb-16 pt-28 sm:px-6">
      <div className="card shadow-card w-full max-w-[460px] text-center">
        <span className="chip chip-live">Access Denied</span>
        <h1 className="mt-4 font-display text-2xl font-extrabold text-ink sm:text-3xl">
          You don&apos;t have access to this workspace
        </h1>
        <p className="mt-2 text-[15px] leading-relaxed text-secondary">
          Your current account roles do not permit viewing this route.
        </p>

        <div className="mt-7 flex flex-wrap justify-center gap-3">
          {fallbackPath && (
            <Link to={fallbackPath} className="btn btn-primary">
              Go to my workspace
            </Link>
          )}
          <Link to="/" className="btn btn-outline">
            Back to home
          </Link>
          <button type="button" onClick={handleLogout} className="btn btn-ghost">
            Log out
          </button>
        </div>
      </div>
    </main>
  );
}
