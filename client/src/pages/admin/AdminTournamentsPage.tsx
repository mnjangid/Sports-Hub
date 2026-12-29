import { useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  createAdminTournament,
  fetchAdminSports,
  fetchAdminTournaments,
  getAdminApiError,
  type TournamentFormat,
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
                </article>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
