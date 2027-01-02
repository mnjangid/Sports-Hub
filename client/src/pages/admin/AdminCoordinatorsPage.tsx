import { useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  assignSportCoordinator,
  deactivateCoordinatorAssignment,
  fetchAdminSports,
  fetchCoordinatorAssignments,
  getAdminApiError,
  searchUniversityStudents,
  type StudentSearchUser,
} from "../../services/adminService";
import { useAppSelector } from "../../store/hooks";
import Toast, { useToast } from "../../components/UI/Toast";

interface ProfileView {
  fullName: string;
  email: string;
  rollNumber?: string | null;
  department?: string | null;
  academicYear?: string | null;
  gender?: string | null;
  age?: number | null;
  phoneNumber?: string | null;
  profilePhotoUrl?: string | null;
  badge?: string;
}

const FOCUS = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary";
const ERROR_BOX = "rounded-xl bg-[#FDECEA] px-4 py-3 text-sm font-semibold text-live";
const ICON_BTN = `flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-xl px-4 text-sm font-bold transition-colors ${FOCUS}`;

const initials = (name: string) =>
  name.split(" ").map((w) => w[0]).slice(0, 2).join("").toUpperCase();

function Icon({ d }: { d: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden className="h-4 w-4 shrink-0" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d={d} />
    </svg>
  );
}
const USER = "M20 21a8 8 0 0 0-16 0M12 13a5 5 0 1 0 0-10 5 5 0 0 0 0 10Z";
const TRASH = "M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6M10 11v6M14 11v6";

function Avatar({ name, src }: { name: string; src?: string | null }) {
  return src ? (
    <img src={src} alt="" className="h-11 w-11 shrink-0 rounded-full object-cover" />
  ) : (
    <span aria-hidden className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-soft font-display text-sm font-extrabold text-primary">
      {initials(name)}
    </span>
  );
}

function Modal({ title, onClose, wide, children }: {
  title: string;
  onClose: () => void;
  wide?: boolean;
  children: ReactNode;
}) {
  const panel = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  close.current = onClose;

  useEffect(() => {
    const overflow = document.body.style.overflow;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && close.current();
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKey);
    panel.current?.focus();
    return () => {
      document.body.style.overflow = overflow;
      window.removeEventListener("keydown", onKey);
    };
  }, []);

  return createPortal(
    <div data-lenis-prevent className="fixed inset-0 z-50 overflow-y-auto overscroll-contain bg-ink/40 backdrop-blur-md [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
      <div className="flex min-h-full items-center justify-center p-3 sm:p-6" onMouseDown={(e) => e.target === e.currentTarget && close.current()}>
        <div ref={panel} tabIndex={-1} role="dialog" aria-modal="true" aria-label={title} className={`w-full rounded-3xl bg-white p-5 outline-none sm:p-6 ${wide ? "max-w-[680px]" : "max-w-[440px]"}`}>
          <div className="mb-4 flex items-center justify-between gap-3">
            <h2 className="font-display text-xl font-extrabold text-ink">{title}</h2>
            <button type="button" aria-label="Close" onClick={onClose} className={`h-10 w-10 shrink-0 cursor-pointer rounded-full text-2xl text-secondary hover:bg-subtle ${FOCUS}`}>×</button>
          </div>
          {children}
        </div>
      </div>
    </div>,
    document.body,
  );
}

export default function AdminCoordinatorsPage() {
  const queryClient = useQueryClient();
  const { user } = useAppSelector((state) => state.auth);
  const universityId = user?.universityId ?? "";
  const { toast, showToast, dismiss } = useToast();

  const [assigning, setAssigning] = useState(false);
  const [sportId, setSportId] = useState("");
  const [searchInput, setSearchInput] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [student, setStudent] = useState<StudentSearchUser | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [removingId, setRemovingId] = useState<string | null>(null);
  const [profile, setProfile] = useState<ProfileView | null>(null);
  const [filter, setFilter] = useState("");

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(searchInput.trim()), 300);
    return () => clearTimeout(timer);
  }, [searchInput]);

  const sportsQuery = useQuery({
    queryKey: ["admin-sports", universityId],
    queryFn: () => fetchAdminSports(universityId),
    enabled: Boolean(universityId),
  });
  const studentsQuery = useQuery({
    queryKey: ["admin-student-search", universityId, debouncedSearch],
    queryFn: () => searchUniversityStudents(debouncedSearch, 1, 10),
    enabled: Boolean(universityId) && assigning,
  });
  const assignmentsQuery = useQuery({
    queryKey: ["admin-coordinator-assignments", universityId],
    queryFn: fetchCoordinatorAssignments,
    enabled: Boolean(universityId),
  });
  const refresh = () =>
    queryClient.invalidateQueries({ queryKey: ["admin-coordinator-assignments", universityId] });

  const sports = sportsQuery.data ?? [];
  const students = studentsQuery.data ?? [];
  const assignments = assignmentsQuery.data ?? [];
  const sport = sports.find((s) => s.id === sportId);
  const removing = assignments.find((a) => a.id === removingId);
  const term = filter.trim().toLowerCase();
  const visible = assignments.filter((a) =>
    `${a.coordinator.fullName} ${a.coordinator.email} ${a.sport.name}`.toLowerCase().includes(term),
  );

  const assignMutation = useMutation({
    mutationFn: assignSportCoordinator,
    onSuccess: (assignment) => {
      const sportName = sports.find((s) => s.id === assignment.sportId)?.name ?? "selected sport";
      showToast("success", "Coordinator assigned", `${student?.fullName ?? "Selected student"} assigned as ${sportName} coordinator.`);
      setAssigning(false);
      refresh();
    },
    onError: (err) => showToast("error", "Couldn't assign coordinator", getAdminApiError(err, "Unable to assign coordinator.")),
  });

  const deactivateMutation = useMutation({
    mutationFn: deactivateCoordinatorAssignment,
    onSuccess: () => {
      showToast("success", "Coordinator removed", "Coordinator assignment deactivated.");
      setRemovingId(null);
      refresh();
    },
    onError: (err) => showToast("error", "Couldn't remove coordinator", getAdminApiError(err, "Unable to deactivate coordinator assignment.")),
  });

  const openAssign = () => {
    setSportId("");
    setSearchInput("");
    setDebouncedSearch("");
    setStudent(null);
    setConfirming(false);
    setAssigning(true);
  };

  return (
    <div className="space-y-6">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-display text-[clamp(26px,4vw,34px)] font-extrabold tracking-tight text-ink">Coordinators</h1>
          <p className="mt-1 text-secondary">Choose who runs each sport at your university.</p>
        </div>
        <button type="button" onClick={openAssign} className={`btn btn-primary min-h-11 w-full sm:w-auto ${FOCUS}`}>Assign coordinator</button>
      </header>

      {assignments.length > 0 && (
        <input type="search" value={filter} onChange={(e) => setFilter(e.target.value)} placeholder="Search by name, email or sport" aria-label="Search coordinators" className="input !text-base sm:max-w-sm" />
      )}

      {assignmentsQuery.isLoading ? (
        <div role="status" aria-label="Loading coordinators" className="grid gap-4 md:grid-cols-2 2xl:grid-cols-3">
          {[1, 2, 3, 4].map((i) => <div key={i} className="h-36 rounded-2xl bg-white motion-safe:animate-pulse" />)}
        </div>
      ) : assignmentsQuery.isError ? (
        <div role="alert" className={ERROR_BOX}>
          {getAdminApiError(assignmentsQuery.error, "Unable to load coordinator assignments.")}
          <button type="button" onClick={() => assignmentsQuery.refetch()} className="ml-3 cursor-pointer underline">Try again</button>
        </div>
      ) : visible.length === 0 ? (
        <div className="rounded-2xl bg-white px-5 py-14 text-center">
          <p className="font-display text-lg font-bold text-ink">{assignments.length ? "No matching coordinators" : "No active coordinators yet"}</p>
          <p className="mt-1 text-sm text-secondary">{assignments.length ? "Try another name or sport." : "Assign a student to manage a university sport."}</p>
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 2xl:grid-cols-3">
          {visible.map((a) => (
            <article key={a.id} className="min-w-0 rounded-2xl bg-white p-5">
              <div className="flex items-center gap-3">
                <Avatar name={a.coordinator.fullName} src={(a.coordinator as ProfileView).profilePhotoUrl} />
                <div className="min-w-0 flex-1">
                  <h3 className="truncate font-bold text-ink">{a.coordinator.fullName}</h3>
                  <p className="truncate text-sm text-secondary">{a.coordinator.email}</p>
                </div>
              </div>
              <span className="chip mt-4 inline-block">{a.sport.name}</span>
              <div className="mt-4 flex gap-2">
                <button type="button" onClick={() => setProfile({ ...a.coordinator, badge: `${a.sport.name} coordinator` })} className={`${ICON_BTN} flex-1 bg-subtle text-ink hover:text-primary`}>
                  <Icon d={USER} /> View profile
                </button>
                <button type="button" onClick={() => setRemovingId(a.id)} className={`${ICON_BTN} text-secondary hover:bg-[#FDECEA] hover:text-live`}>
                  <Icon d={TRASH} /> Remove
                </button>
              </div>
            </article>
          ))}
        </div>
      )}

      {assigning && !profile && (
        <Modal wide title={confirming ? "Confirm assignment" : "Assign coordinator"} onClose={() => !assignMutation.isPending && setAssigning(false)}>
          {confirming && sport && student ? (
            <>
              <div className="flex items-center gap-3 rounded-2xl bg-subtle p-4">
                <Avatar name={student.fullName} />
                <div className="min-w-0">
                  <p className="break-words font-bold text-ink">{student.fullName}</p>
                  <p className="break-all text-sm text-secondary">{student.email}</p>
                </div>
              </div>
              <p className="mt-4 text-sm text-secondary">
                This student will become the <strong className="text-ink">{sport.name}</strong> coordinator.
              </p>
              <div className="mt-6 flex justify-end gap-2">
                <button type="button" disabled={assignMutation.isPending} onClick={() => setConfirming(false)} className="btn btn-outline min-h-11">Back</button>
                <button type="button" disabled={assignMutation.isPending} onClick={() => assignMutation.mutate({ userId: student.id, sportId })} className="btn btn-primary min-h-11 max-sm:flex-1 disabled:opacity-65">
                  {assignMutation.isPending ? "Assigning…" : "Assign coordinator"}
                </button>
              </div>
            </>
          ) : (
            <>
              <p className="label">Sport *</p>
              {sportsQuery.isLoading ? (
                <p className="text-sm text-secondary">Loading sports…</p>
              ) : sportsQuery.isError ? (
                <p role="alert" className={ERROR_BOX}>{getAdminApiError(sportsQuery.error, "Unable to load sports.")}</p>
              ) : sports.length === 0 ? (
                <p className="text-sm text-secondary">No active sports found for your university.</p>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {sports.map((s) => (
                    <button key={s.id} type="button" aria-pressed={s.id === sportId} onClick={() => setSportId(s.id)} className={`min-h-11 cursor-pointer rounded-xl px-4 text-sm font-semibold ${FOCUS} ${s.id === sportId ? "bg-primary text-white" : "bg-subtle text-ink"}`}>
                      {s.name}
                    </button>
                  ))}
                </div>
              )}

              <label htmlFor="coord-search" className="label mt-5 block">Student *</label>
              <input id="coord-search" type="search" value={searchInput} onChange={(e) => { setSearchInput(e.target.value); setStudent(null); }} placeholder="Name, email or roll number" className="input !text-base" />

              <div className="mt-3 grid gap-2 sm:grid-cols-2">
                {studentsQuery.isLoading ? (
                  <p className="text-sm text-secondary">Searching students…</p>
                ) : studentsQuery.isError ? (
                  <p role="alert" className={ERROR_BOX}>{getAdminApiError(studentsQuery.error, "Unable to search students.")}</p>
                ) : students.length === 0 ? (
                  <p className="text-sm text-secondary">{debouncedSearch ? `No students matched "${debouncedSearch}".` : "No registered students found."}</p>
                ) : (
                  students.slice(0, 4).map((s) => (
                    <div key={s.id} className={`flex min-w-0 items-center gap-1 rounded-xl pr-1 ${student?.id === s.id ? "bg-soft ring-2 ring-primary" : "bg-subtle"}`}>
                      <button type="button" aria-pressed={student?.id === s.id} onClick={() => setStudent(s)} className={`min-w-0 flex-1 cursor-pointer rounded-xl px-3 py-2.5 text-left ${FOCUS}`}>
                        <span className="block truncate text-sm font-bold text-ink">{s.fullName}</span>
                        <span className="block truncate text-xs text-secondary">{s.rollNumber || s.email}</span>
                      </button>
                      <button type="button" aria-label={`View ${s.fullName}'s profile`} onClick={() => setProfile(s)} className={`${ICON_BTN} group/tip relative !px-3 text-secondary hover:text-primary`}>
                        <Icon d={USER} />
                        <span aria-hidden className="pointer-events-none absolute bottom-full right-0 z-10 mb-1 whitespace-nowrap rounded-lg bg-ink px-2.5 py-1 text-xs font-semibold text-white opacity-0 transition-opacity group-hover/tip:opacity-100 group-focus-visible/tip:opacity-100">
                          See profile
                        </span>
                      </button>
                    </div>
                  ))
                )}
              </div>
              {students.length > 4 && <p className="mt-2 text-xs text-secondary">Showing the first 4. Type more to narrow the results.</p>}

              <div className="mt-6 flex justify-end gap-2">
                <button type="button" onClick={() => setAssigning(false)} className="btn btn-outline min-h-11">Cancel</button>
                <button type="button" disabled={!sport || !student} onClick={() => setConfirming(true)} className="btn btn-primary min-h-11 max-sm:flex-1 disabled:cursor-not-allowed disabled:opacity-65">Review assignment</button>
              </div>
            </>
          )}
        </Modal>
      )}

      {removing && (
        <Modal title="Remove coordinator?" onClose={() => !deactivateMutation.isPending && setRemovingId(null)}>
          <p className="text-sm leading-relaxed text-secondary">
            <strong className="text-ink">{removing.coordinator.fullName}</strong> will lose coordinator access for {removing.sport.name}. Their account and student role stay.
          </p>
          <div className="mt-6 flex justify-end gap-2">
            <button type="button" disabled={deactivateMutation.isPending} onClick={() => setRemovingId(null)} className="btn btn-outline min-h-11">Cancel</button>
            <button type="button" disabled={deactivateMutation.isPending} onClick={() => deactivateMutation.mutate(removing.id)} className="btn min-h-11 !bg-live !text-white disabled:opacity-65">
              {deactivateMutation.isPending ? "Removing…" : "Remove coordinator"}
            </button>
          </div>
        </Modal>
      )}

      {profile && (
        <Modal title="Profile" onClose={() => setProfile(null)}>
          <div className="flex items-center gap-3">
            <Avatar name={profile.fullName} src={profile.profilePhotoUrl} />
            <div className="min-w-0">
              <p className="break-words font-bold text-ink">{profile.fullName}</p>
              <p className="break-all text-sm text-secondary">{profile.email}</p>
            </div>
          </div>
          {profile.badge && <span className="chip mt-3 inline-block">{profile.badge}</span>}
          <dl className="mt-5 grid grid-cols-2 gap-4 rounded-2xl bg-subtle p-4 text-sm">
            {[
              ["College ID", profile.rollNumber],
              ["Branch", profile.department],
              ["Year", profile.academicYear],
              ["Gender", profile.gender],
              ["Age", profile.age],
              ["Mobile", profile.phoneNumber],
            ].map(([term, value]) => (
              <div key={term} className="min-w-0">
                <dt className="text-xs text-secondary">{term}</dt>
                <dd className="break-words font-semibold text-ink">{value || "Not filled"}</dd>
              </div>
            ))}
          </dl>
        </Modal>
      )}

      {createPortal(
        <div className="relative z-[80]">
          <Toast toast={toast} onDismiss={dismiss} />
        </div>,
        document.body,
      )}
    </div>
  );
}