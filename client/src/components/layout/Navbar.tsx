import { Link, NavLink } from "react-router-dom";
import { BrandMark } from "../common/BrandMark";
import { useAppDispatch, useAppSelector } from "../../store/hooks";
import { closeMobileMenu, toggleMobileMenu } from "../../store/slices/uiSlice";

const navItems = [
  { label: "Home", to: "/" },
];

export function Navbar() {
  const mobileMenuOpen = useAppSelector((state) => state.ui.mobileMenuOpen);
  const dispatch = useAppDispatch();

  const handleToggleMobileMenu = () => {
    dispatch(toggleMobileMenu());
  };

  const handleCloseMobileMenu = () => {
    dispatch(closeMobileMenu());
  };

  return (
    <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur-xs">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
        <Link
          to="/"
          onClick={handleCloseMobileMenu}
          className="flex items-center gap-2.5 text-slate-900"
        >
          <BrandMark />
          <div className="flex flex-col">
            <span className="text-base font-bold tracking-tight leading-none">
              Sports-Hub
            </span>
            <span className="text-[11px] font-medium text-slate-500">
              University Sports Platform
            </span>
          </div>
        </Link>

        <nav className="hidden items-center gap-6 md:flex" aria-label="Primary">
          {navItems.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              className={({ isActive }) =>
                `text-sm font-medium transition-colors ${
                  isActive
                    ? "text-emerald-700"
                    : "text-slate-600 hover:text-slate-900"
                }`
              }
            >
              {item.label}
            </NavLink>
          ))}
          <a
            href="#upcoming-tournaments"
            className="text-sm font-medium text-slate-600 transition-colors hover:text-slate-900"
          >
            Tournaments
          </a>
        </nav>

        <button
          type="button"
          onClick={handleToggleMobileMenu}
          className="inline-flex items-center justify-center rounded-md border border-slate-200 p-2 text-slate-600 hover:bg-slate-100 hover:text-slate-900 md:hidden"
          aria-expanded={mobileMenuOpen}
          aria-label="Toggle navigation menu"
        >
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            className="h-5 w-5"
            aria-hidden="true"
          >
            {mobileMenuOpen ? (
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M6 18L18 6M6 6l12 12"
              />
            ) : (
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M4 6h16M4 12h16M4 18h16"
              />
            )}
          </svg>
        </button>
      </div>

      {mobileMenuOpen && (
        <div className="border-t border-slate-200 bg-white px-4 py-3 md:hidden">
          <nav className="flex flex-col gap-2" aria-label="Mobile">
            {navItems.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                onClick={handleCloseMobileMenu}
                className={({ isActive }) =>
                  `rounded-md px-3 py-2 text-sm font-medium ${
                    isActive
                      ? "bg-emerald-50 text-emerald-700"
                      : "text-slate-700 hover:bg-slate-100"
                  }`
                }
              >
                {item.label}
              </NavLink>
            ))}
            <a
              href="#upcoming-tournaments"
              onClick={handleCloseMobileMenu}
              className="rounded-md px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100"
            >
              Tournaments
            </a>
          </nav>
        </div>
      )}
    </header>
  );
}
