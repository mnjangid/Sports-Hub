import { Prisma } from "../../generated/prisma/client.js";
import { prisma } from "../db/prisma.js";
import { AppError } from "../utils/appError.js";
import { requireValidUuid } from "../utils/validation.js";

type ExtraType = "WIDE" | "NO_BALL" | "BYE" | "LEG_BYE" | "PENALTY";

type ScoreEventType = "DELIVERY" | "PENALTY_RUNS" | "RETIRED_HURT";

type DismissalType =
  | "BOWLED"
  | "CAUGHT"
  | "LBW"
  | "RUN_OUT"
  | "STUMPED"
  | "HIT_WICKET"
  | "HIT_BALL_TWICE"
  | "OBSTRUCTING_FIELD"
  | "TIMED_OUT"
  | "RETIRED_OUT"
  | "OTHER";

interface CreateScoreEventInput {
  inningsId: string;

  strikerId?: string | null;
  nonStrikerId?: string | null;
  bowlerId?: string | null;

  runsOffBat: number;
  extras: number;
  completedRuns?: number;
  battersCrossed?: boolean;

  extraType?: ExtraType | null;
  eventType?: ScoreEventType;

  dismissedPlayerId?: string | null;
  dismissalType?: DismissalType | null;
  incomingBatterId?: string | null;
  fielderId?: string | null;
  assistFielderId?: string | null;
}

interface UpdateScoreEventInput {
  runsOffBat?: number;
  extras?: number;
  reason: string;
}

function isSerializationConflict(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === "P2034"
  );
}

export async function withSerializationRetry<T>(
  operation: () => Promise<T>,
  maxRetries = 3,
): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    try {
      return await operation();
    } catch (error) {
      if (!isSerializationConflict(error) || attempt >= maxRetries) {
        throw error;
      }

      // Short delay before retrying.
      await new Promise((resolve) => setTimeout(resolve, 100 * (attempt + 1)));
    }
  }
}

interface BattingPair {
  strikerId: string;
  nonStrikerId: string;
}

interface StrikeRotationInput {
  strikerId: string;
  nonStrikerId: string;
  completedRuns: number;
  isLegalDelivery: boolean;
  totalBallsBefore: number;
  dismissedPlayerId: string | null;
  dismissalType: DismissalType | null;
  battersCrossed: boolean;
  incomingBatterId: string | null;
  wicketsBefore: number;
  maxWickets: number;
}

function validateDeliveryRunConsistency(input: {
  runsOffBat: number;
  extras: number;
  completedRuns: number;
  extraType: ExtraType | null;
  dismissalType: DismissalType | null;
}) {
  const { runsOffBat, extras, completedRuns, extraType, dismissalType } = input;

  if (
    (extraType === "WIDE" || extraType === "NO_BALL") &&
    completedRuns > runsOffBat + extras - 1
  ) {
    throw new AppError(
      400,
      "Completed runs cannot exceed runs available after the wide or no-ball penalty.",
    );
  }

  if (!dismissalType) {
    return;
  }

  const penaltyRuns =
    extraType === "WIDE" || extraType === "NO_BALL" ? 1 : 0;

  if (
    dismissalType === "RUN_OUT" ||
    dismissalType === "OBSTRUCTING_FIELD"
  ) {
    if (runsOffBat + extras !== completedRuns + penaltyRuns) {
      throw new AppError(
        400,
        "Runs for run-out or obstructing-the-field must match completed runs plus any wide or no-ball penalty.",
      );
    }
  } else if (runsOffBat + extras !== penaltyRuns || completedRuns !== 0) {
    throw new AppError(
      400,
      "Only the 1-run wide or no-ball penalty is allowed on this dismissal.",
    );
  }
}

export function calculateCreditedRuns(input: {
  eventType: ScoreEventType;
  runsOffBat: number;
  extras: number;
}): number {
  const { eventType, runsOffBat, extras } = input;

  // Penalty-run events
  if (eventType === "PENALTY_RUNS") {
    return extras;
  }

  // Delivery runs = batter runs + all extras.
  return runsOffBat + extras;
}

function calculateNextBattingPair(input: StrikeRotationInput): BattingPair | null {
  const {
    strikerId,
    nonStrikerId,
    completedRuns,
    isLegalDelivery,
    totalBallsBefore,
    dismissedPlayerId,
    incomingBatterId,
    wicketsBefore,
    maxWickets,
  } = input;

  let nextStrikerId = strikerId;
  let nextNonStrikerId = nonStrikerId;

  // All-out: no batting pair remains.
  if (dismissedPlayerId && wicketsBefore + 1 >= maxWickets) {
    return null;
  }

  // Handle wicket: incoming batter takes strike and surviving batter moves to non-striker.
  if (dismissedPlayerId) {
    if (!incomingBatterId) {
      throw new AppError(400, "Incoming batter is required.");
    }

    if (dismissedPlayerId === strikerId) {
      nextStrikerId = incomingBatterId;
      nextNonStrikerId = nonStrikerId;
    } else if (dismissedPlayerId === nonStrikerId) {
      nextStrikerId = incomingBatterId;
      nextNonStrikerId = strikerId;
    } else {
      throw new AppError(400, "Dismissed player is not part of the current batting pair.");
    }
  } else {
    // Odd completed runs: swap ends.
    if (completedRuns % 2 !== 0) {
      [nextStrikerId, nextNonStrikerId] = [
        nextNonStrikerId,
        nextStrikerId,
      ];
    }
  }

  // End of over: swap ends.
  const overEnded =
    isLegalDelivery && (totalBallsBefore + 1) % 6 === 0;

  if (overEnded) {
    [nextStrikerId, nextNonStrikerId] = [
      nextNonStrikerId,
      nextStrikerId,
    ];
  }

  return {
    strikerId: nextStrikerId,
    nonStrikerId: nextNonStrikerId,
  };
}

export function computeDefaultMaxOversPerBowler(
  totalOvers: number,
  playersPerSide: number,
): number {
  return Math.max(
    Math.ceil(totalOvers / 5),
    Math.ceil(totalOvers / playersPerSide),
  );
}

export function validateMaxOversPerBowler(
  maxOversPerBowler: number,
  totalOvers: number,
  playersPerSide: number,
) {
  if (!Number.isInteger(maxOversPerBowler) || maxOversPerBowler < 1) {
    throw new AppError(400, "maxOversPerBowler must be a positive integer");
  }

  if (maxOversPerBowler > totalOvers) {
    throw new AppError(400, "maxOversPerBowler cannot exceed totalOvers");
  }

  if (maxOversPerBowler * playersPerSide < totalOvers) {
    throw new AppError(
      400,
      "maxOversPerBowler * playersPerSide must be at least totalOvers",
    );
  }
}

export function resolveEffectiveInningsLimits(params: {
  inningsNumber: number;
  oversLimit: number | null;
  maxOversPerBowler: number | null;
  innings1OversLimit?: number | null;
  innings1MaxOversPerBowler?: number | null;
  matchTotalOvers: number | null;
  matchMaxOversPerBowler: number | null;
  playersPerSide: number;
}) {
  const {
    inningsNumber,
    oversLimit,
    maxOversPerBowler,
    innings1OversLimit = null,
    innings1MaxOversPerBowler = null,
    matchTotalOvers,
    matchMaxOversPerBowler,
    playersPerSide,
  } = params;

  const effectiveOversLimit =
    oversLimit ??
    (inningsNumber === 2 ? innings1OversLimit : null) ??
    matchTotalOvers;

  let effectiveMaxOversPerBowler: number | null;
  if (maxOversPerBowler !== null) {
    effectiveMaxOversPerBowler = maxOversPerBowler;
  } else if (oversLimit !== null) {
    effectiveMaxOversPerBowler = computeDefaultMaxOversPerBowler(
      oversLimit,
      playersPerSide,
    );
  } else if (inningsNumber === 2 && innings1OversLimit !== null) {
    effectiveMaxOversPerBowler =
      innings1MaxOversPerBowler ??
      computeDefaultMaxOversPerBowler(innings1OversLimit, playersPerSide);
  } else {
    effectiveMaxOversPerBowler =
      (inningsNumber === 2 ? innings1MaxOversPerBowler : null) ??
      matchMaxOversPerBowler;
  }

  return {
    effectiveOversLimit,
    effectiveMaxOversPerBowler,
  };
}

export interface MatchResultComputation {
  winnerTeamId: string | null;
  resultDescription: string;
}

export function computeCricketMatchResult(params: {
  innings1TotalRuns: number;
  innings1BattingTeamName: string;
  innings1BattingTeamId: string;
  innings2TotalRuns: number;
  innings2Wickets: number;
  innings2BattingTeamName: string;
  innings2BattingTeamId: string;
  playersPerSide: number;
  targetRuns?: number | null;
}): MatchResultComputation {
  const {
    innings1TotalRuns,
    innings1BattingTeamName,
    innings1BattingTeamId,
    innings2TotalRuns,
    innings2Wickets,
    innings2BattingTeamName,
    innings2BattingTeamId,
    playersPerSide,
    targetRuns = null,
  } = params;

  const parScore = targetRuns !== null ? targetRuns - 1 : innings1TotalRuns;

  if (innings2TotalRuns > parScore) {
    const wicketsRemaining = playersPerSide - 1 - innings2Wickets;
    return {
      winnerTeamId: innings2BattingTeamId,
      resultDescription: `${innings2BattingTeamName} won by ${wicketsRemaining} wickets`,
    };
  }

  if (innings2TotalRuns < parScore) {
    const runMargin = parScore - innings2TotalRuns;
    return {
      winnerTeamId: innings1BattingTeamId,
      resultDescription: `${innings1BattingTeamName} won by ${runMargin} runs`,
    };
  }

  return {
    winnerTeamId: null,
    resultDescription: "Match tied",
  };
}

export async function validatePlayersInMatchLineupIfConfigured(
  tx: Prisma.TransactionClient,
  params: {
    matchId: string;
    teamId: string;
    playerIds: string[];
    roleLabel: string;
  },
) {
  const { matchId, teamId, playerIds, roleLabel } = params;
  if (playerIds.length === 0) return;

  const lineupCount = await tx.matchLineupPlayer.count({
    where: { matchId, teamId },
  });

  // Matches already started without an XI keep the active TeamMembership check only.
  if (lineupCount === 0) {
    return;
  }

  const uniquePlayerIds = Array.from(new Set(playerIds));
  const matchedCount = await tx.matchLineupPlayer.count({
    where: {
      matchId,
      teamId,
      userId: { in: uniquePlayerIds },
    },
  });

  if (matchedCount !== uniquePlayerIds.length) {
    throw new AppError(
      400,
      `${roleLabel} must be in the team's selected playing XI.`,
    );
  }
}

export interface OverHistorySummary {
  oversBowledByBowler: Map<string, Set<number>>;
  bowlersInOver: Map<number, Set<string>>;
}

export function summarizeInningsOverHistory(
  deliveries: Array<{ bowlerId: string | null; isLegalDelivery: boolean }>,
): OverHistorySummary {
  const oversBowledByBowler = new Map<string, Set<number>>();
  const bowlersInOver = new Map<number, Set<string>>();
  let legalBallsBefore = 0;

  for (const delivery of deliveries) {
    const overIndex = Math.floor(legalBallsBefore / 6);
    if (delivery.bowlerId) {
      let bowlerOvers = oversBowledByBowler.get(delivery.bowlerId);
      if (!bowlerOvers) {
        bowlerOvers = new Set<number>();
        oversBowledByBowler.set(delivery.bowlerId, bowlerOvers);
      }
      bowlerOvers.add(overIndex);

      let overBowlers = bowlersInOver.get(overIndex);
      if (!overBowlers) {
        overBowlers = new Set<string>();
        bowlersInOver.set(overIndex, overBowlers);
      }
      overBowlers.add(delivery.bowlerId);
    }

    if (delivery.isLegalDelivery) {
      legalBallsBefore += 1;
    }
  }

  return { oversBowledByBowler, bowlersInOver };
}

export async function validateBowlerEligibilityForInnings(
  tx: Prisma.TransactionClient,
  params: {
    inningsId: string;
    bowlerId: string;
    totalBalls: number;
    maxOversPerBowler: number | null;
  },
) {
  const { inningsId, bowlerId, totalBalls, maxOversPerBowler } = params;

  const deliveries = await tx.scoreEvent.findMany({
    where: {
      inningsId,
      eventType: "DELIVERY",
      isUndone: false,
    },
    orderBy: { sequenceNumber: "asc" },
    select: {
      bowlerId: true,
      isLegalDelivery: true,
    },
  });

  const { oversBowledByBowler, bowlersInOver } =
    summarizeInningsOverHistory(deliveries);

  const currentOverIndex = Math.floor(totalBalls / 6);
  const previousOverIndex = currentOverIndex - 1;

  if (previousOverIndex >= 0) {
    const previousOverBowlers = bowlersInOver.get(previousOverIndex);
    if (previousOverBowlers?.has(bowlerId)) {
      throw new AppError(
        409,
        "A bowler who bowled in the previous over cannot bowl the next over.",
      );
    }
  }

  if (maxOversPerBowler !== null) {
    const bowlerOvers = oversBowledByBowler.get(bowlerId);
    const alreadyCountedThisOver = bowlerOvers?.has(currentOverIndex) ?? false;
    if (!alreadyCountedThisOver && (bowlerOvers?.size ?? 0) >= maxOversPerBowler) {
      throw new AppError(
        409,
        "Bowler has already reached the maximum overs per bowler limit.",
      );
    }
  }
}

export async function createScoreEvent(input: CreateScoreEventInput) {
  const {
    inningsId,
    bowlerId = null,
    runsOffBat,
    extras,
    completedRuns = 0,
    battersCrossed = false,
    extraType = null,
    eventType = "DELIVERY",
    dismissedPlayerId = null,
    dismissalType = null,
    incomingBatterId = null,
    fielderId = null,
    assistFielderId = null,
  } = input;

  const validInningsId = requireValidUuid(inningsId, "inningsId");

  // 1. Basic validation

  if (!Number.isInteger(runsOffBat) || runsOffBat < 0) {
    throw new AppError(400, "Runs off bat must be a non-negative integer.");
  }

  if (!Number.isInteger(extras) || extras < 0) {
    throw new AppError(400, "Extras must be a non-negative integer.");
  }

  // Validate completed runs
  if (!Number.isInteger(completedRuns) || completedRuns < 0) {
    throw new AppError(400, "Completed runs must be a non-negative integer.");
  }

  if (completedRuns > runsOffBat + extras) {
    throw new AppError(400, "Completed runs cannot exceed total runs scored.");
  }

  if (eventType === "PENALTY_RUNS" && completedRuns !== 0) {
    throw new AppError(400, "Penalty runs cannot have completed runs.");
  }

  if (typeof battersCrossed !== "boolean") {
    throw new AppError(400, "battersCrossed must be a boolean.");
  }

  if (battersCrossed && dismissalType !== "RUN_OUT") {
    throw new AppError(
      400,
      "Batters crossed information is only applicable to run outs.",
    );
  }

  if (eventType !== "DELIVERY" && eventType !== "PENALTY_RUNS") {
    throw new AppError(400, "Invalid score event type.");
  }

  if (Boolean(dismissedPlayerId) !== Boolean(dismissalType)) {
    throw new AppError(
      400,
      "Dismissed player and dismissal type must be provided together.",
    );
  }

  //   if (dismissedPlayerId && !incomingBatterId) {
  //     throw new Error("Incoming batter is required when a wicket falls.");
  //   }

  if (!dismissedPlayerId && incomingBatterId) {
    throw new AppError(400, "Incoming batter cannot be provided without a dismissal.");
  }

  if (fielderId) requireValidUuid(fielderId, "fielderId");
  if (assistFielderId) requireValidUuid(assistFielderId, "assistFielderId");

  if (assistFielderId && !fielderId) {
    throw new AppError(400, "assistFielderId requires fielderId.");
  }

  if (fielderId && assistFielderId && fielderId === assistFielderId) {
    throw new AppError(
      400,
      "fielderId and assistFielderId must be different players.",
    );
  }

  if (eventType !== "DELIVERY" || !dismissalType) {
    if (fielderId || assistFielderId) {
      throw new AppError(
        400,
        "Fielder details are only allowed on caught, stumped, or run-out dismissals.",
      );
    }
  } else if (dismissalType === "CAUGHT" || dismissalType === "STUMPED") {
    if (!fielderId) {
      throw new AppError(
        400,
        "fielderId is required for caught and stumped dismissals.",
      );
    }
    if (assistFielderId) {
      throw new AppError(
        400,
        "assistFielderId is only allowed for run-out dismissals.",
      );
    }
  } else if (dismissalType !== "RUN_OUT") {
    if (fielderId || assistFielderId) {
      throw new AppError(
        400,
        "Fielder details are not allowed for this dismissal type.",
      );
    }
  }

  // 2. Validate penalty runs

  if (eventType === "PENALTY_RUNS") {
    if (extraType !== "PENALTY" || extras <= 0 || runsOffBat !== 0) {
      throw new AppError(
        400,
        "Penalty runs require extraType PENALTY, positive extras and zero runs off bat.",
      );
    }

    if (
      (input.strikerId ?? null) !== null ||
      (input.nonStrikerId ?? null) !== null ||
      bowlerId !== null
    ) {
      throw new AppError(
        400,
        "Penalty run events must not contain striker, non-striker or bowler.",
      );
    }

    if (dismissedPlayerId || dismissalType) {
      throw new AppError(400, "Penalty run events cannot record a dismissal.");
    }
  }

  // 3. Validate normal delivery

  if (eventType === "DELIVERY") {
    if (bowlerId !== null) {
      requireValidUuid(bowlerId, "bowlerId");
    }
    if (dismissedPlayerId) requireValidUuid(dismissedPlayerId, "dismissedPlayerId");
    if (incomingBatterId) requireValidUuid(incomingBatterId, "incomingBatterId");

    if (extraType === "PENALTY") {
      throw new AppError(400, "PENALTY extras must use the PENALTY_RUNS event type.");
    }

    if (extraType === null && extras !== 0) {
      throw new AppError(400, "Extras must be zero when no extra type is specified.");
    }

    if (extraType !== null && extras < 1) {
      throw new AppError(
        400,
        "Extras must be at least 1 when an extra type is specified.",
      );
    }

    if (
      (extraType === "WIDE" ||
        extraType === "BYE" ||
        extraType === "LEG_BYE") &&
      runsOffBat !== 0
    ) {
      throw new AppError(
        400,
        "Runs off bat must be zero for wide, bye and leg-bye deliveries.",
      );
    }

    if (extraType === "NO_BALL" && extras < 1) {
      throw new AppError(400, "A no-ball must include at least 1 extra run.");
    }

    //  Validate dismissal according to cricket laws.

    if (dismissalType) {
      const normalDismissals: DismissalType[] = [
        "BOWLED",
        "CAUGHT",
        "LBW",
        "RUN_OUT",
        "STUMPED",
        "HIT_WICKET",
        "HIT_BALL_TWICE",
        "OBSTRUCTING_FIELD",
      ];

      const wideDismissals: DismissalType[] = [
        "RUN_OUT",
        "STUMPED",
        "HIT_WICKET",
        "OBSTRUCTING_FIELD",
      ];

      const noBallDismissals: DismissalType[] = [
        "RUN_OUT",
        "HIT_BALL_TWICE",
        "OBSTRUCTING_FIELD",
      ];

      let allowedDismissals = normalDismissals;

      if (extraType === "WIDE") {
        allowedDismissals = wideDismissals;
      } else if (extraType === "NO_BALL") {
        allowedDismissals = noBallDismissals;
      }

      if (!allowedDismissals.includes(dismissalType)) {
        throw new AppError(
          400,
          `Dismissal type ${dismissalType} is not permitted on this delivery.`,
        );
      }
    }

    validateDeliveryRunConsistency({
      runsOffBat,
      extras,
      completedRuns,
      extraType,
      dismissalType,
    });
  }

  const totalRuns = runsOffBat + extras;

  // Penalty events and wide/no-ball deliveries are not legal balls.
  const isLegalDelivery =
    eventType === "DELIVERY" && extraType !== "WIDE" && extraType !== "NO_BALL";

  const creditedRuns = calculateCreditedRuns({
    eventType,
    runsOffBat,
    extras,
  });

  // 4. Database transaction

  return withSerializationRetry(() =>
    prisma.$transaction(
      async (tx) => {
        const innings = await tx.innings.findUnique({
          where: { id: validInningsId },
          include: {
            match: true,
            battingTeam: { select: { name: true } },
          },
        });

        if (!innings) {
          throw new AppError(404, "Innings not found.");
        }

        let innings1ForContext: {
          totalRuns: number;
          oversLimit: number | null;
          maxOversPerBowler: number | null;
          battingTeamId: string;
          battingTeam: { name: string };
        } | null = null;

        if (innings.inningsNumber === 2) {
          innings1ForContext = await tx.innings.findUnique({
            where: {
              matchId_inningsNumber: {
                matchId: innings.matchId,
                inningsNumber: 1,
              },
            },
            select: {
              totalRuns: true,
              oversLimit: true,
              maxOversPerBowler: true,
              battingTeamId: true,
              battingTeam: { select: { name: true } },
            },
          });
        }

        const { effectiveOversLimit, effectiveMaxOversPerBowler } =
          resolveEffectiveInningsLimits({
            inningsNumber: innings.inningsNumber,
            oversLimit: innings.oversLimit ?? null,
            maxOversPerBowler: innings.maxOversPerBowler ?? null,
            innings1OversLimit: innings1ForContext?.oversLimit ?? null,
            innings1MaxOversPerBowler:
              innings1ForContext?.maxOversPerBowler ?? null,
            matchTotalOvers: innings.match.totalOvers,
            matchMaxOversPerBowler: innings.match.maxOversPerBowler,
            playersPerSide: innings.match.playersPerSide,
          });

        if (
          effectiveOversLimit === null ||
          !Number.isInteger(effectiveOversLimit) ||
          effectiveOversLimit <= 0
        ) {
          throw new AppError(
            409,
            "Match totalOvers must be set before scoring.",
          );
        }

        const maxLegalBalls = effectiveOversLimit * 6;
        const maxWickets = innings.match.playersPerSide - 1;

        if (innings.status !== "IN_PROGRESS") {
          throw new AppError(409, "Innings is not in progress.");
        }

        if (innings.match.status !== "LIVE") {
          throw new AppError(409, "Match is not live.");
        }

        if (innings.totalBalls >= maxLegalBalls) {
          throw new AppError(
            409,
            "Innings has already completed its allocated overs.",
          );
        }

  const isOversCompleted =
    isLegalDelivery && innings.totalBalls + 1 >= maxLegalBalls;

  if (
    dismissedPlayerId &&
    innings.wickets + 1 < maxWickets &&
    !isOversCompleted &&
    !incomingBatterId
  ) {
    throw new AppError(400, "Incoming batter is required when a wicket falls.");
  }

        const { battingTeamId, bowlingTeamId, match } = innings;

        if (
          battingTeamId === bowlingTeamId ||
          ![match.teamAId, match.teamBId].includes(battingTeamId) ||
          ![match.teamAId, match.teamBId].includes(bowlingTeamId)
        ) {
          throw new AppError(409, "Invalid batting or bowling teams.");
        }

        // 5. Validate player memberships only for deliveries.

        const strikerId = innings.currentStrikerId;
        const nonStrikerId = innings.currentNonStrikerId;
        const currentBowlerId = innings.currentBowlerId;

        if (eventType === "DELIVERY") {
          if (!strikerId || !nonStrikerId) {
            throw new AppError(
              409,
              "Opening batting pair has not been set for this innings.",
            );
          }

          if (strikerId === nonStrikerId) {
            throw new AppError(409, "Invalid current batting pair.");
          }

          if (!currentBowlerId) {
            throw new AppError(
              409,
              "Current bowler has not been set for this innings.",
            );
          }

          if (bowlerId !== null && bowlerId !== currentBowlerId) {
            throw new AppError(
              409,
              "Submitted bowlerId does not match the current bowler.",
            );
          }

          if (
            dismissedPlayerId &&
            dismissedPlayerId !== strikerId &&
            dismissedPlayerId !== nonStrikerId
          ) {
            throw new AppError(
              400,
              "Dismissed player must be the striker or non-striker.",
            );
          }

          // Only run out and obstructing the field can dismiss
          // the non-striker through this delivery flow.
          if (
            dismissalType &&
            dismissedPlayerId !== strikerId &&
            dismissalType !== "RUN_OUT" &&
            dismissalType !== "OBSTRUCTING_FIELD"
          ) {
            throw new AppError(
              400,
              "This dismissal type can only dismiss the striker.",
            );
          }

          const playerIdsToCheck = [strikerId, nonStrikerId, currentBowlerId];
          if (incomingBatterId) {
            playerIdsToCheck.push(incomingBatterId);
          }
          if (fielderId) {
            playerIdsToCheck.push(fielderId);
          }
          if (assistFielderId) {
            playerIdsToCheck.push(assistFielderId);
          }

          const memberships = await tx.teamMembership.findMany({
            where: {
              userId: { in: playerIdsToCheck },
              teamId: { in: [battingTeamId, bowlingTeamId] },
              tournamentSportId: match.tournamentSportId,
              status: "ACTIVE",
            },
            select: {
              userId: true,
              teamId: true,
            },
          });

          const isActiveMember = (userId: string, teamId: string) =>
            memberships.some(
              (membership) =>
                membership.userId === userId && membership.teamId === teamId,
            );

          if (
            !isActiveMember(strikerId, battingTeamId) ||
            !isActiveMember(nonStrikerId, battingTeamId) ||
            !isActiveMember(currentBowlerId, bowlingTeamId)
          ) {
            throw new AppError(
              400,
              "One or more players are not active members of the correct team.",
            );
          }

          await validatePlayersInMatchLineupIfConfigured(tx, {
            matchId: innings.matchId,
            teamId: battingTeamId,
            playerIds: [
              strikerId,
              nonStrikerId,
              ...(dismissedPlayerId && incomingBatterId ? [incomingBatterId] : []),
            ],
            roleLabel: "Batting players",
          });

          await validatePlayersInMatchLineupIfConfigured(tx, {
            matchId: innings.matchId,
            teamId: bowlingTeamId,
            playerIds: [currentBowlerId],
            roleLabel: "Bowler",
          });

          if (fielderId) {
            if (dismissalType === "STUMPED" && fielderId === currentBowlerId) {
              throw new AppError(
                400,
                "Stumped fielder cannot be the bowler.",
              );
            }

            if (
              !isActiveMember(fielderId, bowlingTeamId) ||
              (assistFielderId && !isActiveMember(assistFielderId, bowlingTeamId))
            ) {
              throw new AppError(
                400,
                "Fielders must be active members of the bowling team in this tournament sport.",
              );
            }

            if (dismissalType === "STUMPED") {
              await validatePlayersInMatchLineupIfConfigured(tx, {
                matchId: innings.matchId,
                teamId: bowlingTeamId,
                playerIds: [fielderId],
                roleLabel: "Stumped fielder",
              });
            }
          }

          await validateBowlerEligibilityForInnings(tx, {
            inningsId,
            bowlerId: currentBowlerId,
            totalBalls: innings.totalBalls,
            maxOversPerBowler: effectiveMaxOversPerBowler,
          });

          if (dismissedPlayerId && incomingBatterId) {
            // Validate incoming batter belongs to batting team.
            if (!isActiveMember(incomingBatterId, battingTeamId)) {
              throw new AppError(
                400,
                "Incoming batter must be an active member of the batting team.",
              );
            }

            // Incoming batter must be different from current batters.
            if ([strikerId, nonStrikerId].includes(incomingBatterId)) {
              throw new AppError(
                400,
                "Incoming batter must be different from the current batters.",
              );
            }

            const previousDismissal = await tx.scoreEvent.findFirst({
              where: {
                inningsId,
                dismissedPlayerId: incomingBatterId,
                isUndone: false,
                eventType: { not: "RETIRED_HURT" },
              },
            });

            if (previousDismissal) {
              throw new AppError(
                409,
                "This player has already been dismissed in this innings.",
              );
            }
          }
        }

        // 6. Generate the next sequence number (including undone events).

        const lastEvent = await tx.scoreEvent.aggregate({
          where: { inningsId },
          _max: { sequenceNumber: true },
        });

        const sequenceNumber = (lastEvent._max.sequenceNumber ?? 0) + 1;

        const targetRuns =
          innings.inningsNumber === 2
            ? (innings.revisedTarget ??
              (innings1ForContext ? innings1ForContext.totalRuns + 1 : null))
            : null;

        const isAllOut = Boolean(
          dismissedPlayerId && innings.wickets + 1 >= maxWickets,
        );
        const overEnded =
          isLegalDelivery && (innings.totalBalls + 1) % 6 === 0;
        const nextTotalRuns = innings.totalRuns + creditedRuns;
        const nextWickets = innings.wickets + (dismissedPlayerId ? 1 : 0);
        const isTargetReached =
          targetRuns !== null && nextTotalRuns >= targetRuns;
        const inningsCompleted =
          isAllOut || isOversCompleted || isTargetReached;

        // 7. Create score event.

        const scoreEvent = await tx.scoreEvent.create({
          data: {
            inningsId,
            sequenceNumber,

            strikerId: eventType === "DELIVERY" ? strikerId : null,
            nonStrikerId: eventType === "DELIVERY" ? nonStrikerId : null,
            bowlerId: eventType === "DELIVERY" ? currentBowlerId : null,

            runsOffBat,
            extras,
            completedRuns,
            battersCrossed,
            extraType,
            eventType,
            isLegalDelivery,

            dismissedPlayerId,
            dismissalType,
            fielderId: eventType === "DELIVERY" ? fielderId : null,
            assistFielderId: eventType === "DELIVERY" ? assistFielderId : null,
            previousStrikerId: innings.currentStrikerId,
            previousNonStrikerId: innings.currentNonStrikerId,
            previousBowlerId: innings.currentBowlerId,
            completedInnings: inningsCompleted,
          },
        });

        const nextBattingPair = inningsCompleted
          ? null
          : eventType === "DELIVERY" && strikerId && nonStrikerId
            ? calculateNextBattingPair({
                strikerId,
                nonStrikerId,
                completedRuns,
                isLegalDelivery,
                totalBallsBefore: innings.totalBalls,
                dismissedPlayerId: dismissedPlayerId ?? null,
                dismissalType: dismissalType ?? null,
                battersCrossed,
                incomingBatterId: incomingBatterId ?? null,
                wicketsBefore: innings.wickets,
                maxWickets,
              })
            : null;

        // 8. Update innings totals in the same transaction.

        await tx.innings.update({
          where: {
            id: inningsId,
          },
          data: {
            totalRuns: {
              increment: creditedRuns,
            },
            wickets: {
              increment: dismissedPlayerId ? 1 : 0,
            },
            totalBalls: {
              increment: isLegalDelivery ? 1 : 0,
            },
            ...(inningsCompleted
              ? {
                  currentStrikerId: null,
                  currentNonStrikerId: null,
                  currentBowlerId: null,
                }
              : eventType === "DELIVERY"
                ? {
                    currentStrikerId: nextBattingPair?.strikerId ?? null,
                    currentNonStrikerId: nextBattingPair?.nonStrikerId ?? null,
                    ...(overEnded ? { currentBowlerId: null } : {}),
                  }
                : {}),
            status: inningsCompleted ? "COMPLETED" : "IN_PROGRESS",
          },
        });

        if (inningsCompleted && innings.inningsNumber === 2 && innings1ForContext) {
          const matchResult = computeCricketMatchResult({
            innings1TotalRuns: innings1ForContext.totalRuns,
            innings1BattingTeamName: innings1ForContext.battingTeam.name,
            innings1BattingTeamId: innings1ForContext.battingTeamId,
            innings2TotalRuns: nextTotalRuns,
            innings2Wickets: nextWickets,
            innings2BattingTeamName: innings.battingTeam.name,
            innings2BattingTeamId: innings.battingTeamId,
            playersPerSide: match.playersPerSide,
            targetRuns,
          });

          await tx.match.update({
            where: { id: innings.matchId },
            data: {
              status: "COMPLETED",
              winnerTeamId: matchResult.winnerTeamId,
              resultDescription: matchResult.resultDescription,
            },
          });
        }

        return {
          scoreEvent,
          nextBattingPair,
          ...(targetRuns !== null ? { targetRuns } : {}),
        };
      },
      {
        isolationLevel: "Serializable",
      },
    ),
  );
}


export async function updateScoreEvent(
  scoreEventId: string,
  editedBy: string,
  input: UpdateScoreEventInput,
) {
  if (typeof input?.reason !== "string") {
    throw new AppError(400, "Correction reason is required.");
  }

  const reason = input.reason.trim();

  if (!reason) {
    throw new AppError(400, "Correction reason is required.");
  }

  if (reason.length > 500) {
    throw new AppError(400, "Correction reason cannot exceed 500 characters.");
  }

  return withSerializationRetry(() =>
    prisma.$transaction(
      async (tx) => {
        const existingEvent = await tx.scoreEvent.findUnique({
          where: { id: scoreEventId },
        });

        if (!existingEvent) {
          throw new AppError(404, "Score event not found.");
        }

        if (existingEvent.isUndone) {
          throw new AppError(409, "Cannot edit an undone score event.");
        }

        if (existingEvent.eventType === "RETIRED_HURT") {
          throw new AppError(400, "Retired hurt events cannot be edited.");
        }

        const innings = await tx.innings.findUnique({
          where: { id: existingEvent.inningsId },
          include: { match: true },
        });

        if (!innings) {
          throw new AppError(404, "Innings not found.");
        }

        if (innings.status === "COMPLETED") {
          throw new AppError(409, "Cannot correct a completed innings.");
        }

        if (innings.match.status !== "LIVE") {
          throw new AppError(409, "Cannot correct scores when the match is not live.");
        }

        const updatedRunsOffBat =
          input.runsOffBat ?? existingEvent.runsOffBat;

        const updatedExtras = input.extras ?? existingEvent.extras;

        if (
          !Number.isInteger(updatedRunsOffBat) ||
          updatedRunsOffBat < 0
        ) {
          throw new AppError(400, "Runs off bat must be a non-negative integer.");
        }

        if (
          !Number.isInteger(updatedExtras) ||
          updatedExtras < 0
        ) {
          throw new AppError(400, "Extras must be a non-negative integer.");
        }

        if (
          existingEvent.completedRuns >
          updatedRunsOffBat + updatedExtras
        ) {
          throw new AppError(400, "Completed runs cannot exceed total runs.");
        }

        if (existingEvent.eventType === "PENALTY_RUNS") {
          if (
            updatedRunsOffBat !== 0 ||
            updatedExtras <= 0
          ) {
            throw new AppError(400, "Invalid penalty runs correction.");
          }
        } else {
          if (existingEvent.extraType === "PENALTY") {
            throw new AppError(
              400,
              "Penalty extras are only allowed for penalty-run events.",
            );
          }

          if (
            (existingEvent.extraType === "WIDE" ||
              existingEvent.extraType === "NO_BALL") &&
            updatedExtras < 1
          ) {
            throw new AppError(
              400,
              "Wide and no-ball deliveries must have at least one extra run.",
            );
          }

          if (
            (existingEvent.extraType === "WIDE" ||
              existingEvent.extraType === "BYE" ||
              existingEvent.extraType === "LEG_BYE") &&
            updatedRunsOffBat !== 0
          ) {
            throw new AppError(
              400,
              "Runs off bat must be zero for this extra type.",
            );
          }

          if (
            existingEvent.extraType === null &&
            updatedExtras !== 0
          ) {
            throw new AppError(
              400,
              "Extras type is required when extras are recorded.",
            );
          }

          validateDeliveryRunConsistency({
            runsOffBat: updatedRunsOffBat,
            extras: updatedExtras,
            completedRuns: existingEvent.completedRuns,
            extraType: existingEvent.extraType,
            dismissalType: existingEvent.dismissalType,
          });
        }

        const previousValues = {
          runsOffBat: existingEvent.runsOffBat,
          extras: existingEvent.extras,
        };

        const scoreEvent = await tx.scoreEvent.update({
          where: { id: scoreEventId },
          data: {
            runsOffBat: updatedRunsOffBat,
            extras: updatedExtras,
          },
        });

        const newValues = {
          runsOffBat: scoreEvent.runsOffBat,
          extras: scoreEvent.extras,
        };

        const revision = await tx.scoreEventRevision.create({
          data: {
            scoreEventId,
            editedBy,
            previousValues,
            newValues,
            reason,
          },
        });

        const allScoreEvents = await tx.scoreEvent.findMany({
          where: {
            inningsId: existingEvent.inningsId,
            isUndone: false,
          },
        });

        const totalRuns = allScoreEvents.reduce(
          (total, event) =>
            total +
            calculateCreditedRuns({
              eventType: event.eventType,
              runsOffBat: event.runsOffBat,
              extras: event.extras,
            }),
          0,
        );

        const updatedInnings = await tx.innings.update({
          where: { id: existingEvent.inningsId },
          data: { totalRuns },
        });

        return {
          scoreEvent,
          innings: updatedInnings,
          revision,
        };
      },
      {
        isolationLevel: "Serializable",
      },
    ),
  );
}
