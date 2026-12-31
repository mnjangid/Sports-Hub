import { useEffect, useState, type FormEvent } from "react";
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
import PremiumSelect from "../../components/UI/PremiumSelect";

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

export default function AdminCoordinatorsPage() {
  const queryClient = useQueryClient();
  const { user } = useAppSelector((state) => state.auth);
  const universityId = user?.universityId ?? "";

  const [sportId, setSportId] = useState("");
  const [searchInput, setSearchInput] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [selectedStudent, setSelectedStudent] =
    useState<StudentSearchUser | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [pendingRemovalId, setPendingRemovalId] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [removalFeedback, setRemovalFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);
  const [profileView, setProfileView] = useState<ProfileView | null>(null);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
    }, 300);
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
    enabled: Boolean(universityId),
  });

  const assignmentsQuery = useQuery({
    queryKey: ["admin-coordinator-assignments", universityId],
    queryFn: fetchCoordinatorAssignments,
    enabled: Boolean(universityId),
  });

  const assignMutation = useMutation({
    mutationFn: assignSportCoordinator,
    onSuccess: (assignment) => {
      const sportName =
        sports.find((s) => s.id === assignment.sportId)?.name ??
        "selected sport";
      const studentName = selectedStudent?.fullName ?? "Selected student";
      setSuccessMessage(`${studentName} assigned as ${sportName} coordinator.`);
      setFormError(null);
      setConfirming(false);
      setSelectedStudent(null);
      setSearchInput("");
      setDebouncedSearch("");
      queryClient.invalidateQueries({
        queryKey: ["admin-coordinator-assignments", universityId],
      });
    },
  });

  const deactivateMutation = useMutation({
    mutationFn: deactivateCoordinatorAssignment,
    onSuccess: () => {
      setPendingRemovalId(null);
      setRemovalFeedback({
        type: "success",
        text: "Coordinator assignment deactivated.",
      });
      queryClient.invalidateQueries({
        queryKey: ["admin-coordinator-assignments", universityId],
      });
    },
    onError: (err) => {
      setPendingRemovalId(null);
      setRemovalFeedback({
        type: "error",
        text: getAdminApiError(
          err,
          "Unable to deactivate coordinator assignment.",
        ),
      });
    },
  });

  const sports = sportsQuery.data ?? [];
  const students = studentsQuery.data ?? [];
  const assignments = assignmentsQuery.data ?? [];
  const selectedSport = sports.find((s) => s.id === sportId);

  const handlePrepareConfirm = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setFormError(null);
    setSuccessMessage(null);
    assignMutation.reset();

    if (!sportId) {
      setFormError("Please select a sport.");
      return;
    }

    if (!selectedStudent) {
      setFormError("Please search and select a student.");
      return;
    }

    setConfirming(true);
  };

  const handleConfirmAssign = () => {
    if (!sportId || !selectedStudent) return;
    assignMutation.mutate({
      userId: selectedStudent.id,
      sportId,
    });
  };

  const apiError = assignMutation.isError
    ? getAdminApiError(assignMutation.error, "Unable to assign coordinator.")
    : null;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-[30px] font-extrabold tracking-tight text-ink max-md:text-[25px]">
          Manage Coordinators
        </h1>
        <p className="mt-1 text-secondary">
          Assign university students as sport coordinators and manage active assignments.
        </p>
      </div>

      <div className="grid grid-cols-[1.15fr_1.35fr] gap-[18px] max-lg:grid-cols-1">
        {/* Assign Coordinator */}
        <section className="rounded-2xl border border-line bg-white p-[22px] self-start">
          <h2 className="font-display text-lg font-bold text-ink">
            Assign coordinator
          </h2>
          <p className="mt-1 text-xs text-secondary">
            Select a sport, find a registered student, and confirm assignment.
          </p>

          {(formError || apiError) && (
            <div
              role="alert"
              className="mt-4 rounded-xl border border-live/20 bg-[#FDECEA] px-4 py-3 text-sm font-semibold text-live"
            >
              {formError ?? apiError}
            </div>
          )}

          {successMessage && (
            <div
              role="status"
              className="mt-4 rounded-xl border border-primary/20 bg-soft px-4 py-3 text-sm font-semibold text-deep"
            >
              {successMessage}
            </div>
          )}

          <form onSubmit={handlePrepareConfirm} noValidate className="mt-5 space-y-4">
            <div>
              <label htmlFor="coord-sport" className="label">
                1. Select sport *
              </label>
              <PremiumSelect
                id="coord-sport"
                value={sportId}
                placeholder={
                  sportsQuery.isLoading ? "Loading sports…" : "Choose a sport"
                }
                disabled={sportsQuery.isLoading || assignMutation.isPending}
                options={sports.map((s) => ({
                  value: s.id,
                  label: s.name,
                }))}
                onChange={(value) => {
                  setSportId(value);
                  setConfirming(false);
                  if (formError) setFormError(null);
                }}
              />
            </div>

            <div>
              <label htmlFor="coord-search" className="label">
                2. Search student (name, email, or roll number) *
              </label>
              <input
                id="coord-search"
                type="search"
                value={searchInput}
                onChange={(e) => {
                  setSearchInput(e.target.value);
                  setConfirming(false);
                  if (formError) setFormError(null);
                }}
                placeholder="Type name, email, or roll number..."
                className="input"
                disabled={assignMutation.isPending}
              />

              {selectedStudent && (
                <div className="mt-2.5 flex items-center justify-between gap-2 rounded-xl border border-primary/25 bg-soft px-3.5 py-2.5 text-sm">
                  <div className="min-w-0">
                    <p className="truncate font-bold text-ink">
                      {selectedStudent.fullName}
                    </p>
                    <p className="truncate text-xs text-secondary">
                      {selectedStudent.email}
                      {selectedStudent.rollNumber
                        ? ` · ${selectedStudent.rollNumber}`
                        : ""}
                      {selectedStudent.department
                        ? ` · ${selectedStudent.department}`
                        : ""}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedStudent(null);
                      setConfirming(false);
                    }}
                    className="shrink-0 text-xs font-bold text-primary hover:underline"
                  >
                    Clear
                  </button>
                </div>
              )}

              <div
                data-lenis-prevent
                className="mt-2.5 max-h-56 overflow-y-auto overscroll-contain rounded-xl border border-line bg-white"
              >
                {studentsQuery.isLoading ? (
                  <p className="px-3.5 py-3 text-xs font-semibold text-secondary">
                    Searching students…
                  </p>
                ) : studentsQuery.isError ? (
                  <p className="px-3.5 py-3 text-xs font-semibold text-live">
                    {getAdminApiError(
                      studentsQuery.error,
                      "Unable to search students.",
                    )}
                  </p>
                ) : students.length === 0 ? (
                  <p className="px-3.5 py-3 text-xs text-secondary">
                    {debouncedSearch
                      ? `No students matched "${debouncedSearch}".`
                      : "No registered students found."}
                  </p>
                ) : (
                  <div className="divide-y divide-line">
                    {students.map((student) => {
                      const isSelected = selectedStudent?.id === student.id;
                      return (
                        <button
                          key={student.id}
                          type="button"
                          onClick={() => {
                            setSelectedStudent(student);
                            setConfirming(false);
                            if (formError) setFormError(null);
                          }}
                          className={`flex w-full items-center justify-between gap-2 px-3.5 py-2.5 text-left transition ${
                            isSelected ? "bg-soft" : "hover:bg-subtle"
                          }`}
                        >
                          <div className="min-w-0">
                            <p className="truncate text-sm font-bold text-ink">
                              {student.fullName}
                            </p>
                            <p className="truncate text-xs text-secondary">
                              {student.email}
                              {student.rollNumber
                                ? ` · ${student.rollNumber}`
                                : ""}
                              {student.department
                                ? ` · ${student.department}`
                                : ""}
                            </p>
                          </div>
                          <span className="flex shrink-0 items-center gap-3">
                            <span
                              role="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setProfileView(student);
                              }}
                              className="text-xs font-bold text-secondary hover:text-primary hover:underline cursor-pointer"
                            >
                              View profile
                            </span>
                            <span className="text-xs font-bold text-primary cursor-pointer">
                              {isSelected ? "Selected" : "Select"}
                            </span>
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>

            {confirming && selectedSport && selectedStudent ? (
              <div className="space-y-3 rounded-xl border border-primary/25 bg-soft p-4">
                <p className="text-xs font-extrabold uppercase tracking-wider text-primary">
                  Confirm assignment
                </p>
                <div className="space-y-1 text-sm text-ink">
                  <p>
                    <span className="font-semibold text-secondary">Student:</span>{" "}
                    <strong>{selectedStudent.fullName}</strong> (
                    {selectedStudent.email})
                  </p>
                  <p>
                    <span className="font-semibold text-secondary">Sport:</span>{" "}
                    <strong>{selectedSport.name}</strong>
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={handleConfirmAssign}
                    disabled={assignMutation.isPending}
                    className="btn btn-primary !px-4 !py-2 !text-sm disabled:opacity-65"
                  >
                    {assignMutation.isPending
                      ? "Assigning..."
                      : "Confirm & Assign"}
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirming(false)}
                    disabled={assignMutation.isPending}
                    className="btn btn-outline !px-4 !py-2 !text-sm"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            ) : (
              <button
                type="submit"
                disabled={assignMutation.isPending || sports.length === 0}
                className="btn btn-primary w-full disabled:cursor-not-allowed disabled:opacity-65"
              >
                Review Assignment
              </button>
            )}
          </form>
        </section>

        {/* Existing Coordinator Assignments */}
        <section className="rounded-2xl border border-line bg-white p-[22px]">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-lg font-bold text-ink">
                Active coordinator assignments ({assignments.length})
              </h2>
              <p className="mt-1 text-xs text-secondary">
                Removing an assignment deactivates coordinator access without
                deleting the user account or student role.
              </p>
            </div>
          </div>

          {removalFeedback && (
            <div
              role={removalFeedback.type === "error" ? "alert" : "status"}
              className={`mt-4 rounded-xl border px-4 py-3 text-sm font-semibold ${
                removalFeedback.type === "error"
                  ? "border-live/20 bg-[#FDECEA] text-live"
                  : "border-primary/20 bg-soft text-deep"
              }`}
            >
              {removalFeedback.text}
            </div>
          )}

          {assignmentsQuery.isLoading ? (
            <p className="mt-5 text-sm text-secondary">
              Loading coordinator assignments…
            </p>
          ) : assignmentsQuery.isError ? (
            <div
              role="alert"
              className="mt-5 rounded-xl border border-live/20 bg-[#FDECEA] px-4 py-3 text-sm font-semibold text-live"
            >
              {getAdminApiError(
                assignmentsQuery.error,
                "Unable to load coordinator assignments.",
              )}
            </div>
          ) : assignments.length === 0 ? (
            <div className="mt-5 rounded-xl border border-line bg-subtle p-8 text-center">
              <p className="font-display text-base font-bold text-ink">
                No active coordinators yet
              </p>
              <p className="mt-1 text-sm text-secondary">
                Assign a student from the form to manage a university sport.
              </p>
            </div>
          ) : (
            <div className="mt-4 divide-y divide-line">
              {assignments.map((assignment) => {
                const isConfirmingRemove = pendingRemovalId === assignment.id;
                const isRemovingThis =
                  deactivateMutation.isPending &&
                  deactivateMutation.variables === assignment.id;

                return (
                  <div
                    key={assignment.id}
                    className="py-3.5 first:pt-0 last:pb-0"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-bold text-ink">
                          {assignment.coordinator.fullName}
                        </p>
                        <p className="truncate text-xs text-secondary">
                          {assignment.coordinator.email}
                        </p>
                      </div>

                      <div className="flex items-center gap-2.5">
                        <span className="chip">{assignment.sport.name}</span>
                        <button
                          type="button"
                          onClick={() =>
                            setProfileView({
                              ...assignment.coordinator,
                              badge: `${assignment.sport.name} coordinator`,
                            })
                          }
                          className="btn btn-outline !px-3 !py-1.5 !text-xs"
                        >
                          View profile
                        </button>
                        {!isConfirmingRemove && (
                          <button
                            type="button"
                            onClick={() => {
                              setPendingRemovalId(assignment.id);
                              setRemovalFeedback(null);
                            }}
                            className="btn btn-outline !px-3 !py-1.5 !text-xs !text-live hover:!bg-[#FDECEA]"
                          >
                            Remove
                          </button>
                        )}
                      </div>
                    </div>

                    {isConfirmingRemove && (
                      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-live/20 bg-[#FDECEA] px-3.5 py-2.5">
                        <p className="text-xs font-semibold text-live">
                          Deactivate {assignment.coordinator.fullName} from{" "}
                          {assignment.sport.name}?
                        </p>
                        <div className="flex gap-2">
                          <button
                            type="button"
                            disabled={isRemovingThis}
                            onClick={() =>
                              deactivateMutation.mutate(assignment.id)
                            }
                            className="btn !bg-live !px-3 !py-1.5 !text-xs !text-white disabled:opacity-65"
                          >
                            {isRemovingThis ? "Removing..." : "Confirm"}
                          </button>
                          <button
                            type="button"
                            disabled={isRemovingThis}
                            onClick={() => setPendingRemovalId(null)}
                            className="btn btn-outline !px-3 !py-1.5 !text-xs"
                          >
                            Cancel
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>

      {profileView && (
        <div
          className="fixed inset-0 z-[70] flex items-center justify-center bg-night/50 p-4 backdrop-blur-sm"
          onClick={() => setProfileView(null)}
        >
          <div
            className="w-full max-w-[440px] rounded-[20px] bg-white p-6 shadow-menu"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3.5">
                {profileView.profilePhotoUrl ? (
                  <img
                    src={profileView.profilePhotoUrl}
                    alt=""
                    className="h-14 w-14 rounded-full object-cover"
                  />
                ) : (
                  <span className="flex h-14 w-14 items-center justify-center rounded-full bg-soft font-display text-lg font-extrabold text-primary">
                    {profileView.fullName
                      .split(" ")
                      .map((w) => w[0])
                      .slice(0, 2)
                      .join("")
                      .toUpperCase()}
                  </span>
                )}
                <div>
                  <h3 className="font-display text-lg font-extrabold leading-tight text-ink">
                    {profileView.fullName}
                  </h3>
                  <p className="text-sm text-secondary">{profileView.email}</p>
                  {profileView.badge && (
                    <span className="mt-1.5 inline-block rounded-full bg-soft px-2.5 py-0.5 text-[11px] font-extrabold uppercase tracking-wide text-primary">
                      {profileView.badge}
                    </span>
                  )}
                </div>
              </div>
              <button
                type="button"
                aria-label="Close"
                onClick={() => setProfileView(null)}
                className="rounded-full p-1.5 text-muted transition hover:bg-subtle hover:text-ink"
              >
                <svg viewBox="0 0 24 24" className="h-5 w-5 stroke-current" fill="none" strokeWidth="2.4" strokeLinecap="round">
                  <path d="M6 6l12 12M18 6L6 18" />
                </svg>
              </button>
            </div>

            <dl className="mt-5 grid grid-cols-2 gap-x-4 gap-y-3.5 border-t border-line pt-5 text-sm">
              {(
                [
                  ["College ID", profileView.rollNumber],
                  ["Branch", profileView.department],
                  ["Year", profileView.academicYear],
                  ["Gender", profileView.gender],
                  ["Age", profileView.age ? String(profileView.age) : null],
                  ["Mobile", profileView.phoneNumber],
                ] as [string, string | null | undefined][]
              ).map(([labelText, value]) => (
                <div key={labelText}>
                  <dt className="text-[11px] font-extrabold uppercase tracking-wider text-muted">
                    {labelText}
                  </dt>
                  <dd className="mt-0.5 font-semibold text-ink">
                    {value || "Not filled"}
                  </dd>
                </div>
              ))}
            </dl>
          </div>
        </div>
      )}
    </div>
  );
}