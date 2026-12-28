import { useState } from "react";
import { Link, NavLink, useLocation } from "react-router-dom";
import { scrollToTarget } from "../../hooks/useLenis";
import LogoMark from "./LogoMark";

const links = [
  { label: "Live Scores", to: "/live" },
  { label: "Contact Us", to: "#" },
  { label: "About SportsHub", to: "/about" },
];

export default function Navbar() {
  const [open, setOpen] = useState(false);
  const { pathname } = useLocation();

  const go = (to: string) => (e: React.MouseEvent) => {
    setOpen(false);
    if (to.startsWith("/#") && pathname === "/") {
      e.preventDefault();
      scrollToTarget(to.slice(1));
    }
  };

  return (
    <header className="fixed inset-x-0 top-0 z-50">
      <div className="mx-auto mt-3 flex max-md:mx-3 max-w-[1200px] items-center justify-between gap-4 rounded-2xl border border-line/70 bg-white/80 px-4 py-3 shadow-nav backdrop-blur-xl max-md:relative max-md:h-[58px] max-md:justify-center">
        <button
          aria-label="Open menu" aria-expanded={open}
          onClick={() => setOpen(!open)}
          className="hidden h-11 w-11 max-md:h-10 max-md:w-10 items-center justify-center rounded-xl border border-line bg-white max-md:absolute max-md:left-3 max-md:flex"
        >
          <svg viewBox="0 0 24 24" className="h-5 w-5 stroke-ink" fill="none" strokeWidth="2.2" strokeLinecap="round">
            <path d="M4 7h16M4 12h16M4 17h10" />
          </svg>
        </button>

        <Link to="/" className="flex items-center gap-2.5 max-md:absolute max-md:left-1/2 max-md:-translate-x-1/2">
          <LogoMark />
          <span className="font-display text-xl font-extrabold text-ink">SportsHub</span>
        </Link>

        <nav className="flex items-center gap-1 rounded-full bg-subtle p-1 max-md:hidden">
          {links.map((l) => (
            <NavLink key={l.label} to={l.to} onClick={go(l.to)}
              className={({ isActive }) =>
                `rounded-full px-4 py-2 text-[15px] font-semibold transition-all duration-300 hover:bg-white hover:shadow-[0_2px_10px_rgba(21,94,239,.16)] ${
                  isActive && l.to.startsWith("/") && l.to !== "/"
                    ? "bg-white text-primary shadow"
                    : "text-body"}`}>
              {l.label}
            </NavLink>
          ))}
        </nav>

        <div className="flex items-center gap-2 max-md:hidden">
          <Link to="/login" className="btn btn-ghost !px-4 !py-2.5">Log in</Link>
          <Link to="/register" className="btn btn-primary !px-4 !py-2.5">Get started</Link>
        </div>
      </div>

      {open && (
        <div className="absolute inset-x-3 top-[70px] rounded-2xl border border-line bg-white p-3 shadow-menu md:hidden">
          {links.map((l) => (
            <NavLink key={l.label} to={l.to} onClick={go(l.to)}
              className={({ isActive }) =>
                `block rounded-xl px-4 py-3 font-semibold transition-colors duration-300 hover:bg-soft hover:text-primary ${
                  isActive && l.to.startsWith("/") && l.to !== "/"
                    ? "bg-soft text-primary"
                    : "text-ink"}`}>
              {l.label}
            </NavLink>
          ))}
          <div className="mt-2 flex gap-2 border-t border-line pt-3">
            <Link to="/login" onClick={() => setOpen(false)} className="btn btn-ghost flex-1 border !border-line">Log in</Link>
            <Link to="/register" onClick={() => setOpen(false)} className="btn btn-primary flex-1">Get started</Link>
          </div>
        </div>
      )}
    </header>
  );
}