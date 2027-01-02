import { Router } from "express";
import * as inningsController from "../controllers/inningController.js";
import { authMiddleware } from "../middlewares/authMiddleware.js";
import { requireRole } from "../middlewares/roleMiddleware.js";
import { requireTournamentSportAccess } from "../middlewares/tournamentSportAuthorization.js";

const router = Router();

router.post(
  "/",
  authMiddleware,
  requireRole("ADMIN", "COORDINATOR"),
  requireTournamentSportAccess({
    resource: "innings",
    source: "body",
    fieldName: "matchId",
  }),
  inningsController.createInnings
);

router.get("/", inningsController.listInnings);

router.get("/:id/scoring-state", inningsController.getInningsScoringState);

router.get("/:id", inningsController.getInnings);

router.patch(
  "/:id/batting-pair",
  authMiddleware,
  requireRole("ADMIN", "COORDINATOR"),
  requireTournamentSportAccess({
    resource: "innings",
  }),
  inningsController.updateBattingPair
);

router.patch(
  "/:id/bowler",
  authMiddleware,
  requireRole("ADMIN", "COORDINATOR"),
  requireTournamentSportAccess({
    resource: "innings",
  }),
  inningsController.updateBowler
);

router.patch(
  "/:id/retired-hurt",
  authMiddleware,
  requireRole("ADMIN", "COORDINATOR"),
  requireTournamentSportAccess({
    resource: "innings",
  }),
  inningsController.retireHurt
);

router.patch(
  "/:id/limits",
  authMiddleware,
  requireRole("ADMIN", "COORDINATOR"),
  requireTournamentSportAccess({
    resource: "innings",
  }),
  inningsController.updateInningsLimits
);

router.post(
  "/:id/undo",
  authMiddleware,
  requireRole("ADMIN", "COORDINATOR"),
  requireTournamentSportAccess({
    resource: "innings",
  }),
  inningsController.undoLastEvent
);

router.patch(
  "/:id",
  authMiddleware,
  requireRole("ADMIN", "COORDINATOR"),
  requireTournamentSportAccess({
    resource: "innings",
  }),
  inningsController.updateInnings
);

router.delete(
  "/:id",
  authMiddleware,
  requireRole("ADMIN", "COORDINATOR"),
  requireTournamentSportAccess({
    resource: "innings",
  }),
  inningsController.deleteInnings
);

export default router;
