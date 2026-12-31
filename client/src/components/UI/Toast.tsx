import { useCallback, useEffect, useRef, useState } from "react";

export type ToastType = "success" | "error" | "info";

export interface ToastData {
  id: number;
  type: ToastType;
  title: string;
  description?: string;
}

const DURATION = 3600;

export function useToast() {
  const [toast, setToast] = useState<ToastData | null>(null);

  const showToast = useCallback(
    (type: ToastType, title: string, description?: string) => {
      setToast({ id: Date.now(), type, title, description });
    },
    [],
  );

  const dismiss = useCallback(() => setToast(null), []);

  return { toast, showToast, dismiss };
}

const ringStyles: Record<ToastType, string> = {
  success: "bg-primary",
  error: "bg-live",
  info: "bg-primary",
};

export default function Toast({
  toast,
  onDismiss,
}: {
  toast: ToastData | null;
  onDismiss: () => void;
}) {
  const [visible, setVisible] = useState(false);
  const timers = useRef<number[]>([]);

  useEffect(() => {
    timers.current.forEach(clearTimeout);
    timers.current = [];
    if (!toast) {
      setVisible(false);
      return;
    }
    const enter = window.setTimeout(() => setVisible(true), 20);
    const leave = window.setTimeout(() => setVisible(false), DURATION);
    const remove = window.setTimeout(onDismiss, DURATION + 400);
    timers.current = [enter, leave, remove];
    return () => timers.current.forEach(clearTimeout);
  }, [toast, onDismiss]);

  if (!toast) return null;

  return (
    <div className="pointer-events-none fixed bottom-6 right-6 z-[80] flex justify-end max-md:bottom-24 max-md:left-4 max-md:right-4">
      <div
        role="status"
        className={`pointer-events-auto w-full max-w-[400px] rounded-2xl bg-night px-4 py-3.5 shadow-menu transition-all duration-[450ms] ease-[cubic-bezier(.21,1.02,.73,1)] ${
          visible
            ? "translate-x-0 scale-100 opacity-100"
            : "translate-x-16 scale-[.96] opacity-0"
        }`}
      >
        <div className="flex items-center gap-3">
          <span
            className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${ringStyles[toast.type]}`}
          >
            {toast.type === "error" ? (
              <svg viewBox="0 0 24 24" className="h-5 w-5 stroke-white" fill="none" strokeWidth="2.6" strokeLinecap="round">
                <path d="M6 6l12 12M18 6L6 18" />
              </svg>
            ) : (
              <svg viewBox="0 0 24 24" className="h-5 w-5 stroke-white" fill="none" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round">
                <path
                  d="M4.5 12.5l5 5L19.5 7"
                  strokeDasharray="24"
                  strokeDashoffset={visible ? 0 : 24}
                  style={{ transition: "stroke-dashoffset .5s ease .15s" }}
                />
              </svg>
            )}
          </span>
          <div className="min-w-0 flex-1">
            <p className="font-display text-[15px] font-extrabold leading-tight text-white">
              {toast.title}
            </p>
            {toast.description && (
              <p className="mt-0.5 text-[13px] leading-snug text-night-body">
                {toast.description}
              </p>
            )}
          </div>
          <button
            type="button"
            aria-label="Dismiss"
            onClick={onDismiss}
            className="shrink-0 rounded-full p-1 text-night-muted transition hover:bg-white/10 hover:text-white"
          >
            <svg viewBox="0 0 24 24" className="h-4 w-4 stroke-current" fill="none" strokeWidth="2.4" strokeLinecap="round">
              <path d="M6 6l12 12M18 6L6 18" />
            </svg>
          </button>
        </div>
      </div>
    </div>
  );
}