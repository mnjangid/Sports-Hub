import { useEffect, useMemo, useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useAppSelector } from "../../store/hooks";
import {
  addTeamMember,
  createTeam,
  deleteTeam,
  fetchAllActiveMemberships,
  fetchAllUniversityTeams,
  fetchMyAssignments,
  fetchTournaments,
  fetchUniversityMatchStatuses,
  getCoordinatorApiError,
  removeTeamMember,
  searchStudentsForTeam,
  updateTeamMemberRole,
  type CoordinatorStudentSearchItem,
  type CoordinatorTeam,
  type CoordinatorTeamMember,
} from "../../services/coordinatorService";
import PremiumSelect from "../../components/UI/PremiumSelect";

export default function CoordinatorTeamsPage() {
  const queryClient = useQueryClient();
  const user = useAppSelector((state) => state.auth.user);
  const universityId = user?.universityId ?? "";

  // Create Team state
  const [teamName, setTeamName] = useState("");
  const [tournamentId, setTournamentId] = useState("");
  const [createSearchInput, setCreateSearchInput] = useState("");
  const [createDebouncedSearch, setCreateDebouncedSearch] = useState("");
  const [selectedPlayers, setSelectedPlayers] = useState<
    CoordinatorStudentSearchItem[]
  >([]);
  const [createError, setCreateError] = useState<string | null>(null);
  const [createSuccess, setCreateSuccess] = useState<string | null>(null);

  // Manage Teams state
  const [selectedTeamId, setSelectedTeamId] = useState<string>("");
  const [addSearchInput, setAddSearchInput] = useState("");
  const [addDebouncedSearch, setAddDebouncedSearch] = useState("");
  const [pendingRemoveMember, setPendingRemoveMember] =
    useState<CoordinatorTeamMember | null>(null);
  const [deletingTeam, setDeletingTeam] = useState<CoordinatorTeam | null>(
    null,
  );
  const [deleteTeamError, setDeleteTeamError] = useState<string | null>(null);
  const [manageFeedback, setManageFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  useEffect(() => {
    const timer = setTimeout(() => {
      setCreateDebouncedSearch(createSearchInput.trim());
    }, 300);
    return () => clearTimeout(timer);
  }, [createSearchInput]);

  useEffect(() => {
    const timer = setTimeout(() => {
      setAddDebouncedSearch(addSearchInput.trim());
    }, 300);
    return () => clearTimeout(timer);
  }, [addSearchInput]);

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

  const teamsQuery = useQuery({
    queryKey: ["coordinator-teams", universityId],
    queryFn: () => fetchAllUniversityTeams(universityId),
    enabled: Boolean(universityId),
  });

  const membershipsQuery = useQuery({
    queryKey: ["coordinator-memberships", universityId],
    queryFn: () => fetchAllActiveMemberships(universityId),
    enabled: Boolean(universityId),
  });

  const matchStatusesQuery = useQuery({
    queryKey: ["coordinator-match-statuses", universityId],
    queryFn: () => fetchUniversityMatchStatuses(universityId),
    enabled: Boolean(universityId),
  });

  const createStudentsQuery = useQuery({
    queryKey: [
      "coordinator-student-search",
      "create",
      universityId,
      createDebouncedSearch,
    ],
    queryFn: () => searchStudentsForTeam(createDebouncedSearch, 1, 10),
    enabled: Boolean(universityId && mySport),
    retry: false,
  });

  // Only tournaments that include this coordinator's assigned sport.
  const myTournaments = useMemo(
    () =>
      (tournamentsQuery.data ?? []).filter((t) =>
        t.tournamentSports.some(
          (ts) => ts.sport.id === mySport?.id && ts.status === "ACTIVE",
        ),
      ),
    [tournamentsQuery.data, mySport?.id],
  );

  const selectedTournamentSportId = useMemo(() => {
    const t = myTournaments.find((item) => item.id === tournamentId);
    return (
      t?.tournamentSports.find(
        (ts) => ts.sport.id === mySport?.id && ts.status === "ACTIVE",
      )?.id ?? ""
    );
  }, [myTournaments, tournamentId, mySport?.id]);

  // All teams belonging to the coordinator's assigned sport.
  const myTeams: CoordinatorTeam[] = useMemo(
    () =>
      (teamsQuery.data ?? []).filter(
        (team) => team.tournamentSport?.sport?.id === mySport?.id,
      ),
    [teamsQuery.data, mySport?.id],
  );

  const activeTeam =
    myTeams.find((t) => t.id === selectedTeamId) ?? myTeams[0] ?? null;

  const addStudentsQuery = useQuery({
    queryKey: [
      "coordinator-student-search",
      "manage",
      universityId,
      addDebouncedSearch,
    ],
    queryFn: () => searchStudentsForTeam(addDebouncedSearch, 1, 10),
    enabled: Boolean(universityId && mySport && activeTeam),
    retry: false,
  });

  const membersByTeam = useMemo(() => {
    const map = new Map<string, CoordinatorTeamMember[]>();
    for (const m of membershipsQuery.data ?? []) {
      const list = map.get(m.teamId) ?? [];
      list.push(m);
      map.set(m.teamId, list);
    }
    return map;
  }, [membershipsQuery.data]);

  const activeTeamMembers = activeTeam
    ? membersByTeam.get(activeTeam.id) ?? []
    : [];
  const activeTeamCaptain = activeTeamMembers.find(
    (m) => m.teamRole === "CAPTAIN",
  );

  const refreshTeamData = () => {
    queryClient.invalidateQueries({
      queryKey: ["coordinator-teams", universityId],
    });
    queryClient.invalidateQueries({
      queryKey: ["coordinator-memberships", universityId],
    });
  };

  const createTeamMutation = useMutation({
    mutationFn: async () => {
      const created = await createTeam({
        tournamentId,
        tournamentSportId: selectedTournamentSportId,
        name: teamName.trim(),
      });

      const failedPlayers: string[] = [];
      for (const player of selectedPlayers) {
        try {
          await addTeamMember({
            teamId: created.id,
            userId: player.id,
            teamRole: "MEMBER",
          });
        } catch (err) {
          failedPlayers.push(
            `${player.fullName} (${getCoordinatorApiError(err, "failed")})`,
          );
        }
      }

      return { created, failedPlayers };
    },
    onSuccess: ({ created, failedPlayers }) => {
      setCreateError(null);
      if (failedPlayers.length > 0) {
        setCreateSuccess(
          `Team "${created.name}" created, but some players could not be added: ${failedPlayers.join("; ")}`,
        );
      } else {
        setCreateSuccess(
          `Team "${created.name}" created successfully${selectedPlayers.length > 0 ? ` with ${selectedPlayers.length} player(s)` : ""}.`,
        );
      }
      setTeamName("");
      setSelectedPlayers([]);
      setCreateSearchInput("");
      setCreateDebouncedSearch("");
      setSelectedTeamId(created.id);
      refreshTeamData();
    },
    onError: (err) => {
      setCreateError(getCoordinatorApiError(err, "Unable to create team."));
    },
  });

  const addMemberMutation = useMutation({
    mutationFn: (input: {
      teamId: string;
      userId: string;
      studentName: string;
      teamName: string;
    }) =>
      addTeamMember({
        teamId: input.teamId,
        userId: input.userId,
        teamRole: "MEMBER",
      }),

    onSuccess: (_created, variables) => {
      refreshTeamData();

      setManageFeedback({
        type: "success",
        text: `${variables.studentName} added to ${variables.teamName}.`,
      });
    },

    onError: (err) => {
      setManageFeedback({
        type: "error",
        text: getCoordinatorApiError(err, "Unable to add player to team."),
      });
    },
  });

  const removeMemberMutation = useMutation({
    mutationFn: (input: { membershipId: string; playerName: string }) =>
      removeTeamMember(input.membershipId),
    onSuccess: (_removed, variables) => {
      setPendingRemoveMember(null);
      refreshTeamData();
      setManageFeedback({
        type: "success",
        text: `${variables.playerName} removed from team.`,
      });
    },
    onError: (err) => {
      setPendingRemoveMember(null);
      setManageFeedback({
        type: "error",
        text: getCoordinatorApiError(err, "Unable to remove player."),
      });
    },
  });

  const assignCaptainMutation = useMutation({
    mutationFn: async (targetMembership: CoordinatorTeamMember) => {
      if (
        activeTeamCaptain &&
        activeTeamCaptain.id !== targetMembership.id
      ) {
        await updateTeamMemberRole(activeTeamCaptain.id, "MEMBER");
      }
      return updateTeamMemberRole(targetMembership.id, "CAPTAIN");
    },
    onSuccess: (_updated, targetMembership) => {
      setManageFeedback({
        type: "success",
        text: `${targetMembership.user.fullName} is now the team captain.`,
      });
      refreshTeamData();
    },
    onError: (err) => {
      setManageFeedback({
        type: "error",
        text: getCoordinatorApiError(err, "Unable to update team captain."),
      });
    },
  });

  const deleteTeamMutation = useMutation({
    mutationFn: (input: { teamId: string; teamName: string }) =>
      deleteTeam(input.teamId),
    onSuccess: (_data, variables) => {
      setDeletingTeam(null);
      setDeleteTeamError(null);
      setSelectedTeamId("");
      refreshTeamData();
      setManageFeedback({
        type: "success",
        text: `Team "${variables.teamName}" deleted successfully.`,
      });
    },
    onError: (err) => {
      setDeleteTeamError(
        getCoordinatorApiError(err, "Unable to delete team."),
      );
    },
  });

  const getTeamDeleteBlockReason = (teamId: string): string | null => {
    if (matchStatusesQuery.isLoading) {
      return "Checking match history before allowing deletion…";
    }
    if (matchStatusesQuery.isError) {
      return "Cannot verify match history right now.";
    }
    const teamMatches = (matchStatusesQuery.data ?? []).filter(
      (m) => m.teamAId === teamId || m.teamBId === teamId,
    );
    if (
      teamMatches.some(
        (m) => m.status === "LIVE" || m.status === "IN_PROGRESS",
      )
    ) {
      return "Cannot delete: this team is participating in an ongoing match.";
    }
    if (teamMatches.some((m) => m.status === "COMPLETED")) {
      return "Cannot delete: this team has already participated in a completed match.";
    }
    return null;
  };

  const handleCreateSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setCreateError(null);
    setCreateSuccess(null);
    createTeamMutation.reset();

    if (!tournamentId || !selectedTournamentSportId) {
      setCreateError("Please select an eligible tournament.");
      return;
    }

    if (!teamName.trim()) {
      setCreateError("Please enter a team name.");
      return;
    }

    createTeamMutation.mutate();
  };

  const toggleSelectedPlayer = (student: CoordinatorStudentSearchItem) => {
    setSelectedPlayers((prev) =>
      prev.some((p) => p.id === student.id)
        ? prev.filter((p) => p.id !== student.id)
        : [...prev, student],
    );
  };

  if (assignmentsQuery.isLoading) {
    return (
      <div className="space-y-6">
        <h1 className="font-display text-[30px] font-extrabold tracking-tight text-ink max-md:text-[25px]">
          Teams &amp; Players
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
          Teams &amp; Players
        </h1>
        <section className="max-w-[760px] rounded-2xl border border-line bg-white p-10 text-center">
          <h2 className="font-display text-2xl font-extrabold text-ink">
            No sport assigned yet
          </h2>
          <p className="mx-auto mt-2 max-w-[460px] text-sm leading-relaxed text-secondary">
            You can manage teams and players only for the sport assigned to you.
            Ask your university admin to assign you a sport first.
          </p>
        </section>
      </div>
    );
  }

  const createSearchResults = createStudentsQuery.data ?? [];
  const addSearchResults = addStudentsQuery.data ?? [];

  return (
    <div className="space-y-8">
      <div>
        <h1 className="font-display text-[30px] font-extrabold tracking-tight text-ink max-md:text-[25px]">
          Teams &amp; Players
        </h1>
        <p className="mt-1 flex flex-wrap items-center gap-2 text-sm text-secondary">
          Create and manage
          <span className="rounded-full bg-soft px-3 py-1 text-[13px] font-extrabold text-primary">
            {mySport.name}
          </span>
          squads and players across your university tournaments.
        </p>
      </div>

      {/* SECTION A: CREATE TEAM */}
      <section className="rounded-2xl border border-line bg-white p-[22px]">
        <div className="border-b border-line pb-4">
          <h2 className="font-display text-lg font-bold text-ink">
            Create Team
          </h2>
          <p className="mt-0.5 text-xs text-secondary">
            Form a new {mySport.name} team under an eligible tournament and
            optionally add players right away.
          </p>
        </div>

        {createError && (
          <div
            role="alert"
            className="mt-4 rounded-xl border border-live/20 bg-[#FDECEA] px-4 py-3 text-sm font-semibold text-live"
          >
            {createError}
          </div>
        )}

        {createSuccess && (
          <div
            role="status"
            className="mt-4 rounded-xl border border-primary/20 bg-soft px-4 py-3 text-sm font-semibold text-deep"
          >
            {createSuccess}
          </div>
        )}

        <form onSubmit={handleCreateSubmit} noValidate className="mt-5 space-y-5">
          <div className="grid grid-cols-3 gap-4 max-md:grid-cols-1">
            <div>
              <label htmlFor="create-team-name" className="label">
                Team Name *
              </label>
              <input
                id="create-team-name"
                type="text"
                value={teamName}
                onChange={(e) => {
                  setTeamName(e.target.value);
                  if (createError) setCreateError(null);
                }}
                placeholder="e.g. CSE Alpha"
                className="input"
                disabled={createTeamMutation.isPending}
                required
              />
            </div>

            <div>
              <label htmlFor="create-team-tournament" className="label">
                Tournament *
              </label>
              <PremiumSelect
                id="create-team-tournament"
                value={tournamentId}
                placeholder={
                  tournamentsQuery.isLoading
                    ? "Loading tournaments…"
                    : `Select ${mySport.name} tournament`
                }
                disabled={
                  tournamentsQuery.isLoading || createTeamMutation.isPending
                }
                options={myTournaments.map((t) => ({
                  value: t.id,
                  label: t.name,
                  hint: t.status.replaceAll("_", " "),
                }))}
                onChange={(value) => {
                  setTournamentId(value);
                  if (createError) setCreateError(null);
                }}
              />
            </div>

            <div>
              <label htmlFor="create-team-sport" className="label">
                Assigned Sport
              </label>
              <input
                id="create-team-sport"
                type="text"
                value={mySport.name}
                readOnly
                disabled
                className="input cursor-not-allowed bg-subtle font-bold text-ink"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4 max-lg:grid-cols-1">
            {/* Search Students */}
            <div>
              <label htmlFor="create-player-search" className="label">
                Search Players (Name, Email, or Roll Number)
              </label>
              <input
                id="create-player-search"
                type="search"
                value={createSearchInput}
                onChange={(e) => setCreateSearchInput(e.target.value)}
                placeholder="Search students..."
                className="input"
                disabled={createTeamMutation.isPending}
              />

              <div className="mt-2.5 max-h-52 overflow-y-auto rounded-xl border border-line bg-white">
                {createStudentsQuery.isLoading ? (
                  <p className="px-3.5 py-3 text-xs font-semibold text-secondary">
                    Searching students…
                  </p>
                ) : createStudentsQuery.isError ? (
                  <p className="px-3.5 py-3 text-xs font-semibold text-live">
                    {getCoordinatorApiError(
                      createStudentsQuery.error,
                      "Unable to search students.",
                    )}
                  </p>
                ) : createSearchResults.length === 0 ? (
                  <p className="px-3.5 py-3 text-xs text-secondary">
                    {createDebouncedSearch
                      ? `No students matched "${createDebouncedSearch}".`
                      : "No students found."}
                  </p>
                ) : (
                  <div className="divide-y divide-line">
                    {createSearchResults.map((student) => {
                      const isAdded = selectedPlayers.some(
                        (p) => p.id === student.id,
                      );
                      return (
                        <div
                          key={student.id}
                          className="flex items-center justify-between gap-2 px-3.5 py-2.5"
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
                          <button
                            type="button"
                            disabled={createTeamMutation.isPending}
                            onClick={() => toggleSelectedPlayer(student)}
                            className={`btn shrink-0 !px-3 !py-1.5 !text-xs ${isAdded ? "btn-outline" : "btn-primary"
                              }`}
                          >
                            {isAdded ? "Remove" : "Select"}
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>

            {/* Selected Players */}
            <div>
              <span className="label">
                Selected Players ({selectedPlayers.length})
              </span>
              <div className="min-h-[120px] max-h-64 overflow-y-auto rounded-xl border border-line bg-subtle p-3">
                {selectedPlayers.length === 0 ? (
                  <p className="py-6 text-center text-xs text-secondary">
                    No players selected yet. You can select students from the
                    search list or add them later.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {selectedPlayers.map((player) => (
                      <div
                        key={player.id}
                        className="flex items-center justify-between gap-2 rounded-xl border border-line bg-white px-3 py-2"
                      >
                        <div className="min-w-0">
                          <p className="truncate text-sm font-bold text-ink">
                            {player.fullName}
                          </p>
                          <p className="truncate text-xs text-secondary">
                            {player.email}
                            {player.rollNumber ? ` · ${player.rollNumber}` : ""}
                          </p>
                        </div>
                        <button
                          type="button"
                          disabled={createTeamMutation.isPending}
                          onClick={() => toggleSelectedPlayer(player)}
                          className="text-xs font-bold text-live hover:underline"
                        >
                          Remove
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>

          <div className="flex justify-end border-t border-line pt-4">
            <button
              type="submit"
              disabled={createTeamMutation.isPending || myTournaments.length === 0}
              className="btn btn-primary disabled:cursor-not-allowed disabled:opacity-65"
            >
              {createTeamMutation.isPending ? "Creating Team..." : "Create Team"}
            </button>
          </div>
        </form>
      </section>

      {/* SECTION B: MANAGE TEAMS */}
      <section className="space-y-4">
        <div>
          <h2 className="font-display text-xl font-extrabold text-ink">
            Manage {mySport.name} Teams ({myTeams.length})
          </h2>
          <p className="mt-0.5 text-xs text-secondary">
            Select a team to view its roster, add/remove players, or assign its
            captain.
          </p>
        </div>

        {teamsQuery.isLoading || membershipsQuery.isLoading ? (
          <p className="text-sm font-semibold text-secondary">Loading teams…</p>
        ) : teamsQuery.isError ? (
          <div
            role="alert"
            className="rounded-xl border border-live/20 bg-[#FDECEA] px-4 py-3 text-sm font-semibold text-live"
          >
            {getCoordinatorApiError(teamsQuery.error, "Unable to load teams.")}
          </div>
        ) : myTeams.length === 0 ? (
          <div className="rounded-2xl border border-line bg-white p-10 text-center">
            <h3 className="font-display text-lg font-extrabold text-ink">
              No {mySport.name} teams yet
            </h3>
            <p className="mt-1 text-sm text-secondary">
              Use the Create Team form above to register your first{" "}
              {mySport.name} squad.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-[1fr_1.55fr] gap-[18px] max-lg:grid-cols-1">
            {/* Teams List */}
            <div className="space-y-2.5 self-start">
              {myTeams.map((team) => {
                const members = membersByTeam.get(team.id) ?? [];
                const captain = members.find((m) => m.teamRole === "CAPTAIN");
                const isSelected = activeTeam?.id === team.id;

                return (
                  <button
                    key={team.id}
                    type="button"
                    onClick={() => {
                      setSelectedTeamId(team.id);
                      setPendingRemoveMember(null);
                      setManageFeedback(null);
                    }}
                    className={`w-full rounded-2xl border p-4 text-left transition ${isSelected
                      ? "border-primary bg-soft"
                      : "border-line bg-white hover:bg-subtle"
                      }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="font-display text-base font-extrabold text-ink">
                          {team.name}
                        </p>
                        <p className="mt-0.5 text-xs font-semibold text-secondary">
                          {team.tournament.name} · {team.tournamentSport.sport.name}
                        </p>
                      </div>
                      <span className="chip shrink-0">
                        {members.length} players
                      </span>
                    </div>
                    <p className="mt-2.5 text-xs font-semibold text-body">
                      Captain:{" "}
                      <strong className="text-ink">
                        {captain ? captain.user.fullName : "Not assigned"}
                      </strong>
                    </p>
                  </button>
                );
              })}
            </div>

            {/* Selected Team Details & Roster */}
            {activeTeam && (() => {
              const deleteBlockReason = getTeamDeleteBlockReason(activeTeam.id);
              return (
              <div className="space-y-[18px]">
                <div className="rounded-2xl border border-line bg-white p-[22px]">
                  <div className="flex flex-wrap items-start justify-between gap-3 border-b border-line pb-4">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="chip">
                          {activeTeam.tournamentSport.sport.name}
                        </span>
                        <span className="text-xs font-semibold text-secondary">
                          {activeTeam.tournament.name}
                        </span>
                      </div>
                      <h3 className="mt-2 font-display text-xl font-extrabold text-ink">
                        {activeTeam.name}
                      </h3>
                      <p className="mt-1 text-xs font-semibold text-secondary">
                        Captain:{" "}
                        <strong className="text-ink">
                          {activeTeamCaptain
                            ? activeTeamCaptain.user.fullName
                            : "None assigned"}
                        </strong>
                        {" · "}
                        {activeTeamMembers.length} active member(s)
                      </p>
                      {deleteBlockReason && (
                        <p className="mt-2 text-xs font-semibold text-live">
                          {deleteBlockReason}
                        </p>
                      )}
                    </div>

                    <button
                      type="button"
                      disabled={
                        Boolean(deleteBlockReason) ||
                        deleteTeamMutation.isPending
                      }
                      onClick={() => {
                        deleteTeamMutation.reset();
                        setDeleteTeamError(null);
                        setManageFeedback(null);
                        setDeletingTeam(activeTeam);
                      }}
                      title={deleteBlockReason ?? "Delete team"}
                      className="btn btn-outline !px-3.5 !py-2 !text-xs !text-live hover:!bg-[#FDECEA] disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      Delete Team
                    </button>
                  </div>

                  {manageFeedback && (
                    <div
                      role={manageFeedback.type === "error" ? "alert" : "status"}
                      className={`mt-4 rounded-xl border px-4 py-3 text-sm font-semibold ${manageFeedback.type === "error"
                        ? "border-live/20 bg-[#FDECEA] text-live"
                        : "border-primary/20 bg-soft text-deep"
                        }`}
                    >
                      {manageFeedback.text}
                    </div>
                  )}

                  {activeTeamMembers.length === 0 ? (
                    <p className="mt-4 text-sm text-secondary">
                      No active players in this team yet. Add students below.
                    </p>
                  ) : (
                    <div className="mt-3 divide-y divide-line">
                      {activeTeamMembers.map((member) => {
                        const isCaptain = member.teamRole === "CAPTAIN";
                        const isConfirmingRemove =
                          pendingRemoveMember?.id === member.id;
                        const isBusy =
                          assignCaptainMutation.isPending ||
                          removeMemberMutation.isPending;

                        return (
                          <div key={member.id} className="py-3 last:pb-0">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div>
                                <div className="flex items-center gap-2">
                                  <p className="text-sm font-bold text-ink">
                                    {member.user.fullName}
                                  </p>
                                  {isCaptain && (
                                    <span className="chip">CAPTAIN</span>
                                  )}
                                  {member.teamRole === "VICE_CAPTAIN" && (
                                    <span className="rounded-full bg-subtle px-2.5 py-0.5 text-[11px] font-bold text-secondary">
                                      VICE CAPTAIN
                                    </span>
                                  )}
                                </div>
                              </div>

                              <div className="flex flex-wrap items-center gap-2">
                                {!isCaptain && (
                                  <button
                                    type="button"
                                    disabled={isBusy}
                                    onClick={() => {
                                      setManageFeedback(null);
                                      assignCaptainMutation.mutate(member);
                                    }}
                                    className="btn btn-outline !px-3 !py-1.5 !text-xs disabled:opacity-60"
                                  >
                                    {activeTeamCaptain
                                      ? "Make Captain"
                                      : "Assign Captain"}
                                  </button>
                                )}
                                {!isConfirmingRemove && (
                                  <button
                                    type="button"
                                    disabled={isBusy}
                                    onClick={() => {
                                      setManageFeedback(null);
                                      setPendingRemoveMember(member);
                                    }}
                                    className="btn btn-outline !px-3 !py-1.5 !text-xs !text-live hover:!bg-[#FDECEA] disabled:opacity-60"
                                  >
                                    Remove
                                  </button>
                                )}
                              </div>
                            </div>

                            {isConfirmingRemove && (
                              <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-live/20 bg-[#FDECEA] px-3.5 py-2.5">
                                <p className="text-xs font-semibold text-live">
                                  Remove {member.user.fullName} from{" "}
                                  {activeTeam.name}?
                                </p>
                                <div className="flex gap-2">
                                  <button
                                    type="button"
                                    disabled={removeMemberMutation.isPending}
                                    onClick={() =>
                                      removeMemberMutation.mutate({
                                        membershipId: member.id,
                                        playerName: member.user.fullName,
                                      })
                                    }
                                    className="btn !bg-live !px-3 !py-1.5 !text-xs !text-white disabled:opacity-65"
                                  >
                                    {removeMemberMutation.isPending
                                      ? "Removing..."
                                      : "Confirm"}
                                  </button>
                                  <button
                                    type="button"
                                    disabled={removeMemberMutation.isPending}
                                    onClick={() => setPendingRemoveMember(null)}
                                    className="btn btn-outline !px-3 !py-1.5 !text-xs"
                                  >
                                    Cancel
                                  </button>
                                </div>
                              </div>
                            )
                            }
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Add Player to Selected Team */}
                <div className="rounded-2xl border border-line bg-white p-[22px]">
                  <h4 className="font-display text-base font-bold text-ink">
                    Add Player to {activeTeam.name}
                  </h4>
                  <p className="mt-0.5 text-xs text-secondary">
                    Search registered university students to add to this squad.
                  </p>

                  <div className="mt-3">
                    <label htmlFor="manage-player-search" className="label">
                      Search Students
                    </label>
                    <input
                      id="manage-player-search"
                      type="search"
                      value={addSearchInput}
                      onChange={(e) => setAddSearchInput(e.target.value)}
                      placeholder="Search by name, email, or roll number..."
                      className="input"
                      disabled={addMemberMutation.isPending}
                    />
                  </div>

                  <div className="mt-3 max-h-52 overflow-y-auto rounded-xl border border-line bg-white">
                    {addStudentsQuery.isLoading ? (
                      <p className="px-3.5 py-3 text-xs font-semibold text-secondary">
                        Searching students…
                      </p>
                    ) : addStudentsQuery.isError ? (
                      <p className="px-3.5 py-3 text-xs font-semibold text-live">
                        {getCoordinatorApiError(
                          addStudentsQuery.error,
                          "Unable to search students.",
                        )}
                      </p>
                    ) : addSearchResults.length === 0 ? (
                      <p className="px-3.5 py-3 text-xs text-secondary">
                        {addDebouncedSearch
                          ? `No students matched "${addDebouncedSearch}".`
                          : "No students found."}
                      </p>
                    ) : (
                      <div className="divide-y divide-line">
                        {addSearchResults.map((student) => {
                          const alreadyInTeam = activeTeamMembers.some(
                            (m) => m.userId === student.id,
                          );
                          return (
                            <div
                              key={student.id}
                              className="flex items-center justify-between gap-2 px-3.5 py-2.5"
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
                              <button
                                type="button"
                                disabled={
                                  alreadyInTeam || addMemberMutation.isPending
                                }
                                onClick={() => {
                                  setManageFeedback(null);
                                  addMemberMutation.mutate({
                                    teamId: activeTeam.id,
                                    userId: student.id,
                                    studentName: student.fullName,
                                    teamName: activeTeam.name,
                                  });
                                }}
                                className={`btn shrink-0 !px-3 !py-1.5 !text-xs ${alreadyInTeam
                                  ? "btn-outline cursor-not-allowed opacity-60"
                                  : "btn-primary"
                                  }`}
                              >
                                {alreadyInTeam ? "In Team" : "Add Player"}
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>
              </div>
              );
            })()}
          </div>
        )
        }
      </section >

      {/* Delete Team Confirmation Dialog */}
      {deletingTeam && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-ink/40 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-team-title"
        >
          <div className="w-full max-w-[460px] rounded-[20px] border border-line bg-white p-6 shadow-menu">
            <h2
              id="delete-team-title"
              className="font-display text-xl font-extrabold text-ink"
            >
              Delete &ldquo;{deletingTeam.name}&rdquo;?
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-secondary">
              This action is permanent and cannot be undone. Deleting a team
              removes its team membership records as handled by the backend,
              and teams with existing players or match history cannot be
              deleted.
            </p>

            {deleteTeamError && (
              <div
                role="alert"
                className="mt-4 rounded-xl border border-live/20 bg-[#FDECEA] px-4 py-3 text-sm font-semibold text-live"
              >
                {deleteTeamError}
              </div>
            )}

            <div className="mt-6 flex flex-wrap justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeletingTeam(null)}
                disabled={deleteTeamMutation.isPending}
                className="btn btn-outline !px-4 !py-2.5 !text-sm"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() =>
                  deleteTeamMutation.mutate({
                    teamId: deletingTeam.id,
                    teamName: deletingTeam.name,
                  })
                }
                disabled={deleteTeamMutation.isPending}
                className="btn !bg-live !px-5 !py-2.5 !text-sm !text-white hover:opacity-90 disabled:opacity-65"
              >
                {deleteTeamMutation.isPending ? "Deleting..." : "Delete Team"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div >
  );
}
