import { useMemo, useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useAppSelector } from "../../store/hooks";
import {
  createMatch,
  fetchMyAssignments,
  fetchTeams,
  fetchTournaments,
} from "../../services/coordinatorService";
import PremiumSelect from "../../components/UI/PremiumSelect";
import DatePicker from "../../components/UI/DatePicker";

function errorText(error: unknown): string {
  const message = (
    error as { response?: { data?: { message?: string } } }
  )?.response?.data?.message;
  return message ?? "Something went wrong. Please try again.";
}

export default function CoordinatorCreateMatchPage() {
  const navigate = useNavigate();
  const user = useAppSelector((state) => state.auth.user);
  const universityId = user?.universityId ?? "";

  const [tournamentId, setTournamentId] = useState("");
  const [teamAId, setTeamAId] = useState("");
  const [teamBId, setTeamBId] = useState("");
  const [venue, setVenue] = useState("");
  const [date, setDate] = useState("");
  const [time, setTime] = useState("");
  const [formError, setFormError] = useState<string | null>(null);

  const assignmentsQuery = useQuery({
    queryKey: ["my-assignments"],
    queryFn: fetchMyAssignments,
  });
  const mySport = assignmentsQuery.data?.[0]?.sport;

  const tournamentsQuery = useQuery({
    queryKey: ["tournaments", universityId],
    queryFn: () => fetchTournaments(universityId),
    enabled: Boolean(universityId),
  });

  // Only tournaments that include this coordinator's assigned sport.
  const myTournaments = useMemo(
    () =>
      (tournamentsQuery.data ?? []).filter((tournament) =>
        tournament.tournamentSports.some(
          (item) => item.sport.id === mySport?.id && item.status === "ACTIVE",
        ),
      ),
    [tournamentsQuery.data, mySport?.id],
  );

  const tournamentSportId = useMemo(() => {
    const tournament = myTournaments.find((item) => item.id === tournamentId);
    return (
      tournament?.tournamentSports.find(
        (item) => item.sport.id === mySport?.id,
      )?.id ?? ""
    );
  }, [myTournaments, tournamentId, mySport?.id]);

  const teamsQuery = useQuery({
    queryKey: ["teams", universityId, tournamentSportId],
    queryFn: () => fetchTeams(universityId, tournamentSportId),
    enabled: Boolean(universityId && tournamentSportId),
  });
  const teams = teamsQuery.data ?? [];

  const createMutation = useMutation({
    mutationFn: createMatch,
    onSuccess: () => navigate("/coordinator/matches"),
  });

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setFormError(null);

    if (!tournamentId || !tournamentSportId) {
      setFormError("Select a tournament first.");
      return;
    }
    if (!teamAId || !teamBId) {
      setFormError("Select both teams.");
      return;
    }

    createMutation.mutate({
      tournamentId,
      tournamentSportId,
      teamAId,
      teamBId,
      venue: venue.trim() || undefined,
      scheduledAt:
        date && time ? new Date(`${date}T${time}`).toISOString() : undefined,
    });
  };

  if (assignmentsQuery.isLoading) {
    return (
      <div className="space-y-6">
        <h1 className="font-display text-[30px] font-extrabold tracking-tight text-ink max-md:text-[25px]">
          Create Match
        </h1>
        <p className="text-sm font-semibold text-secondary">
          Loading your assigned sport…
        </p>
      </div>
    );
  }

  if (!mySport) {
    return (
      <div className="space-y-6">
        <h1 className="font-display text-[30px] font-extrabold tracking-tight text-ink max-md:text-[25px]">
          Create Match
        </h1>
        <section className="max-w-[760px] rounded-2xl border border-line bg-white p-10 text-center">
          <h2 className="font-display text-2xl font-extrabold text-ink">
            No sport assigned yet
          </h2>
          <p className="mx-auto mt-2 max-w-[460px] text-sm leading-relaxed text-secondary">
            You can create matches only for the sport assigned to you. Ask
            your admin to assign you a sport first.
          </p>
        </section>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-[30px] font-extrabold tracking-tight text-ink max-md:text-[25px]">
          Create Match
        </h1>
        <p className="mt-1 flex flex-wrap items-center gap-2 text-sm text-secondary">
          You coordinate
          <span className="rounded-full bg-soft px-3 py-1 text-[13px] font-extrabold text-primary">
            {mySport.name}
          </span>
          — pick the tournament and the two teams.
        </p>
      </div>

      <form
        onSubmit={handleSubmit}
        className="max-w-[760px] rounded-2xl border border-line bg-white p-6 max-md:p-5"
      >
        {(formError || createMutation.isError) && (
          <div
            role="alert"
            className="mb-5 rounded-xl border border-live/20 bg-[#FDECEA] px-4 py-3 text-sm font-semibold text-live"
          >
            {formError ?? errorText(createMutation.error)}
          </div>
        )}

        <div className="grid grid-cols-2 gap-4 max-md:grid-cols-1">
          <div className="col-span-2 max-md:col-span-1">
            <label htmlFor="tournament" className="label">
              Tournament
            </label>
            <PremiumSelect
              id="tournament"
              value={tournamentId}
              placeholder={
                tournamentsQuery.isLoading
                  ? "Loading tournaments…"
                  : `Select ${mySport.name} tournament`
              }
              disabled={tournamentsQuery.isLoading}
              options={myTournaments.map((item) => ({
                value: item.id,
                label: item.name,
                hint: item.status.replaceAll("_", " "),
              }))}
              onChange={(value) => {
                setTournamentId(value);
                setTeamAId("");
                setTeamBId("");
              }}
            />
          </div>

          <div>
            <label htmlFor="team-a" className="label">
              Team A
            </label>
            <PremiumSelect
              id="team-a"
              value={teamAId}
              placeholder={
                teamsQuery.isLoading ? "Loading teams…" : "Select team A"
              }
              disabled={!tournamentSportId || teamsQuery.isLoading}
              options={teams.map((team) => ({
                value: team.id,
                label: team.name,
                disabled: team.id === teamBId,
              }))}
              onChange={setTeamAId}
            />
          </div>

          <div>
            <label htmlFor="team-b" className="label">
              Team B
            </label>
            <PremiumSelect
              id="team-b"
              value={teamBId}
              placeholder={
                teamsQuery.isLoading ? "Loading teams…" : "Select team B"
              }
              disabled={!tournamentSportId || teamsQuery.isLoading}
              options={teams.map((team) => ({
                value: team.id,
                label: team.name,
                disabled: team.id === teamAId,
              }))}
              onChange={setTeamBId}
            />
          </div>

          <div>
            <label htmlFor="venue" className="label">
              Venue
            </label>
            <input
              id="venue"
              value={venue}
              onChange={(event) => setVenue(event.target.value)}
              placeholder="e.g. Main Ground"
              className="input w-full"
            />
          </div>

          <div className="grid grid-cols-[1.4fr_1fr] gap-3">
            <div>
              <label htmlFor="match-date" className="label">
                Date
              </label>
              <DatePicker id="match-date" value={date} onChange={setDate} />
            </div>
            <div>
              <label htmlFor="match-time" className="label">
                Time
              </label>
              <input
                id="match-time"
                type="time"
                value={time}
                onChange={(event) => setTime(event.target.value)}
                className="input w-full"
              />
            </div>
          </div>
        </div>

        {tournamentSportId && !teamsQuery.isLoading && teams.length < 2 && (
          <p className="mt-4 text-sm font-semibold text-secondary">
            This tournament has fewer than 2 {mySport.name} teams. Add teams
            first from{" "}
            <Link to="/coordinator/teams" className="text-primary">
              Teams
            </Link>
            .
          </p>
        )}

        <div className="mt-6 flex flex-wrap gap-3">
          <button
            type="submit"
            disabled={createMutation.isPending}
            className="rounded-full bg-primary px-6 py-2.5 font-bold text-white transition hover:bg-primary-hover disabled:cursor-not-allowed disabled:opacity-50"
          >
            {createMutation.isPending ? "Creating…" : "Create match"}
          </button>
          <Link
            to="/coordinator/matches"
            className="rounded-full border border-line px-6 py-2.5 font-bold text-ink transition hover:bg-subtle"
          >
            Cancel
          </Link>
        </div>
      </form>
    </div>
  );
}