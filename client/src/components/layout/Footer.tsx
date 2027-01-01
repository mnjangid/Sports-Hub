import { Link } from "react-router-dom";
import LogoMark from "./LogoMark";

const cols: [string, [string, string][]][] = [
  [
    "Product",
    [
      ["Live scores", "/live"],
      ["About SportsHub", "/about"],
      ["Contact Us", "/contact"],
    ],
  ],
  [
    "Account",
    [
      ["Log in", "/login"],
      ["Create account", "/register"],
      ["Watch live", "/live"],
    ],
  ],
];

export default function Footer() {
  return (
    <footer className="relative overflow-hidden">
      <img
        src="/images/black-stadiumimg.webp"
        alt=""
        aria-hidden="true"
        className="absolute inset-0 h-full w-full object-cover object-[center_bottom] [mask-image:linear-gradient(to_bottom,transparent_0,black_16%)]"
        loading="lazy"
      />
      <div className="wrap relative pt-[300px] max-md:pt-[190px]">
        <div className="grid grid-cols-[2fr_1fr_1fr] gap-12 pb-[48px] max-md:grid-cols-2 max-md:gap-x-6 max-md:gap-y-8 max-md:pb-[40px]">
          <div className="max-md:col-span-2">
            <span className="flex items-center gap-3">
              <LogoMark />
              <b className="font-display text-xl text-white mix-blend-difference">
                SportsHub
              </b>
            </span>
            <p className="mt-4 max-w-[320px] text-[15px] leading-relaxed text-white opacity-90 mix-blend-difference">
              University sports, organised. Live scores, fixtures, teams and
              records — cricket first, every sport after.
            </p>
          </div>
          {cols.map(([title, items]) => (
            <div key={title} className="text-white mix-blend-difference">
              <h4 className="mb-[14px] text-sm font-bold uppercase tracking-[.1em]">
                {title}
              </h4>
              {items.map(([label, to]) => (
                <Link
                  key={label}
                  to={to}
                  className="block py-1.5 text-[15px] opacity-90 transition-opacity hover:opacity-100"
                >
                  {label}
                </Link>
              ))}
            </div>
          ))}
        </div>
      </div>
    </footer>
  );
}