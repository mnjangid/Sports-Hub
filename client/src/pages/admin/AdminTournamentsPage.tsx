import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  createAdminTournament,
  deleteTournament,
  fetchAdminSports,
  fetchAdminTournaments,
  getAdminApiError,
  updateTournament,
  type AdminTournament,
  type TournamentFormat,
  type UpdateTournamentPayload,
} from "../../services/adminService";
import { useAppSelector } from "../../store/hooks";
import DatePicker from "../../components/UI/DatePicker";
import PremiumSelect from "../../components/UI/PremiumSelect";
import Toast, { useToast } from "../../components/UI/Toast";

const FORMAT_OPTIONS: { value: TournamentFormat; label: string }[] = [
  { value: "CUSTOM", label: "Custom" },
  { value: "LEAGUE", label: "League" },
  { value: "KNOCKOUT", label: "Knockout" },
  { value: "GROUP_STAGE", label: "Group Stage" },
  { value: "LEAGUE_AND_KNOCKOUT", label: "League & Knockout" },
];

type Draft = {
  name: string;
  description: string;
  format: TournamentFormat;
  startDate: string;
  endDate: string;
  sportIds: string[];
};

const EMPTY: Draft = { name: "", description: "", format: "CUSTOM", startDate: "", endDate: "", sportIds: [] };

const toDay = (iso: string | null) => (iso ? iso.slice(0, 10) : "");
const toStartIso = (d: string) => new Date(`${d}T00:00:00.000Z`).toISOString();
const toEndIso = (d: string) => new Date(`${d}T23:59:59.000Z`).toISOString();
const label = (s: string) => s.charAt(0) + s.slice(1).toLowerCase().replaceAll("_", " ");

const formatDate = (iso: string | null) =>
  iso
    ? new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })
    : "TBD";

const sameSet = (a: string[], b: string[]) => a.length === b.length && b.every((x) => a.includes(x));

function validate(d: Draft) {
  if (!d.name.trim()) return "Tournament name is required.";
  if (d.sportIds.length === 0) return "Select at least one sport for the tournament.";
  if (d.startDate && d.endDate && d.endDate < d.startDate) return "End date cannot be earlier than start date.";
  return null;
}

const ERROR_BOX = "rounded-xl border border-live/20 bg-[#FDECEA] px-4 py-3 text-sm font-semibold text-live";
const FOCUS = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary";

const ICON = {
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 2,
  strokeLinecap: "round",
  strokeLinejoin: "round",
  "aria-hidden": true,
} as const;

function PencilIcon() {
  return (
    <svg {...ICON} className="h-4 w-4">
      <path d="M17 3a2.8 2.8 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z" />
      <path d="m15 5 4 4" />
    </svg>
  );
}

function TrashIcon() {
  return (
    <svg {...ICON} className="h-4 w-4">
      <path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6M10 11v6M14 11v6" />
    </svg>
  );
}

/** Centred dialog over a blurred page, on every screen size. */
function Sheet({ title, onClose, wide, children }: {
  title: string;
  onClose: () => void;
  wide?: boolean;
  children: ReactNode;
}) {
  const panel = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  close.current = onClose;

  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    const overflow = document.body.style.overflow;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !e.defaultPrevented) close.current();
    };
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKey);
    panel.current?.focus();
    return () => {
      document.body.style.overflow = overflow;
      window.removeEventListener("keydown", onKey);
      previous?.focus();
    };
  }, []);

  return createPortal(
    <div
      data-lenis-prevent
      className="fixed inset-0 z-50 overflow-y-auto overscroll-contain bg-ink/40 backdrop-blur-md [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
    >
      <div
        className="flex min-h-full items-center justify-center p-3 sm:p-6"
        onMouseDown={(e) => e.target === e.currentTarget && close.current()}
      >
      <div
        ref={panel}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className={`sheet w-full rounded-3xl bg-white shadow-menu outline-none ${
          wide ? "max-w-[720px]" : "max-w-[440px]"
        }`}
      >
        <div className="flex items-center justify-between gap-3 border-b border-line px-5 py-4">
          <h2 className="min-w-0 break-words font-display text-xl font-extrabold text-ink">{title}</h2>
          <button type="button" onClick={onClose} aria-label="Close" className={`h-10 w-10 shrink-0 cursor-pointer rounded-full text-2xl text-secondary hover:bg-subtle ${FOCUS}`}>
            ×
          </button>
        </div>
        {children}
      </div>
      </div>
    </div>,
    document.body,
  );
}

export default function AdminTournamentsPage() {
  const queryClient = useQueryClient();
  const { user } = useAppSelector((state) => state.auth);
  const universityId = user?.universityId ?? "";
  const { toast, showToast, dismiss } = useToast();

  const [mode, setMode] = useState<"create" | "edit" | null>(null);
  const [createDraft, setCreateDraft] = useState<Draft>(EMPTY);
  const [editDraft, setEditDraft] = useState<Draft>(EMPTY);
  const [editing, setEditing] = useState<AdminTournament | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<AdminTournament | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [search, setSearch] = useState("");

  const tournamentsQuery = useQuery({
    queryKey: ["admin-tournaments", universityId],
    queryFn: () => fetchAdminTournaments(universityId),
    enabled: Boolean(universityId),
  });
  const sportsQuery = useQuery({
    queryKey: ["admin-sports", universityId],
    queryFn: () => fetchAdminSports(universityId),
    enabled: Boolean(universityId),
  });
  const refresh = () => queryClient.invalidateQueries({ queryKey: ["admin-tournaments", universityId] });

  const createMutation = useMutation({
    mutationFn: createAdminTournament,
    onSuccess: (created) => {
      showToast("success", "Tournament created", `"${created.name}" is now live for your university.`);
      setCreateDraft(EMPTY);
      setMode(null);
      refresh();
    },
    onError: (err) => setFormError(getAdminApiError(err, "Could not create tournament.")),
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: UpdateTournamentPayload }) => updateTournament(id, payload),
    onSuccess: (updated) => {
      showToast("success", "Tournament updated", `"${updated.name}" changes saved.`);
      setMode(null);
      refresh();
    },
    onError: (err) => setFormError(getAdminApiError(err, "Could not update tournament.")),
  });

  const deleteMutation = useMutation({
    mutationFn: deleteTournament,
    onSuccess: (deleted) => {
      showToast("success", "Tournament deleted", `"${deleted.name}" has been removed.`);
      setDeleting(null);
      refresh();
    },
    onError: (err) => setDeleteError(getAdminApiError(err, "Could not delete tournament.")),
  });

  const saving = createMutation.isPending || updateMutation.isPending;
  const draft = mode === "edit" ? editDraft : createDraft;
  const set = (patch: Partial<Draft>) => {
    (mode === "edit" ? setEditDraft : setCreateDraft)((prev) => ({ ...prev, ...patch }));
    setFormError(null);
  };

  const openCreate = () => {
    setFormError(null);
    setMode("create");
  };

  const openEdit = (t: AdminTournament) => {
    setFormError(null);
    setEditing(t);
    setEditDraft({
      name: t.name,
      description: t.description ?? "",
      format: t.format,
      startDate: toDay(t.startDate),
      endDate: toDay(t.endDate),
      sportIds: t.tournamentSports.map((ts) => ts.sportId),
    });
    setMode("edit");
  };

  const closeForm = () => {
    if (!saving) setMode(null);
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (saving) return;
    const problem = validate(draft);
    setFormError(problem);
    if (problem) return;

    const { format, startDate, endDate, sportIds } = draft;
    const name = draft.name.trim();
    const description = draft.description.trim();

    if (mode === "create") {
      createMutation.mutate({
        name,
        format,
        sportIds,
        ...(description ? { description } : {}),
        ...(startDate ? { startDate: toStartIso(startDate) } : {}),
        ...(endDate ? { endDate: toEndIso(endDate) } : {}),
      });
      return;
    }

    if (!editing) return;
    const payload: UpdateTournamentPayload = {};
    if (name !== editing.name) payload.name = name;
    if (description !== (editing.description ?? "")) payload.description = description || null;
    if (format !== editing.format) payload.format = format;
    if (startDate !== toDay(editing.startDate)) payload.startDate = startDate ? toStartIso(startDate) : null;
    if (endDate !== toDay(editing.endDate)) payload.endDate = endDate ? toEndIso(endDate) : null;
    if (!sameSet(sportIds, editing.tournamentSports.map((ts) => ts.sportId))) payload.sportIds = sportIds;

    if (Object.keys(payload).length === 0) {
      setFormError("No changes detected.");
      return;
    }
    updateMutation.mutate({ id: editing.id, payload });
  };

  const sports = sportsQuery.data ?? [];
  const tournaments = tournamentsQuery.data ?? [];
  const visible = tournaments.filter((t) => t.name.toLowerCase().includes(search.trim().toLowerCase()));

  return (
    <div className="space-y-6 pb-[env(safe-area-inset-bottom)]">
      <style>{`
        @media (prefers-reduced-motion: no-preference) {
          .sheet { animation: sheet-in .22s cubic-bezier(.2,.8,.2,1); }
        }
        @keyframes sheet-in { from { transform: translateY(12px) scale(.97); opacity: 0; } }
      `}</style>

      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-display text-[clamp(26px,4vw,34px)] font-extrabold tracking-tight text-ink">Tournaments</h1>
          <p className="mt-1 text-secondary">Run multi-sport events across your university.</p>
        </div>
        <button type="button" onClick={openCreate} className={`btn btn-primary min-h-11 w-full sm:w-auto ${FOCUS}`}>
          New tournament
        </button>
      </header>

      {tournaments.length > 0 && (
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search tournaments"
            aria-label="Search tournaments"
            className="input !text-base sm:max-w-xs"
          />
          <p className="text-sm text-secondary">{visible.length} of {tournaments.length} tournaments</p>
        </div>
      )}

      {tournamentsQuery.isLoading ? (
        <div role="status" aria-label="Loading tournaments" className="grid gap-4 md:grid-cols-2 2xl:grid-cols-3">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-44 rounded-2xl bg-subtle motion-safe:animate-pulse" />
          ))}
        </div>
      ) : tournamentsQuery.isError ? (
        <div role="alert" className={ERROR_BOX}>
          {getAdminApiError(tournamentsQuery.error, "Unable to load tournaments.")}
          <button type="button" onClick={() => tournamentsQuery.refetch()} className="ml-3 cursor-pointer underline">Try again</button>
        </div>
      ) : visible.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-line bg-white px-5 py-14 text-center">
          <p className="font-display text-lg font-bold text-ink">
            {tournaments.length ? "No matching tournaments" : "No tournaments yet"}
          </p>
          <p className="mt-1 text-sm text-secondary">
            {tournaments.length ? "Try a different name." : "Create your university's first tournament to get started."}
          </p>
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 2xl:grid-cols-3">
          {visible.map((t) => (
            <article key={t.id} className="flex min-w-0 flex-col rounded-2xl bg-white p-5">
              <div className="flex items-start justify-between gap-3">
                <h3 className="min-w-0 break-words font-display text-lg font-extrabold text-ink">{t.name}</h3>
                <span className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-bold ${t.status === "IN_PROGRESS" ? "bg-[#FDECEA] text-live" : "bg-soft text-primary"}`}>
                  {label(t.status)}
                </span>
              </div>
              <p className="mt-1 text-sm text-secondary">{label(t.format)}</p>
              {t.description && <p className="mt-3 line-clamp-2 text-sm text-body">{t.description}</p>}

              <dl className="mt-4 grid grid-cols-2 gap-3 rounded-xl bg-subtle px-4 py-3 text-sm">
                <div><dt className="text-xs text-secondary">Starts</dt><dd className="font-bold text-ink">{formatDate(t.startDate)}</dd></div>
                <div><dt className="text-xs text-secondary">Ends</dt><dd className="font-bold text-ink">{formatDate(t.endDate)}</dd></div>
              </dl>

              <div className="mt-3 flex flex-wrap gap-1.5">
                {t.tournamentSports.map((ts) => <span key={ts.id} className="chip">{ts.sport.name}</span>)}
              </div>

              <div className="mt-auto flex gap-2 pt-5">
                <button type="button" onClick={() => openEdit(t)} className={`btn btn-outline group flex min-h-11 flex-1 items-center justify-center gap-2 !text-sm ${FOCUS}`}>
                  <PencilIcon />
                  Edit
                </button>
                <button
                  type="button"
                  onClick={() => { setDeleteError(null); setDeleting(t); }}
                  className={`group flex min-h-11 cursor-pointer items-center gap-2 rounded-xl border border-line px-4 text-sm font-bold text-secondary transition hover:border-live/40 hover:bg-[#FDECEA] hover:text-live ${FOCUS}`}
                >
                  <TrashIcon />
                  Delete
                </button>
              </div>
            </article>
          ))}
        </div>
      )}

      {mode && (
        <Sheet wide title={mode === "edit" ? "Edit tournament" : "New tournament"} onClose={closeForm}>
          <form onSubmit={handleSubmit} noValidate>
            <div className="space-y-4 p-5 sm:px-6 max-sm:[&_.input]:!text-base">
              <div>
                <label htmlFor="tourn-name" className="label">Tournament name *</label>
                <input id="tourn-name" className="input" value={draft.name} disabled={saving} placeholder="e.g. Annual Inter-Department Sports Fest" onChange={(e) => set({ name: e.target.value })} />
              </div>
              <div className="grid gap-3 sm:grid-cols-3">
                <div>
                  <label htmlFor="tourn-format" className="label">Format</label>
                  <PremiumSelect id="tourn-format" value={draft.format} placeholder="Select format" options={FORMAT_OPTIONS} disabled={saving} onChange={(v) => set({ format: v as TournamentFormat })} />
                </div>
                <div>
                  <label htmlFor="tourn-start" className="label">Start date</label>
                  <DatePicker id="tourn-start" value={draft.startDate} onChange={(v) => set({ startDate: v })} />
                </div>
                <div>
                  <label htmlFor="tourn-end" className="label">End date</label>
                  <DatePicker id="tourn-end" value={draft.endDate} onChange={(v) => set({ endDate: v })} />
                </div>
              </div>
              <div>
                <label htmlFor="tourn-desc" className="label">Description</label>
                <textarea id="tourn-desc" rows={2} className="input resize-none" value={draft.description} disabled={saving} placeholder="Optional overview" onChange={(e) => set({ description: e.target.value })} />
              </div>
              <fieldset disabled={saving}>
                <legend className="label">Sports * ({draft.sportIds.length} selected)</legend>
                {sportsQuery.isLoading ? (
                  <p className="text-sm text-secondary">Loading sports…</p>
                ) : sportsQuery.isError ? (
                  <p role="alert" className={ERROR_BOX}>{getAdminApiError(sportsQuery.error, "Unable to load sports.")}</p>
                ) : sports.length === 0 ? (
                  <p className="text-sm text-secondary">No active sports found for your university.</p>
                ) : (
                  <div className="flex flex-wrap gap-2">
                    {sports.map((sport) => {
                      const checked = draft.sportIds.includes(sport.id);
                      return (
                        <button
                          key={sport.id}
                          type="button"
                          aria-pressed={checked}
                          onClick={() => set({ sportIds: checked ? draft.sportIds.filter((id) => id !== sport.id) : [...draft.sportIds, sport.id] })}
                          className={`min-h-11 cursor-pointer rounded-full border px-4 text-sm font-semibold transition ${FOCUS} ${checked ? "border-primary bg-soft text-primary" : "border-line text-ink hover:bg-subtle"}`}
                        >
                          {checked && "✓ "}{sport.name}
                        </button>
                      );
                    })}
                  </div>
                )}
              </fieldset>
            </div>

            <div className="border-t border-line p-4 sm:px-6">
              {formError && <div role="alert" className={`mb-3 ${ERROR_BOX}`}>{formError}</div>}
              <div className="flex justify-end gap-2">
                <button type="button" onClick={closeForm} disabled={saving} className="btn btn-outline min-h-11">Cancel</button>
                <button type="submit" disabled={saving || sports.length === 0} className="btn btn-primary min-h-11 max-sm:flex-1 disabled:opacity-65">
                  {saving ? "Saving…" : mode === "edit" ? "Save changes" : "Create tournament"}
                </button>
              </div>
            </div>
          </form>
        </Sheet>
      )}

      {deleting && (
        <Sheet title={`Delete “${deleting.name}”?`} onClose={() => !deleteMutation.isPending && setDeleting(null)}>
          <div className="p-5">
            <p className="text-sm leading-relaxed text-secondary">
              This can't be undone. Tournaments that are in progress or have teams, matches, or notices cannot be deleted.
            </p>
            {deleteError && <div role="alert" className={`mt-4 ${ERROR_BOX}`}>{deleteError}</div>}
            <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <button type="button" onClick={() => setDeleting(null)} disabled={deleteMutation.isPending} className="btn btn-outline min-h-11">Cancel</button>
              <button type="button" onClick={() => deleteMutation.mutate(deleting.id)} disabled={deleteMutation.isPending} className="btn min-h-11 !bg-live !text-white disabled:opacity-65">
                {deleteMutation.isPending ? "Deleting…" : "Delete tournament"}
              </button>
            </div>
          </div>
        </Sheet>
      )}

      <Toast toast={toast} onDismiss={dismiss} />
    </div>
  );
}