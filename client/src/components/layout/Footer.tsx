import { Link } from "react-router-dom";
import LogoMark from "./LogoMark";

const cols: [string, [string, string][]][] = [
  ["Product", [["Live scores", "/live"], ["Roles", "/#roles"], ["How it works", "/#journey"], ["Every sport", "/#collage"]]],
  ["Roles", [["Viewer", "/#roles"], ["Player", "/#roles"], ["Coordinator", "/#roles"], ["Admin", "/#roles"]]],
  ["Account", [["Log in", "/login"], ["Create account", "/register"], ["Watch live", "/live"]]],
];

export default function Footer() {
  return (
    <footer className="bg-black pt-[72px] text-night-text">
      <div className="wrap">
        <div className="grid grid-cols-[2fr_1fr_1fr_1fr] gap-12 pb-[52px] max-md:grid-cols-2 max-sm:grid-cols-1">
          <div>
            <span className="flex items-center gap-3">
              {/* <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-primary to-deep font-display text-lg font-extrabold text-white">S</span> */}
              <LogoMark />
              <b className="font-display text-xl text-white">SportsHub</b>
            </span>
            <p className="mt-4 max-w-[320px] text-[15px] leading-relaxed">
              University sports, organised. Live scores, fixtures, teams and records — cricket first, every sport after.
            </p>
          </div>
          {cols.map(([title, items]) => (
            <div key={title}>
              <h4 className="mb-[18px] text-sm font-bold uppercase tracking-[.1em] text-white">{title}</h4>
              {items.map(([label, to]) => (
                <Link key={label} to={to} className="block py-1.5 text-[15px] hover:text-white">{label}</Link>
              ))}
            </div>
          ))}
        </div>
        <div className="flex flex-wrap justify-between gap-4 border-t border-night-line py-6 text-sm text-night-muted">
          <span>© 2026 SportsHub. Built for campus sport.</span>
          <span>Made by Manmohan and surendra 😎</span>
        </div>
      </div>
    </footer>
  );
}
