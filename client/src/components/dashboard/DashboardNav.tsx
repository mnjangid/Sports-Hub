import { useState } from "react";
import { Link, NavLink } from "react-router-dom";
import LogoMark from "../layout/LogoMark";

const links = [
  { label: "Home", to: "/student", icon: <><path d="M3 11l9-8 9 8" /><path d="M5 10v10h14V10" /></> },
  { label: "Live Scores", to: "/student/live", icon: <><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 3" /></> },
  { label: "Tournaments", to: "/student/tournaments", icon: <><path d="M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0z" /><path d="M7 6H4a2 2 0 0 0 2 4h1M17 6h3a2 2 0 0 1-2 4h-1" /></> },
  { label: "My Team", to: "/student/team", icon: <><circle cx="9" cy="8" r="3.5" /><path d="M2.5 20c.8-3.4 3.4-5 6.5-5s5.7 1.6 6.5 5" /><path d="M16 5.5a3.5 3.5 0 0 1 0 6M18.5 15.4c1.6.7 2.7 2.2 3 4.6" /></> },
  { label: "Notices", to: "/student/notices", icon: <><path d="M18 8a6 6 0 1 0-12 0c0 7-3 8-3 8h18s-3-1-3-8" /><path d="M10.3 21a2 2 0 0 0 3.4 0" /></> },
];

function Icon({ children, className }: { children: React.ReactNode; className: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      {children}
    </svg>
  );
}

export default function DashboardNav() {
  const [playKey, setPlayKey] = useState("");
  const profileIcon = (
    <>
      <circle cx="12" cy="8" r="4" />
      <path d="M4 21c.9-3.8 4-5.5 8-5.5s7.1 1.7 8 5.5" />
    </>
  );

  return (
    <>
      {/* Desktop: top glass navbar. Hidden on small screens. */}
      <header className="fixed inset-x-0 top-0 z-[60] px-[18px] pt-3 max-md:hidden">
        <div className="mx-auto flex max-w-[1180px] items-center gap-[18px] rounded-2xl border border-line bg-white/85 px-4 py-2.5 shadow-nav backdrop-blur-xl">
          <Link to="/student" className="flex items-center gap-2.5">
            <LogoMark />
            <b className="font-display text-[19px] text-ink">SportsHub</b>
          </Link>
          <nav className="dash-nav mx-auto flex gap-1 rounded-full bg-subtle p-1">
            {links.map((l) => (
              <NavLink
                key={l.label}
                to={l.to}
                end={l.to === "/student"}
                className={({ isActive }) =>
                  `flex items-center gap-[7px] rounded-full px-[15px] py-2 text-[14.5px] font-semibold transition-all duration-300 hover:bg-white hover:text-primary hover:shadow-[0_2px_10px_rgba(21,94,239,.16)] ${
                    isActive ? "bg-white text-primary shadow-[0_2px_10px_rgba(21,94,239,.16)]" : "text-body"
                  }`
                }
              >
                <Icon className="h-[18px] w-[18px] stroke-current">{l.icon}</Icon>
                {l.label}
              </NavLink>
            ))}
          </nav>
          <Link
            to="/student/profile"
            aria-label="Profile"
            title="Profile"
            className="dash-profile-btn flex h-[42px] w-[42px] shrink-0 items-center justify-center rounded-full border border-line bg-soft text-primary"
          >
            <Icon className="h-5 w-5 stroke-current">{profileIcon}</Icon>
          </Link>
        </div>
      </header>

      {/* Mobile: bottom nav, icons only. */}
      <nav className="dash-bottomnav fixed inset-x-3 bottom-3 z-[60] hidden justify-around rounded-[18px] border border-line bg-white/90 p-2 shadow-menu backdrop-blur-xl max-md:flex">
        {links.filter((l) => l.label !== "Notices").map((l) => (
          <NavLink
            key={l.label}
            to={l.to}
            aria-label={l.label}
            end={l.to === "/student"}
            onClick={() => setPlayKey(`${l.label}-${Date.now()}`)}
            className={({ isActive }) =>
              `flex items-center justify-center rounded-xl px-3.5 py-2.5 ${
                isActive ? "bg-soft text-primary" : "text-secondary"
              } ${playKey.startsWith(l.label) ? "play" : ""}`
            }
          >
            <Icon className="h-[22px] w-[22px] stroke-current">{l.icon}</Icon>
          </NavLink>
        ))}
        <NavLink
          to="/student/profile"
          aria-label="Profile"
          onClick={() => setPlayKey(`Profile-${Date.now()}`)}
          className={({ isActive }) =>
            `dash-profile-btn flex items-center justify-center rounded-xl px-3.5 py-2.5 ${
              isActive ? "bg-soft text-primary" : "text-secondary"
            } ${playKey.startsWith("Profile") ? "play" : ""}`
          }
        >
          <Icon className="h-[22px] w-[22px] stroke-current">{profileIcon}</Icon>
        </NavLink>
      </nav>
    </>
  );
}