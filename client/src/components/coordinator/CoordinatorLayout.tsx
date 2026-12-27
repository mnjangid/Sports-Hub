import { useState, type ReactNode } from "react";
import { Link, NavLink, Outlet, useNavigate } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import LogoMark from "../layout/LogoMark";
import { getValidRoles } from "../../lib/roles";
import { useAppDispatch, useAppSelector } from "../../store/hooks";
import { logout } from "../../store/slices/authSlice";

interface NavItem {
  label: string;
  to: string;
  end?: boolean;
  icon: ReactNode;
}

const navItems: NavItem[] = [
  {
    label: "Dashboard",
    to: "/coordinator",
    end: true,
    icon: (
      <>
        <rect x="3" y="3" width="7" height="9" rx="1.5" />
        <rect x="14" y="3" width="7" height="5" rx="1.5" />
        <rect x="14" y="12" width="7" height="9" rx="1.5" />
        <rect x="3" y="16" width="7" height="5" rx="1.5" />
      </>
    ),
  },
  {
    label: "Matches",
    to: "/coordinator/matches",
    icon: (
      <>
        <rect x="3" y="4" width="18" height="18" rx="2" />
        <path d="M16 2v4M8 2v4M3 10h18" />
      </>
    ),
  },
  {
    label: "Create Match",
    to: "/coordinator/create-match",
    icon: (
      <>
        <circle cx="12" cy="12" r="9" />
        <path d="M12 8v8M8 12h8" />
      </>
    ),
  },
  {
    label: "Live Scoring",
    to: "/coordinator/live-scoring",
    icon: (
      <>
        <circle cx="12" cy="12" r="9" />
        <path d="M12 7v5l3 3" />
      </>
    ),
  },
  {
    label: "Teams & Players",
    to: "/coordinator/teams",
    icon: (
      <>
        <circle cx="9" cy="8" r="3.5" />
        <path d="M2.5 20c.8-3.4 3.4-5 6.5-5s5.7 1.6 6.5 5" />
        <path d="M16 5.5a3.5 3.5 0 0 1 0 6M18.5 15.4c1.6.7 2.7 2.2 3 4.6" />
      </>
    ),
  },
  {
    label: "Profile",
    to: "/coordinator/profile",
    icon: (
      <>
        <circle cx="12" cy="8" r="4" />
        <path d="M4 21c.9-3.8 4-5.5 8-5.5s7.1 1.7 8 5.5" />
      </>
    ),
  },
];

function NavIcon({ children }: { children: ReactNode }) {
  return (
    <svg
      viewBox="0 0 24 24"
      className="h-[18px] w-[18px] shrink-0 stroke-current"
      fill="none"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {children}
    </svg>
  );
}

export default function CoordinatorLayout() {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const navigate = useNavigate();
  const dispatch = useAppDispatch();
  const queryClient = useQueryClient();
  const { user } = useAppSelector((state) => state.auth);

  const validRoles = getValidRoles(user?.roles);
  const initials = (user?.fullName ?? "C")
    .split(" ")
    .map((w) => w[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();

  const handleLogout = () => {
    dispatch(logout());
    queryClient.removeQueries({ queryKey: ["auth"] });
    navigate("/login", { replace: true });
  };

  const sidebarContent = (
    <div className="flex h-full flex-col justify-between p-4">
      <div>
        <div className="flex items-center justify-between px-2 pb-5 pt-1">
          <Link
            to="/coordinator"
            onClick={() => setSidebarOpen(false)}
            className="flex items-center gap-2.5"
          >
            <LogoMark className="h-9 w-9" />
            <div>
              <span className="block font-display text-[17px] font-extrabold leading-none text-ink">
                SportsHub
              </span>
              <span className="mt-0.5 block text-[11px] font-bold uppercase tracking-[.08em] text-primary">
                Coordinator
              </span>
            </div>
          </Link>
          <button
            type="button"
            onClick={() => setSidebarOpen(false)}
            aria-label="Close navigation"
            className="rounded-lg border border-line p-1.5 text-secondary hover:bg-subtle lg:hidden"
          >
            <svg viewBox="0 0 24 24" className="h-4 w-4 stroke-current" fill="none" strokeWidth="2">
              <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        <nav className="space-y-1" aria-label="Coordinator navigation">
          {navItems.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              onClick={() => setSidebarOpen(false)}
              className={({ isActive }) =>
                `flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-[14.5px] font-semibold transition-colors ${
                  isActive
                    ? "bg-soft text-primary"
                    : "text-body hover:bg-subtle hover:text-ink"
                }`
              }
            >
              <NavIcon>{item.icon}</NavIcon>
              <span>{item.label}</span>
            </NavLink>
          ))}
        </nav>
      </div>

      <div className="space-y-2 border-t border-line pt-4">
        {validRoles.length > 1 && (
          <Link
            to="/select-role"
            onClick={() => setSidebarOpen(false)}
            className="flex w-full items-center justify-center rounded-xl border border-line bg-white px-3 py-2 text-xs font-bold text-ink transition hover:bg-subtle"
          >
            Switch workspace
          </Link>
        )}
        <button
          type="button"
          onClick={handleLogout}
          className="flex w-full items-center justify-center rounded-xl border border-line bg-white px-3 py-2 text-xs font-bold text-live transition hover:bg-[#FDECEA]"
        >
          Log out
        </button>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-paper text-body">
      {/* Desktop persistent sidebar */}
      <aside className="hidden w-[260px] shrink-0 border-r border-line bg-white lg:sticky lg:top-0 lg:block lg:h-screen">
        {sidebarContent}
      </aside>

      {/* Mobile/tablet slide-over sidebar */}
      {sidebarOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-ink/35 backdrop-blur-xs"
            onClick={() => setSidebarOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative z-10 h-full w-[270px] border-r border-line bg-white shadow-menu">
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Main content shell */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 border-b border-line bg-white/85 px-4 py-3 backdrop-blur-xl sm:px-7">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setSidebarOpen(true)}
                aria-label="Open navigation"
                className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-line bg-white text-ink hover:bg-subtle lg:hidden"
              >
                <svg viewBox="0 0 24 24" className="h-5 w-5 stroke-current" fill="none" strokeWidth="2.2" strokeLinecap="round">
                  <path d="M4 7h16M4 12h16M4 17h10" />
                </svg>
              </button>
              <div className="flex items-center gap-2.5">
                <span className="chip">Cricket Coordinator</span>
                <span className="hidden text-sm font-medium text-secondary sm:inline">
                  Sample preview data
                </span>
              </div>
            </div>

            <div className="flex items-center gap-3">
              <Link
                to="/coordinator/profile"
                className="flex items-center gap-2.5 rounded-full border border-line bg-white py-1 pl-1.5 pr-3 transition hover:bg-subtle"
              >
                <span className="flex h-7 w-7 items-center justify-center rounded-full bg-soft font-display text-xs font-extrabold text-primary">
                  {initials}
                </span>
                <span className="hidden text-sm font-semibold text-ink sm:inline">
                  {user?.fullName ?? "Coordinator"}
                </span>
              </Link>
            </div>
          </div>
        </header>

        <main className="mx-auto w-full max-w-[1140px] flex-1 px-4 py-7 sm:px-7">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
