import { useState, type FormEvent } from "react";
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

const FORMAT_OPTIONS: { value: TournamentFormat; label: string }[] = [
  { value: "CUSTOM", label: "Custom" },
  { value: "LEAGUE", label: "League" },
  { value: "KNOCKOUT", label: "Knockout" },
  { value: "GROUP_STAGE", label: "Group Stage" },
  { value: "LEAGUE_AND_KNOCKOUT", label: "League & Knockout" },
];

function formatDate(iso: string | null) {
  if (!iso) return "TBD";
  return new Date(iso).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

function toDateInputValue(iso: string | null): string {
  if (!iso) return "";
  return iso.slice(0, 10);
}

function sameStringSet(a: string[], b: string[]): boolean {
  if (a.length !== b.length) return false;
  const setA = new Set(a);
  return b.every((item) => setA.has(item));
}

export default function AdminTournamentsPage() {
  const queryClient = useQueryClient();
  const { user } = useAppSelector((state) => state.auth);
  const universityId = user?.universityId ?? "";

  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [format, setFormat] = useState<TournamentFormat>("CUSTOM");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [selectedSportIds, setSelectedSportIds] = useState<string[]>([]);
  const [formError, setFormError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const [editingTournament, setEditingTournament] =
    useState<AdminTournament | null>(null);
  const [editName, setEditName] = useState("");
  const [editDescription, setEditDescription] = useState("");
  const [editFormat, setEditFormat] = useState<TournamentFormat>("CUSTOM");
  const [editStartDate, setEditStartDate] = useState("");
  const [editEndDate, setEditEndDate] = useState("");
  const [editSportIds, setEditSportIds] = useState<string[]>([]);
  const [editError, setEditError] = useState<string | null>(null);

  const [deletingTournament, setDeletingTournament] =
    useState<AdminTournament | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);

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

  const createMutation = useMutation({
    mutationFn: createAdminTournament,
    onSuccess: (created) => {
      setSuccessMessage(`Tournament "${created.name}" created successfully.`);
      setFormError(null);
      setName("");
      setDescription("");
      setFormat("CUSTOM");
      setStartDate("");
      setEndDate("");
      setSelectedSportIds([]);
      queryClient.invalidateQueries({
        queryKey: ["admin-tournaments", universityId],
      });
    },
  });

  const updateMutation = useMutation({
    mutationFn: ({
      id,
      payload,
    }: {
      id: string;
      payload: UpdateTournamentPayload;
    }) => updateTournament(id, payload),
    onSuccess: (updated) => {
      setSuccessMessage(`Tournament "${updated.name}" updated successfully.`);
      setEditError(null);
      setEditingTournament(null);
      queryClient.invalidateQueries({
        queryKey: ["admin-tournaments", universityId],
      });
    },
    onError: (err) => {
      setEditError(getAdminApiError(err, "Could not update tournament."));
    },
  });

  const deleteMutation = useMutation({
    mutationFn: deleteTournament,
    onSuccess: (deleted) => {
      setSuccessMessage(`Tournament "${deleted.name}" deleted successfully.`);
      setDeleteError(null);
      setDeletingTournament(null);
      queryClient.invalidateQueries({
        queryKey: ["admin-tournaments", universityId],
      });
    },
    onError: (err) => {
      setDeleteError(getAdminApiError(err, "Could not delete tournament."));
    },
  });

  const openEditModal = (t: AdminTournament) => {
    updateMutation.reset();
    setEditError(null);
    setEditingTournament(t);
    setEditName(t.name);
    setEditDescription(t.description ?? "");
    setEditFormat(t.format);
    setEditStartDate(toDateInputValue(t.startDate));
    setEditEndDate(toDateInputValue(t.endDate));
    setEditSportIds(t.tournamentSports.map((ts) => ts.sportId));
  };

  const toggleEditSport = (sportId: string) => {
    setEditSportIds((prev) =>
      prev.includes(sportId)
        ? prev.filter((id) => id !== sportId)
        : [...prev, sportId],
    );
    if (editError) setEditError(null);
  };

  const handleEditSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!editingTournament) return;
    setEditError(null);
    updateMutation.reset();

    const trimmedName = editName.trim();
    if (!trimmedName) {
      setEditError("Tournament name is required.");
      return;
    }

    if (editSportIds.length === 0) {
      setEditError("Select at least one sport for the tournament.");
      return;
    }

    if (editStartDate && editEndDate && editEndDate < editStartDate) {
      setEditError("End date cannot be earlier than start date.");
      return;
    }

    const payload: UpdateTournamentPayload = {};
    if (trimmedName !== editingTournament.name) {
      payload.name = trimmedName;
    }

    const origDesc = editingTournament.description ?? "";
    const nextDesc = editDescription.trim();
    if (nextDesc !== origDesc) {
      payload.description = nextDesc ? nextDesc : null;
    }

    if (editFormat !== editingTournament.format) {
      payload.format = editFormat;
    }

    const origStart = toDateInputValue(editingTournament.startDate);
    if (editStartDate !== origStart) {
      payload.startDate = editStartDate
        ? new Date(`${editStartDate}T00:00:00.000Z`).toISOString()
        : null;
    }

    const origEnd = toDateInputValue(editingTournament.endDate);
    if (editEndDate !== origEnd) {
      payload.endDate = editEndDate
        ? new Date(`${editEndDate}T23:59:59.000Z`).toISOString()
        : null;
    }

    const origSportIds = editingTournament.tournamentSports.map(
      (ts) => ts.sportId,
    );
    if (!sameStringSet(editSportIds, origSportIds)) {
      payload.sportIds = editSportIds;
    }

    if (Object.keys(payload).length === 0) {
      setEditError("No changes detected.");
      return;
    }

    updateMutation.mutate({
      id: editingTournament.id,
      payload,
    });
  };

  const toggleSport = (sportId: string) => {
    setSelectedSportIds((prev) =>
      prev.includes(sportId)
        ? prev.filter((id) => id !== sportId)
        : [...prev, sportId],
    );
    if (formError) setFormError(null);
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setFormError(null);
    setSuccessMessage(null);
    createMutation.reset();

    const trimmedName = name.trim();
    if (!trimmedName) {
      setFormError("Tournament name is required.");
      return;
    }

    if (selectedSportIds.length === 0) {
      setFormError("Select at least one sport for the tournament.");
      return;
    }

    if (startDate && endDate && endDate < startDate) {
      setFormError("End date cannot be earlier than start date.");
      return;
    }

    createMutation.mutate({
      name: trimmedName,
      ...(description.trim() ? { description: description.trim() } : {}),
      format,
      sportIds: selectedSportIds,
      ...(startDate
        ? { startDate: new Date(`${startDate}T00:00:00.000Z`).toISOString() }
        : {}),
      ...(endDate
        ? { endDate: new Date(`${endDate}T23:59:59.000Z`).toISOString() }
        : {}),
    });
  };

  const sports = sportsQuery.data ?? [];
  const tournaments = tournamentsQuery.data ?? [];

  const apiError = createMutation.isError
    ? getAdminApiError(createMutation.error, "Could not create tournament.")
    : null;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-[30px] font-extrabold tracking-tight text-ink max-md:text-[25px]">
          Tournaments
        </h1>
        <p className="mt-1 text-secondary">
          Create multi-sport university tournaments and review existing ones.
        </p>
      </div>

      <div className="grid grid-cols-[1.15fr_1.35fr] gap-[18px] max-lg:grid-cols-1">
        {/* Create Tournament Form */}
        <section className="rounded-2xl border border-line bg-white p-[22px] self-start">
          <h2 className="font-display text-lg font-bold text-ink">
            Create tournament
          </h2>
          <p className="mt-1 text-xs text-secondary">
            Select one or more active sports from your university.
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

          <form onSubmit={handleSubmit} noValidate className="mt-5 space-y-4">
            <div>
              <label htmlFor="tourn-name" className="label">
                Tournament name *
              </label>
              <input
                id="tourn-name"
                type="text"
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  if (formError) setFormError(null);
                }}
                placeholder="e.g. Annual Inter-Department Sports Fest"
                className="input"
                disabled={createMutation.isPending}
                required
              />
            </div>

            <div>
              <label htmlFor="tourn-description" className="label">
                Description
              </label>
              <textarea
                id="tourn-description"
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Optional overview of the tournament"
                className="input resize-y"
                disabled={createMutation.isPending}
              />
            </div>

            <div>
              <label htmlFor="tourn-format" className="label">
                Format
              </label>
              <PremiumSelect
                id="tourn-format"
                value={format}
                placeholder="Select format"
                options={FORMAT_OPTIONS}
                disabled={createMutation.isPending}
                onChange={(value) => setFormat(value as TournamentFormat)}
              />
            </div>

            <div className="grid grid-cols-2 gap-3 max-sm:grid-cols-1">
              <div>
                <label htmlFor="tourn-start" className="label">
                  Start date
                </label>
                <DatePicker
                  id="tourn-start"
                  value={startDate}
                  onChange={setStartDate}
                />
              </div>
              <div>
                <label htmlFor="tourn-end" className="label">
                  End date
                </label>
                <DatePicker
                  id="tourn-end"
                  value={endDate}
                  onChange={setEndDate}
                />
              </div>
            </div>

            <div>
              <span className="label">Sports *</span>
              {sportsQuery.isLoading ? (
                <p className="text-sm text-secondary">Loading university sports…</p>
              ) : sportsQuery.isError ? (
                <p className="text-sm font-semibold text-live">
                  {getAdminApiError(sportsQuery.error, "Unable to load sports.")}
                </p>
              ) : sports.length === 0 ? (
                <p className="rounded-xl border border-line bg-subtle px-4 py-3 text-sm text-secondary">
                  No active sports found for your university.
                </p>
              ) : (
                <div className="grid grid-cols-2 gap-2.5 max-sm:grid-cols-1">
                  {sports.map((sport) => {
                    const checked = selectedSportIds.includes(sport.id);
                    return (
                      <label
                        key={sport.id}
                        className={`flex cursor-pointer items-center gap-2.5 rounded-xl border px-3.5 py-2.5 text-sm font-semibold transition ${
                          checked
                            ? "border-primary bg-soft text-primary"
                            : "border-line bg-white text-ink hover:bg-subtle"
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleSport(sport.id)}
                          disabled={createMutation.isPending}
                          className="h-4 w-4 accent-primary"
                        />
                        <span>{sport.name}</span>
                      </label>
                    );
                  })}
                </div>
              )}
            </div>

            <button
              type="submit"
              disabled={createMutation.isPending || sports.length === 0}
              className="btn btn-primary w-full disabled:cursor-not-allowed disabled:opacity-65"
            >
              {createMutation.isPending ? "Creating tournament..." : "Create Tournament"}
            </button>
          </form>
        </section>

        {/* Tournament Listing */}
        <section className="rounded-2xl border border-line bg-white p-[22px]">
          <div className="mb-4 flex items-center justify-between gap-2">
            <h2 className="font-display text-lg font-bold text-ink">
              University tournaments ({tournaments.length})
            </h2>
          </div>

          {tournamentsQuery.isLoading ? (
            <p className="text-sm text-secondary">Loading tournaments…</p>
          ) : tournamentsQuery.isError ? (
            <div
              role="alert"
              className="rounded-xl border border-live/20 bg-[#FDECEA] px-4 py-3 text-sm font-semibold text-live"
            >
              {getAdminApiError(
                tournamentsQuery.error,
                "Unable to load tournaments.",
              )}
            </div>
          ) : tournaments.length === 0 ? (
            <div className="rounded-xl border border-line bg-subtle p-8 text-center">
              <p className="font-display text-base font-bold text-ink">
                No tournaments yet
              </p>
              <p className="mt-1 text-sm text-secondary">
                Use the form to create your university&apos;s first tournament.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-line">
              {tournaments.map((t) => (
                <article
                  key={t.id}
                  className="py-4 first:pt-0 last:pb-0"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <h3 className="font-display text-base font-extrabold text-ink">
                        {t.name}
                      </h3>
                      <p className="mt-0.5 text-xs font-semibold text-secondary">
                        {t.format.replaceAll("_", " ")} · Start:{" "}
                        {formatDate(t.startDate)} · End: {formatDate(t.endDate)}
                      </p>
                    </div>
                    <span className="rounded-full bg-subtle px-2.5 py-1 text-xs font-extrabold text-secondary">
                      {t.status.replaceAll("_", " ")}
                    </span>
                  </div>

                  {t.description && (
                    <p className="mt-2 text-sm text-body">{t.description}</p>
                  )}

                  {t.tournamentSports.length > 0 && (
                    <div className="mt-3 flex flex-wrap gap-1.5">
                      {t.tournamentSports.map((ts) => (
                        <span key={ts.id} className="chip">
                          {ts.sport.name}
                        </span>
                      ))}
                    </div>
                  )}

                  <div className="mt-3.5 flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => openEditModal(t)}
                      className="btn btn-outline !px-3.5 !py-1.5 !text-xs"
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        deleteMutation.reset();
                        setDeleteError(null);
                        setDeletingTournament(t);
                      }}
                      className="btn btn-outline !px-3.5 !py-1.5 !text-xs !text-live hover:!bg-[#FDECEA]"
                    >
                      Delete
                    </button>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Edit Tournament Modal */}
      {editingTournament && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-ink/40 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="edit-tourn-title"
        >
          <div className="max-h-[90vh] w-full max-w-[540px] overflow-y-auto rounded-[20px] border border-line bg-white p-6 shadow-menu">
            <div className="flex items-start justify-between gap-4 border-b border-line pb-4">
              <div>
                <h2
                  id="edit-tourn-title"
                  className="font-display text-xl font-extrabold text-ink"
                >
                  Edit tournament
                </h2>
                <p className="mt-0.5 text-xs text-secondary">
                  Update tournament details or sports.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditingTournament(null)}
                disabled={updateMutation.isPending}
                className="rounded-lg border border-line px-2.5 py-1 text-xs font-bold text-secondary hover:bg-subtle"
              >
                Close
              </button>
            </div>

            {editError && (
              <div
                role="alert"
                className="mt-4 rounded-xl border border-live/20 bg-[#FDECEA] px-4 py-3 text-sm font-semibold text-live"
              >
                {editError}
              </div>
            )}

            <form onSubmit={handleEditSubmit} noValidate className="mt-4 space-y-4">
              <div>
                <label htmlFor="edit-tourn-name" className="label">
                  Tournament name *
                </label>
                <input
                  id="edit-tourn-name"
                  type="text"
                  value={editName}
                  onChange={(e) => {
                    setEditName(e.target.value);
                    if (editError) setEditError(null);
                  }}
                  className="input"
                  disabled={updateMutation.isPending}
                  required
                />
              </div>

              <div>
                <label htmlFor="edit-tourn-description" className="label">
                  Description
                </label>
                <textarea
                  id="edit-tourn-description"
                  rows={3}
                  value={editDescription}
                  onChange={(e) => setEditDescription(e.target.value)}
                  className="input resize-y"
                  disabled={updateMutation.isPending}
                />
              </div>

              <div>
                <label htmlFor="edit-tourn-format" className="label">
                  Format
                </label>
                <PremiumSelect
                  id="edit-tourn-format"
                  value={editFormat}
                  placeholder="Select format"
                  options={FORMAT_OPTIONS}
                  disabled={updateMutation.isPending}
                  onChange={(value) => setEditFormat(value as TournamentFormat)}
                />
              </div>

              <div className="grid grid-cols-2 gap-3 max-sm:grid-cols-1">
                <div>
                  <label htmlFor="edit-tourn-start" className="label">
                    Start date
                  </label>
                  <DatePicker
                    id="edit-tourn-start"
                    value={editStartDate}
                    onChange={setEditStartDate}
                  />
                </div>
                <div>
                  <label htmlFor="edit-tourn-end" className="label">
                    End date
                  </label>
                  <DatePicker
                    id="edit-tourn-end"
                    value={editEndDate}
                    onChange={setEditEndDate}
                  />
                </div>
              </div>

              <div>
                <span className="label">Sports *</span>
                <div className="grid grid-cols-2 gap-2.5 max-sm:grid-cols-1">
                  {sports.map((sport) => {
                    const checked = editSportIds.includes(sport.id);
                    return (
                      <label
                        key={sport.id}
                        className={`flex cursor-pointer items-center gap-2.5 rounded-xl border px-3.5 py-2.5 text-sm font-semibold transition ${
                          checked
                            ? "border-primary bg-soft text-primary"
                            : "border-line bg-white text-ink hover:bg-subtle"
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleEditSport(sport.id)}
                          disabled={updateMutation.isPending}
                          className="h-4 w-4 accent-primary"
                        />
                        <span>{sport.name}</span>
                      </label>
                    );
                  })}
                </div>
              </div>

              <div className="flex flex-wrap justify-end gap-2 border-t border-line pt-4">
                <button
                  type="button"
                  onClick={() => setEditingTournament(null)}
                  disabled={updateMutation.isPending}
                  className="btn btn-outline !px-4 !py-2.5 !text-sm"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={updateMutation.isPending}
                  className="btn btn-primary !px-5 !py-2.5 !text-sm disabled:opacity-65"
                >
                  {updateMutation.isPending ? "Saving..." : "Save Changes"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Tournament Confirmation Dialog */}
      {deletingTournament && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-ink/40 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-tourn-title"
        >
          <div className="w-full max-w-[460px] rounded-[20px] border border-line bg-white p-6 shadow-menu">
            <h2
              id="delete-tourn-title"
              className="font-display text-xl font-extrabold text-ink"
            >
              Delete &ldquo;{deletingTournament.name}&rdquo;?
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-secondary">
              This action is permanent and cannot be undone. Tournaments that
              are <strong className="text-ink">IN_PROGRESS</strong> or have
              existing teams, matches, or notices cannot be deleted.
            </p>

            {deleteError && (
              <div
                role="alert"
                className="mt-4 rounded-xl border border-live/20 bg-[#FDECEA] px-4 py-3 text-sm font-semibold text-live"
              >
                {deleteError}
              </div>
            )}

            <div className="mt-6 flex flex-wrap justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeletingTournament(null)}
                disabled={deleteMutation.isPending}
                className="btn btn-outline !px-4 !py-2.5 !text-sm"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => deleteMutation.mutate(deletingTournament.id)}
                disabled={deleteMutation.isPending}
                className="btn !bg-live !px-5 !py-2.5 !text-sm !text-white hover:opacity-90 disabled:opacity-65"
              >
                {deleteMutation.isPending ? "Deleting..." : "Delete Tournament"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
