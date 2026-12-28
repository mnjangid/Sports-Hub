import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { getValidRoles, ROLE_META } from "../../lib/roles";
import { useAppDispatch, useAppSelector } from "../../store/hooks";
import { setActiveRole } from "../../store/slices/authSlice";
import type { UserRoleName } from "../../types/auth";

// Small in-place switcher: options open above the button, no extra page.
export default function WorkspaceSwitch({
  currentRole,
  className = "",
}: {
  currentRole: UserRoleName;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const navigate = useNavigate();
  const dispatch = useAppDispatch();
  const user = useAppSelector((state) => state.auth.user);
  const otherRoles = getValidRoles(user?.roles).filter(
    (role) => role !== currentRole,
  );

  if (otherRoles.length === 0) return null;

  const switchTo = (role: UserRoleName) => {
    dispatch(setActiveRole(role));
    setOpen(false);
    navigate(ROLE_META[role].route);
  };

  return (
    <div className={`relative ${className}`}>
      {open && (
        <div className="absolute bottom-full left-0 right-0 z-20 mb-2 overflow-hidden rounded-xl border border-line bg-white shadow-menu">
          {otherRoles.map((role) => (
            <button
              key={role}
              type="button"
              onClick={() => switchTo(role)}
              className="flex w-full items-center justify-between px-3.5 py-2.5 text-left text-[13.5px] font-bold text-ink transition hover:bg-soft hover:text-primary"
            >
              {ROLE_META[role].label}
              <span aria-hidden>→</span>
            </button>
          ))}
        </div>
      )}
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-line bg-white px-3 py-2 text-xs font-bold text-ink transition hover:bg-subtle cursor-pointer"
      >
        Switch workspace
        <svg
            viewBox="0 0 24 24"
            aria-hidden
            className={`h-[18px] w-[18px] stroke-current transition-transform duration-500 ease-[cubic-bezier(.45,0,.2,1)] ${open ? "rotate-180" : ""}`}
            fill="none"
            strokeWidth="2.4"
            strokeLinecap="round"
            strokeLinejoin="round"
            >
            <path d="M4.5 8.5A8 8 0 0 1 18 5.6" />
            <path d="M18.5 2.8v3.4h-3.4" />
            <path d="M19.5 15.5A8 8 0 0 1 6 18.4" />
            <path d="M5.5 21.2v-3.4h3.4" />
        </svg>
      </button>
    </div>
  );
}