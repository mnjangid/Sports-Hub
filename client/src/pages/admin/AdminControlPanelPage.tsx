import { useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { useQuery } from "@tanstack/react-query";
import {
  getAdminApiError,
  searchUniversityStudents,
  type StudentSearchUser,
} from "../../services/adminService";
import { useAppSelector } from "../../store/hooks";
import Toast, { useToast } from "../../components/UI/Toast";

interface Notice {
  id: string;
  title: string;
  message: string;
  audience: string;
  createdAt: string;
}

const AUDIENCE_OPTIONS = [
  { value: "ALL", label: "Students + Coordinators" },
  { value: "STUDENTS", label: "Students only" },
  { value: "COORDINATORS", label: "Coordinators only" },
];
const EMPTY_NOTICE = { title: "", message: "", audience: "ALL" };
const PAGE_SIZE = 8;
const COLS = "lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1.2fr)_240px]";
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
const BELL = "M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9M10.3 21a1.94 1.94 0 0 0 3.4 0";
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

export default function AdminControlPanelPage() {
  const { user } = useAppSelector((state) => state.auth);
  const universityId = user?.universityId ?? "";
  const { toast, showToast, dismiss } = useToast();

  const [tab, setTab] = useState<"students" | "notices">("students");
  const [searchInput, setSearchInput] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [page, setPage] = useState(0);
  const [removedIds, setRemovedIds] = useState<string[]>([]);
  const [notifyTarget, setNotifyTarget] = useState<StudentSearchUser | null>(null);
  const [notifyMessage, setNotifyMessage] = useState("");
  const [deleteTarget, setDeleteTarget] = useState<StudentSearchUser | null>(null);
  const [noticeToDelete, setNoticeToDelete] = useState<Notice | null>(null);
  const [draft, setDraft] = useState(EMPTY_NOTICE);
  const [composing, setComposing] = useState(false);
  const [notices, setNotices] = useState<Notice[]>([
    {
      id: "sample-1",
      title: "Complete your profile",
      message: "Please fill your profile details properly before tournament registration closes.",
      audience: "ALL",
      createdAt: new Date().toISOString(),
    },
  ]);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
      setPage(0);
    }, 300);
    return () => clearTimeout(timer);
  }, [searchInput]);

  const studentsQuery = useQuery({
    queryKey: ["admin-control-students", universityId, debouncedSearch],
    queryFn: () => searchUniversityStudents(debouncedSearch, 1, 50),
    enabled: Boolean(universityId),
  });

  const students = (studentsQuery.data ?? []).filter((s) => !removedIds.includes(s.id));
  const pages = Math.max(1, Math.ceil(students.length / PAGE_SIZE));
  const current = Math.min(page, pages - 1);
  const shown = students.slice(current * PAGE_SIZE, (current + 1) * PAGE_SIZE);

  const deleteStudent = () => {
    if (!deleteTarget) return;
    // TODO backend: DELETE /users/:id
    setRemovedIds((prev) => [...prev, deleteTarget.id]);
    showToast("success", "Student deleted", `${deleteTarget.fullName} removed from the list.`);
    setDeleteTarget(null);
  };

  const sendNotification = () => {
    if (!notifyTarget || !notifyMessage.trim()) return;
    // TODO backend: POST /notifications { userId, message }
    showToast("success", "Notification sent", `Message sent to ${notifyTarget.fullName}.`);
    setNotifyTarget(null);
  };

  const publishNotice = () => {
    const title = draft.title.trim();
    const message = draft.message.trim();
    if (!title || !message) return;
    // TODO backend: POST /notices { title, message, audience }
    setNotices((prev) => [
      { id: crypto.randomUUID(), title, message, audience: draft.audience, createdAt: new Date().toISOString() },
      ...prev,
    ]);
    setDraft(EMPTY_NOTICE);
    setComposing(false);
    showToast("success", "Notice published", "It will appear in the Notices section.");
  };

  const deleteNotice = () => {
    if (!noticeToDelete) return;
    // TODO backend: DELETE /notices/:id
    setNotices((prev) => prev.filter((n) => n.id !== noticeToDelete.id));
    showToast("success", "Notice deleted", `"${noticeToDelete.title}" removed.`);
    setNoticeToDelete(null);
  };

  const deleteButton = `${ICON_BTN} text-secondary hover:bg-[#FDECEA] hover:text-live`;

  return (
    <div className="space-y-6">
      <header>
        <h1 className="font-display text-[clamp(26px,4vw,34px)] font-extrabold tracking-tight text-ink">Control panel</h1>
        <p className="mt-1 text-secondary">Manage students, send notifications and publish notices.</p>
      </header>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div role="group" aria-label="Section" className="grid grid-cols-2 gap-1 rounded-2xl bg-white p-1">
          {(["students", "notices"] as const).map((value) => (
            <button key={value} type="button" aria-pressed={tab === value} onClick={() => setTab(value)} className={`${ICON_BTN} capitalize ${tab === value ? "bg-primary text-white" : "text-secondary hover:bg-subtle"}`}>
              {value}
            </button>
          ))}
        </div>
        {tab === "students" ? (
          <input type="search" value={searchInput} onChange={(e) => setSearchInput(e.target.value)} placeholder="Search name, email or roll number" aria-label="Search students" className="input !text-base sm:max-w-sm" />
        ) : (
          <button type="button" onClick={() => setComposing(true)} className={`btn btn-primary min-h-11 ${FOCUS}`}>New notice</button>
        )}
      </div>

      {tab === "students" ? (
        studentsQuery.isLoading ? (
          <div role="status" aria-label="Loading students" className="h-64 rounded-2xl bg-white motion-safe:animate-pulse" />
        ) : studentsQuery.isError ? (
          <div role="alert" className={ERROR_BOX}>{getAdminApiError(studentsQuery.error, "Unable to load students.")}</div>
        ) : students.length === 0 ? (
          <p className="rounded-2xl bg-white px-5 py-14 text-center text-secondary">
            {debouncedSearch ? `No students matched "${debouncedSearch}".` : "No registered students found."}
          </p>
        ) : (
          <section className="rounded-2xl bg-white px-4 sm:px-6">
            <div aria-hidden className={`hidden py-3 text-xs font-bold text-secondary lg:grid ${COLS}`}>
              <span>Student</span><span>Roll number</span><span>Department and year</span><span />
            </div>
            <ul className="divide-y divide-line">
              {shown.map((s) => (
                <li key={s.id} className={`grid gap-3 py-4 lg:items-center ${COLS}`}>
                  <div className="flex min-w-0 items-center gap-3">
                    <Avatar name={s.fullName} src={s.profilePhotoUrl} />
                    <div className="min-w-0">
                      <p className="truncate text-sm font-bold text-ink">{s.fullName}</p>
                      <p className="truncate text-xs text-secondary">{s.email}</p>
                    </div>
                  </div>
                  <p className="truncate text-sm text-ink"><span className="text-secondary lg:hidden">Roll number: </span>{s.rollNumber || "Not filled"}</p>
                  <p className="truncate text-sm text-ink">{[s.department, s.academicYear].filter(Boolean).join(", ") || "Not filled"}</p>
                  <div className="flex gap-2 lg:justify-end">
                    <button type="button" onClick={() => { setNotifyTarget(s); setNotifyMessage(""); }} className={`${ICON_BTN} flex-1 bg-subtle text-ink hover:text-primary lg:flex-none`}>
                      <Icon d={BELL} /> Notify
                    </button>
                    <button type="button" onClick={() => setDeleteTarget(s)} className={deleteButton}>
                      <Icon d={TRASH} /> Delete
                    </button>
                  </div>
                </li>
              ))}
            </ul>
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line py-3">
              <p className="text-sm text-secondary">Page {current + 1} of {pages}, {students.length} students</p>
              <div className="flex gap-2">
                <button type="button" disabled={current === 0} onClick={() => setPage(current - 1)} className="btn btn-outline min-h-11 !text-sm disabled:opacity-50">Previous</button>
                <button type="button" disabled={current >= pages - 1} onClick={() => setPage(current + 1)} className="btn btn-outline min-h-11 !text-sm disabled:opacity-50">Next</button>
              </div>
            </div>
          </section>
        )
      ) : notices.length === 0 ? (
        <p className="rounded-2xl bg-white px-5 py-14 text-center text-secondary">No notices yet. Publish your first one with New notice.</p>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 2xl:grid-cols-3">
          {notices.map((n) => (
            <article key={n.id} className="flex min-w-0 flex-col rounded-2xl bg-white p-5">
              <h2 className="break-words font-display text-lg font-extrabold text-ink">{n.title}</h2>
              <p className="mt-1 text-xs text-secondary">{new Date(n.createdAt).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}</p>
              <p className="mt-3 whitespace-pre-line break-words text-sm text-body">{n.message}</p>
              <div className="mt-auto flex flex-wrap items-center justify-between gap-2 pt-4">
                <span className="chip">{AUDIENCE_OPTIONS.find((o) => o.value === n.audience)?.label}</span>
                <button type="button" onClick={() => setNoticeToDelete(n)} className={deleteButton}>
                  <Icon d={TRASH} /> Delete
                </button>
              </div>
            </article>
          ))}
        </div>
      )}

      {composing && (
        <Modal wide title="New notice" onClose={() => setComposing(false)}>
          <label htmlFor="notice-title" className="label">Title *</label>
          <input id="notice-title" className="input !text-base" value={draft.title} onChange={(e) => setDraft({ ...draft, title: e.target.value })} placeholder="e.g. Fill your profile details" />
          <label htmlFor="notice-message" className="label mt-4 block">Message *</label>
          <textarea id="notice-message" rows={4} className="input resize-none !text-base" value={draft.message} onChange={(e) => setDraft({ ...draft, message: e.target.value })} placeholder="Write the notice" />
          <p className="label mt-4">Audience</p>
          <div className="grid gap-2 sm:grid-cols-3">
            {AUDIENCE_OPTIONS.map((o) => (
              <button key={o.value} type="button" aria-pressed={draft.audience === o.value} onClick={() => setDraft({ ...draft, audience: o.value })} className={`${ICON_BTN} ${draft.audience === o.value ? "bg-primary text-white" : "bg-subtle text-ink"}`}>
                {o.label}
              </button>
            ))}
          </div>
          <div className="mt-6 flex justify-end gap-2">
            <button type="button" onClick={() => setComposing(false)} className="btn btn-outline min-h-11">Cancel</button>
            <button type="button" onClick={publishNotice} disabled={!draft.title.trim() || !draft.message.trim()} className="btn btn-primary min-h-11 max-sm:flex-1 disabled:opacity-65">Publish notice</button>
          </div>
        </Modal>
      )}

      {notifyTarget && (
        <Modal title="Send notification" onClose={() => setNotifyTarget(null)}>
          <p className="break-words text-sm text-secondary">To {notifyTarget.fullName} ({notifyTarget.email})</p>
          <textarea rows={4} aria-label="Message" value={notifyMessage} onChange={(e) => setNotifyMessage(e.target.value)} placeholder="e.g. Please fill your profile details properly." className="input mt-4 resize-none !text-base" />
          <div className="mt-4 flex justify-end gap-2">
            <button type="button" onClick={() => setNotifyTarget(null)} className="btn btn-outline min-h-11">Cancel</button>
            <button type="button" onClick={sendNotification} disabled={!notifyMessage.trim()} className="btn btn-primary min-h-11 disabled:opacity-65">Send notification</button>
          </div>
        </Modal>
      )}

      {(deleteTarget || noticeToDelete) && (
        <Modal title={deleteTarget ? "Delete student?" : "Delete notice?"} onClose={() => { setDeleteTarget(null); setNoticeToDelete(null); }}>
          <p className="break-words text-sm leading-relaxed text-secondary">
            {deleteTarget
              ? `This removes ${deleteTarget.fullName}'s account. This action cannot be undone.`
              : `"${noticeToDelete?.title}" will be removed. This action cannot be undone.`}
          </p>
          <div className="mt-6 flex justify-end gap-2">
            <button type="button" onClick={() => { setDeleteTarget(null); setNoticeToDelete(null); }} className="btn btn-outline min-h-11">Cancel</button>
            <button type="button" onClick={deleteTarget ? deleteStudent : deleteNotice} className="btn min-h-11 !bg-live !text-white">Delete</button>
          </div>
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