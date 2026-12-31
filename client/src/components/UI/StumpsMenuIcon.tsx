interface StumpsMenuIconProps {
  open?: boolean;
  className?: string;
}

export default function StumpsMenuIcon({
  open = false,
  className = "h-5 w-5",
}: StumpsMenuIconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      className={`stumps-icon ${open ? "stumps-open" : ""} ${className}`}
      fill="none"
      stroke="currentColor"
      strokeWidth="2.2"
      strokeLinecap="round"
      aria-hidden="true"
    >
      <path className="stumps-bails" d="M5.5 4.5h4M14.5 4.5h4" />
      <path className="stump stump-left" d="M7 8v12" />
      <path className="stump stump-middle" d="M12 8v12" />
      <path className="stump stump-right" d="M17 8v12" />
    </svg>
  );
}