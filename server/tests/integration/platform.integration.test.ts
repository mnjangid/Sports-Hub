import test, { after, before } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import path from "node:path";
import fs from "node:fs";
import { PassThrough } from "node:stream";
import type { Socket } from "node:net";
import { spawnSync } from "node:child_process";
import dotenv from "dotenv";
import pg from "pg";
import bcrypt from "bcryptjs";
import type { Express } from "express";
import type { PrismaClient } from "../../generated/prisma/client.js";
import { seedDatabase } from "../../src/db/seedCore.js";
import {
  resolveTestDatabaseUrl,
  validateTestDatabaseIdentifier,
} from "../helpers/testDbGuard.js";

function loadTestEnvironment(): string {
  const envTestPath = path.resolve(".env.test");
  if (fs.existsSync(envTestPath)) {
    dotenv.config({ path: envTestPath });
  }
  dotenv.config();

  return resolveTestDatabaseUrl({
    TEST_DATABASE_URL: process.env.TEST_DATABASE_URL,
    DATABASE_URL: process.env.DATABASE_URL,
  });
}

const TEST_DB_URL = loadTestEnvironment();
process.env.DATABASE_URL = TEST_DB_URL;
if (!process.env.JWT_SECRET) {
  process.env.JWT_SECRET = "integration-test-jwt-secret";
}

const SUPER_ADMIN_EMAIL =
  process.env.SUPER_ADMIN_EMAIL?.trim().toLowerCase() ||
  "superadmin@sportshub.test";
const SUPER_ADMIN_PASSWORD =
  process.env.SUPER_ADMIN_PASSWORD || "SuperStrongTestPass123!";

let prisma: PrismaClient;
let app: Express;

async function recreateTestDatabase(connectionString: string) {
  const parsed = new URL(connectionString);
  const testDbName = validateTestDatabaseIdentifier(
    parsed.pathname.replace(/^\//, ""),
  );
  const adminUrl = new URL(connectionString);
  adminUrl.pathname = "/postgres";

  const client = new pg.Client({ connectionString: adminUrl.toString() });
  await client.connect();
  try {
    await client.query(
      `SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = $1 AND pid <> pg_backend_pid()`,
      [testDbName],
    );
    await client.query(`DROP DATABASE IF EXISTS "${testDbName}"`);
    await client.query(`CREATE DATABASE "${testDbName}"`);
  } finally {
    await client.end();
  }
}

function runPrismaMigrateDeploy(connectionString: string) {
  const prismaCli = path.resolve("node_modules/prisma/build/index.js");
  const result = spawnSync(process.execPath, [prismaCli, "migrate", "deploy"], {
    cwd: process.cwd(),
    env: { ...process.env, DATABASE_URL: connectionString },
    encoding: "utf8",
  });

  if (result.status !== 0) {
    throw new Error(
      `prisma migrate deploy failed (${result.status}): ${result.stdout}\n${result.stderr}`,
    );
  }
}

async function request(
  method: string,
  urlPath: string,
  options?: { token?: string; body?: unknown },
) {
  const reqSocket = new PassThrough() as unknown as Socket & {
    remoteAddress?: string;
  };
  reqSocket.remoteAddress = "127.0.0.1";

  const req = new http.IncomingMessage(reqSocket);
  req.method = method;
  req.url = urlPath;
  req.headers = {};

  if (options?.token) {
    req.headers["authorization"] = `Bearer ${options.token}`;
  }

  if (options?.body !== undefined) {
    const bodyBuffer = Buffer.from(JSON.stringify(options.body), "utf8");
    req.headers["content-type"] = "application/json";
    req.headers["content-length"] = String(bodyBuffer.length);
    req.push(bodyBuffer);
  }
  req.push(null);

  const res = new http.ServerResponse(req);
  const resSocket = new PassThrough();
  const chunks: Buffer[] = [];
  resSocket.on("data", (chunk: Buffer | string) => {
    chunks.push(typeof chunk === "string" ? Buffer.from(chunk) : chunk);
  });
  res.assignSocket(resSocket as unknown as Socket);

  return new Promise<{
    status: number;
    json: {
      success: boolean;
      message?: string;
      count?: number;
      data?: any;
    };
  }>((resolve, reject) => {
    res.on("finish", () => {
      try {
        const raw = Buffer.concat(chunks).toString("utf8");
        const headerEnd = raw.indexOf("\r\n\r\n");
        const bodyText = headerEnd !== -1 ? raw.slice(headerEnd + 4) : raw;
        const json = JSON.parse(bodyText);
        resolve({ status: res.statusCode, json });
      } catch (err) {
        reject(err);
      }
    });

    res.on("error", reject);
    app(req, res);
  });
}

before(async () => {
  await recreateTestDatabase(TEST_DB_URL);
  runPrismaMigrateDeploy(TEST_DB_URL);

  const prismaModule = await import("../../src/db/prisma.js");
  const appModule = await import("../../src/app.js");
  prisma = prismaModule.prisma;
  app = appModule.default;
});

after(async () => {
  try {
    if (prisma) {
      await prisma.$disconnect();
    }
  } catch {
    // Ignore disconnect errors during teardown
  }
});

test("1. Fresh DB migration + SUPER_ADMIN seed creation, idempotency, collision abort, and demo gating", async () => {
  assert.equal(await prisma.university.count(), 0);
  assert.equal(await prisma.user.count(), 0);

  // Case 1: Create platform SUPER_ADMIN when email does not exist (zero universities)
  const firstSeed = await seedDatabase(prisma, {
    SUPER_ADMIN_EMAIL,
    SUPER_ADMIN_PASSWORD,
    SUPER_ADMIN_NAME: "Platform Owner",
  });

  assert.equal(firstSeed.superAdminBootstrapped, "created");
  assert.equal(firstSeed.testAdminSeeded, false);

  const superAdmin = await prisma.user.findUnique({
    where: { email: SUPER_ADMIN_EMAIL },
    include: { userRoles: { include: { role: true } } },
  });

  assert.ok(superAdmin);
  assert.equal(superAdmin.universityId, null);
  assert.ok(await bcrypt.compare(SUPER_ADMIN_PASSWORD, superAdmin.passwordHash));
  assert.deepEqual(
    superAdmin.userRoles.map((ur) => ur.role.name),
    ["SUPER_ADMIN"],
  );

  // Case 2: Repeated seed preserves existing SUPER_ADMIN & password hash
  const secondSeed = await seedDatabase(prisma, {
    SUPER_ADMIN_EMAIL,
    SUPER_ADMIN_PASSWORD: "DifferentPasswordShouldNotOverwrite!",
  });

  assert.equal(secondSeed.superAdminBootstrapped, "preserved");
  const usersAfter = await prisma.user.findMany({
    where: { email: SUPER_ADMIN_EMAIL },
    include: { userRoles: true },
  });
  assert.equal(usersAfter.length, 1);
  assert.equal(usersAfter[0]!.userRoles.length, 1);
  assert.ok(
    await bcrypt.compare(SUPER_ADMIN_PASSWORD, usersAfter[0]!.passwordHash),
  );

  // Demo gating: even if TEST University exists, SEED_DEMO_DATA !== "true" must NOT create test@gmail.com
  const tempDemoUniv = await prisma.university.create({
    data: { name: "TEST University" },
  });
  const demoOffSeed = await seedDatabase(prisma, {});
  assert.equal(demoOffSeed.testAdminSeeded, false);
  assert.equal(
    await prisma.user.findUnique({ where: { email: "test@gmail.com" } }),
    null,
  );

  // With SEED_DEMO_DATA="true", demo admin is created; then test collision abort
  const demoOnSeed = await seedDatabase(prisma, { SEED_DEMO_DATA: "true" });
  assert.equal(demoOnSeed.testAdminSeeded, true);
  const demoAdmin = await prisma.user.findUnique({
    where: { email: "test@gmail.com" },
  });
  assert.ok(demoAdmin);
  assert.equal(demoAdmin.universityId, tempDemoUniv.id);

  // Case 3: Collision — SUPER_ADMIN_EMAIL matching an existing university user must abort
  await assert.rejects(
    seedDatabase(prisma, {
      SUPER_ADMIN_EMAIL: "test@gmail.com",
      SUPER_ADMIN_PASSWORD: "SomePassword123!",
    }),
    /already belongs to a university user/,
  );

  const demoRoles = await prisma.userRole.findMany({
    where: { userId: demoAdmin.id },
    include: { role: true },
  });
  assert.deepEqual(
    demoRoles.map((r) => r.role.name),
    ["ADMIN"],
  );

  // Clean up demo university/user so subsequent tests start cleanly with only SUPER_ADMIN
  await prisma.userRole.deleteMany({ where: { userId: demoAdmin.id } });
  await prisma.user.delete({ where: { id: demoAdmin.id } });
  await prisma.university.delete({ where: { id: tempDemoUniv.id } });
});

test("2. Populated two-university tenant isolation, RBAC, CoordinatorAssignment uniqueness, visibility, and DB constraints", async () => {
  const loginUser = async (email: string, password = "Password123!") => {
    const r = await request("POST", "/api/auth/login", {
      body: { email, password },
    });
    assert.equal(r.status, 200);
    return r.json.data.token as string;
  };

  const registerUser = async (
    fullName: string,
    email: string,
    universityId: string,
  ) => {
    const r = await request("POST", "/api/auth/register", {
      body: { fullName, email, password: "Password123!", universityId },
    });
    assert.equal(r.status, 201);
    return r.json.data.user.id as string;
  };

  const superToken = await loginUser(SUPER_ADMIN_EMAIL, SUPER_ADMIN_PASSWORD);

  // Create University A, University B, and an INACTIVE University C
  const univAId = (
    await request("POST", "/api/universities", {
      token: superToken,
      body: { name: "MBM University", description: "Jodhpur" },
    })
  ).json.data.id as string;

  const univBId = (
    await request("POST", "/api/universities", {
      token: superToken,
      body: { name: "Partner University" },
    })
  ).json.data.id as string;

  const univInactiveId = (
    await request("POST", "/api/universities", {
      token: superToken,
      body: { name: "Archived University" },
    })
  ).json.data.id as string;
  assert.equal(
    (
      await request("DELETE", `/api/universities/${univInactiveId}`, {
        token: superToken,
      })
    ).status,
    200,
  );

  // Public university visibility defaults
  const publicUnivList = await request("GET", "/api/universities");
  assert.equal(publicUnivList.status, 200);
  const publicUnivIds = (publicUnivList.json.data as Array<{ id: string }>).map(
    (u) => u.id,
  );
  assert.equal(publicUnivIds.includes(univAId), true);
  assert.equal(publicUnivIds.includes(univInactiveId), false);
  assert.equal(
    (await request("GET", `/api/universities/${univInactiveId}`)).status,
    404,
  );
  assert.equal(
    (await request("GET", "/api/universities?status=INACTIVE")).status,
    401,
  );
  assert.equal(
    (
      await request("GET", "/api/universities?status=INACTIVE", {
        token: superToken,
      })
    ).status,
    200,
  );

  // Register users in University A and University B
  const adminAId = await registerUser("Admin A", "admin.a@mbm.edu", univAId);
  const coordA1Id = await registerUser("Coord A1", "coord.a1@mbm.edu", univAId);
  const coordA2Id = await registerUser("Coord A2", "coord.a2@mbm.edu", univAId);
  const playerA1Id = await registerUser("Batter A1", "pa1@mbm.edu", univAId);
  const playerA2Id = await registerUser("Batter A2", "pa2@mbm.edu", univAId);
  const playerA3Id = await registerUser("Bowler A3", "pa3@mbm.edu", univAId);
  const studentAId = await registerUser("Student A", "student.a@mbm.edu", univAId);

  const adminBId = await registerUser("Admin B", "admin.b@partner.edu", univBId);
  const coordBId = await registerUser("Coord B", "coord.b@partner.edu", univBId);
  const playerB1Id = await registerUser("Batter B1", "pb1@partner.edu", univBId);
  const playerB2Id = await registerUser("Batter B2", "pb2@partner.edu", univBId);
  const playerB3Id = await registerUser("Bowler B3", "pb3@partner.edu", univBId);

  // Assign Admin A & Admin B
  assert.equal(
    (
      await request("POST", `/api/universities/${univAId}/admins`, {
        token: superToken,
        body: { userId: adminAId },
      })
    ).status,
    201,
  );
  assert.equal(
    (
      await request("POST", `/api/universities/${univBId}/admins`, {
        token: superToken,
        body: { userId: adminBId },
      })
    ).status,
    201,
  );

  const adminAToken = await loginUser("admin.a@mbm.edu");
  const adminBToken = await loginUser("admin.b@partner.edu");
  const studentAToken = await loginUser("student.a@mbm.edu");

  // Non-SUPER_ADMIN with universityId=null rejected at login
  const studentRole = await prisma.role.findUniqueOrThrow({
    where: { name: "STUDENT" },
  });
  const brokenUser = await prisma.user.create({
    data: {
      universityId: null,
      fullName: "Broken Student",
      email: "broken.student@mbm.edu",
      passwordHash: await bcrypt.hash("Password123!", 10),
      userRoles: { create: { roleId: studentRole.id } },
    },
  });
  const brokenLogin = await request("POST", "/api/auth/login", {
    body: { email: "broken.student@mbm.edu", password: "Password123!" },
  });
  assert.equal(brokenLogin.status, 403);
  await prisma.user.delete({ where: { id: brokenUser.id } });

  // Role escalation checks: STUDENT and ADMIN cannot perform restricted actions
  assert.equal(
    (
      await request("POST", "/api/universities", {
        token: studentAToken,
        body: { name: "Illegal Univ" },
      })
    ).status,
    403,
  );
  assert.equal(
    (
      await request("POST", `/api/universities/${univAId}/admins`, {
        token: studentAToken,
        body: { userId: studentAId },
      })
    ).status,
    403,
  );
  assert.equal(
    (
      await request("POST", `/api/universities/${univAId}/admins`, {
        token: adminAToken,
        body: { userId: studentAId },
      })
    ).status,
    403,
  );
  assert.equal(
    (
      await request("POST", `/api/universities/${univBId}/admins`, {
        token: adminAToken,
        body: { userId: coordBId },
      })
    ).status,
    403,
  );
  assert.equal(
    (
      await request("POST", "/api/sports", {
        token: studentAToken,
        body: { name: "Rugby" },
      })
    ).status,
    403,
  );

  // Create sports in University A (Cricket, Football) and University B (Cricket)
  const cricketAId = (
    await request("POST", "/api/sports", {
      token: adminAToken,
      body: { name: "Cricket" },
    })
  ).json.data.id as string;
  const footballAId = (
    await request("POST", "/api/sports", {
      token: adminAToken,
      body: { name: "Football" },
    })
  ).json.data.id as string;
  const cricketBId = (
    await request("POST", "/api/sports", {
      token: adminBToken,
      body: { name: "Cricket" },
    })
  ).json.data.id as string;

  // STUDENT cannot create tournament or assign coordinator
  assert.equal(
    (
      await request("POST", "/api/tournaments", {
        token: studentAToken,
        body: { name: "Unauthorized Cup", sportId: cricketAId },
      })
    ).status,
    403,
  );
  assert.equal(
    (
      await request("POST", "/api/coordinator-assignments", {
        token: studentAToken,
        body: { userId: coordA1Id, sportId: cricketAId },
      })
    ).status,
    403,
  );

  // ADMIN A cannot assign coordinators to Univ B user or Univ B sport
  assert.equal(
    (
      await request("POST", "/api/coordinator-assignments", {
        token: adminAToken,
        body: { userId: coordBId, sportId: cricketAId },
      })
    ).status,
    404,
  );
  assert.equal(
    (
      await request("POST", "/api/coordinator-assignments", {
        token: adminAToken,
        body: { userId: coordA1Id, sportId: cricketBId },
      })
    ).status,
    404,
  );

  // CoordinatorAssignment_one_active_per_user_sport tests
  const assign1 = await request("POST", "/api/coordinator-assignments", {
    token: adminAToken,
    body: { userId: coordA1Id, sportId: cricketAId },
  });
  assert.equal(assign1.status, 201);
  const assign1Id = assign1.json.data.id as string;

  // Duplicate ACTIVE assignment for same (user, sport) rejected via API (409) & DB (P2002)
  assert.equal(
    (
      await request("POST", "/api/coordinator-assignments", {
        token: adminAToken,
        body: { userId: coordA1Id, sportId: cricketAId },
      })
    ).status,
    409,
  );
  await assert.rejects(
    prisma.coordinatorAssignment.create({
      data: {
        userId: coordA1Id,
        sportId: cricketAId,
        assignedBy: adminAId,
        status: "ACTIVE",
      },
    }),
  );

  // Same user can be assigned to a DIFFERENT sport
  assert.equal(
    (
      await request("POST", "/api/coordinator-assignments", {
        token: adminAToken,
        body: { userId: coordA1Id, sportId: footballAId },
      })
    ).status,
    201,
  );

  // Different user can be assigned to the SAME sport
  assert.equal(
    (
      await request("POST", "/api/coordinator-assignments", {
        token: adminAToken,
        body: { userId: coordA2Id, sportId: cricketAId },
      })
    ).status,
    201,
  );

  // After marking first assignment INACTIVE, re-assigning same (user, sport) is allowed while history stays
  await prisma.coordinatorAssignment.update({
    where: { id: assign1Id },
    data: { status: "INACTIVE" },
  });
  const reassign = await request("POST", "/api/coordinator-assignments", {
    token: adminAToken,
    body: { userId: coordA1Id, sportId: cricketAId },
  });
  assert.equal(reassign.status, 201);
  const histAssignments = await prisma.coordinatorAssignment.findMany({
    where: { userId: coordA1Id, sportId: cricketAId },
  });
  assert.equal(histAssignments.length, 2);

  // Assign Coord B in Univ B
  assert.equal(
    (
      await request("POST", "/api/coordinator-assignments", {
        token: adminBToken,
        body: { userId: coordBId, sportId: cricketBId },
      })
    ).status,
    201,
  );

  const coordAToken = await loginUser("coord.a1@mbm.edu");
  const coordBToken = await loginUser("coord.b@partner.edu");

  // Populate Tournaments, Teams, Memberships, Matches, Innings in BOTH Univ A and Univ B
  const tournARes = await request("POST", "/api/tournaments", {
    token: adminAToken,
    body: { name: "MBM Cricket Cup", sportId: cricketAId },
  });
  const tournAId = tournARes.json.data.id as string;
  const tournSportAId = tournARes.json.data.tournamentSports[0].id as string;

  const tournBRes = await request("POST", "/api/tournaments", {
    token: adminBToken,
    body: { name: "Partner Cricket Cup", sportId: cricketBId },
  });
  const tournBId = tournBRes.json.data.id as string;
  const tournSportBId = tournBRes.json.data.tournamentSports[0].id as string;

  const teamA1Id = (
    await request("POST", "/api/teams", {
      token: coordAToken,
      body: { tournamentId: tournAId, tournamentSportId: tournSportAId, name: "MBM Alpha" },
    })
  ).json.data.id as string;
  const teamA2Id = (
    await request("POST", "/api/teams", {
      token: coordAToken,
      body: { tournamentId: tournAId, tournamentSportId: tournSportAId, name: "MBM Beta" },
    })
  ).json.data.id as string;
  const teamA3Id = (
    await request("POST", "/api/teams", {
      token: coordAToken,
      body: { tournamentId: tournAId, tournamentSportId: tournSportAId, name: "MBM Gamma" },
    })
  ).json.data.id as string;

  const teamB1Id = (
    await request("POST", "/api/teams", {
      token: coordBToken,
      body: { tournamentId: tournBId, tournamentSportId: tournSportBId, name: "Partner Titans" },
    })
  ).json.data.id as string;
  const teamB2Id = (
    await request("POST", "/api/teams", {
      token: coordBToken,
      body: { tournamentId: tournBId, tournamentSportId: tournSportBId, name: "Partner Knights" },
    })
  ).json.data.id as string;

  const memA1Id = (
    await request("POST", "/api/team-memberships", {
      token: coordAToken,
      body: { teamId: teamA1Id, userId: playerA1Id, teamRole: "CAPTAIN" },
    })
  ).json.data.id as string;
  await request("POST", "/api/team-memberships", {
    token: coordAToken,
    body: { teamId: teamA1Id, userId: playerA2Id, teamRole: "MEMBER" },
  });
  await request("POST", "/api/team-memberships", {
    token: coordAToken,
    body: { teamId: teamA2Id, userId: playerA3Id, teamRole: "CAPTAIN" },
  });
  const playerA4Id = (
    await request("POST", "/api/auth/register", {
      body: {
        fullName: "Player A4",
        email: "playera4@univa.test",
        password: "Password123!",
        universityId: univAId,
      },
    })
  ).json.data.user.id as string;
  await request("POST", "/api/team-memberships", {
    token: coordAToken,
    body: { teamId: teamA2Id, userId: playerA4Id, teamRole: "MEMBER" },
  });

  const memB1Id = (
    await request("POST", "/api/team-memberships", {
      token: coordBToken,
      body: { teamId: teamB1Id, userId: playerB1Id, teamRole: "CAPTAIN" },
    })
  ).json.data.id as string;
  await request("POST", "/api/team-memberships", {
    token: coordBToken,
    body: { teamId: teamB1Id, userId: playerB2Id, teamRole: "MEMBER" },
  });
  await request("POST", "/api/team-memberships", {
    token: coordBToken,
    body: { teamId: teamB2Id, userId: playerB3Id, teamRole: "CAPTAIN" },
  });

  const matchAId = (
    await request("POST", "/api/matches", {
      token: coordAToken,
      body: { tournamentId: tournAId, tournamentSportId: tournSportAId, teamAId: teamA1Id, teamBId: teamA2Id },
    })
  ).json.data.id as string;
  await request("PATCH", `/api/matches/${matchAId}`, {
    token: coordAToken,
    body: {
      status: "LIVE",
      totalOvers: 20,
      playersPerSide: 2,
      tossWinnerTeamId: teamA1Id,
      tossDecision: "BAT",
    },
  });
  await request("PATCH", `/api/matches/${matchAId}/playing-xi`, {
    token: coordAToken,
    body: { teamId: teamA1Id, playerIds: [playerA1Id, playerA2Id] },
  });
  await request("PATCH", `/api/matches/${matchAId}/playing-xi`, {
    token: coordAToken,
    body: { teamId: teamA2Id, playerIds: [playerA3Id, playerA4Id] },
  });
  const inningsAId = (
    await request("POST", "/api/innings", {
      token: coordAToken,
      body: {
        matchId: matchAId,
        inningsNumber: 1,
        battingTeamId: teamA1Id,
        bowlingTeamId: teamA2Id,
      },
    })
  ).json.data.id as string;
  await request("PATCH", `/api/innings/${inningsAId}`, {
    token: coordAToken,
    body: { status: "IN_PROGRESS" },
  });

  const matchBId = (
    await request("POST", "/api/matches", {
      token: coordBToken,
      body: { tournamentId: tournBId, tournamentSportId: tournSportBId, teamAId: teamB1Id, teamBId: teamB2Id },
    })
  ).json.data.id as string;
  await request("PATCH", `/api/matches/${matchBId}`, {
    token: coordBToken,
    body: { status: "LIVE" },
  });
  const inningsBId = (
    await request("POST", "/api/innings", {
      token: coordBToken,
      body: {
        matchId: matchBId,
        inningsNumber: 1,
        battingTeamId: teamB1Id,
        bowlingTeamId: teamB2Id,
      },
    })
  ).json.data.id as string;

  // Coordinator A cannot mutate ANY University B resource
  assert.equal(
    (
      await request("PATCH", `/api/teams/${teamB1Id}`, {
        token: coordAToken,
        body: { name: "Hacked" },
      })
    ).status,
    403,
  );
  assert.equal(
    (
      await request("PATCH", `/api/matches/${matchBId}`, {
        token: coordAToken,
        body: { venue: "Hacked" },
      })
    ).status,
    403,
  );
  assert.equal(
    (
      await request("PATCH", `/api/innings/${inningsBId}`, {
        token: coordAToken,
        body: { status: "IN_PROGRESS" },
      })
    ).status,
    403,
  );
  assert.equal(
    (
      await request("POST", "/api/score-events", {
        token: coordAToken,
        body: {
          inningsId: inningsBId,
          strikerId: playerB1Id,
          nonStrikerId: playerB2Id,
          bowlerId: playerB3Id,
          runsOffBat: 1,
          extras: 0,
        },
      })
    ).status,
    403,
  );

  // Cross-university public GET isolation with BOTH universities populated + filter bypass tests
  const assertIdsSubset = (
    rows: Array<{ id: string }>,
    expectedId: string,
    excludedId: string,
  ) => {
    const ids = rows.map((r) => r.id);
    assert.equal(ids.includes(expectedId), true);
    assert.equal(ids.includes(excludedId), false);
  };

  assertIdsSubset(
    (await request("GET", `/api/sports?universityId=${univAId}`)).json.data,
    cricketAId,
    cricketBId,
  );
  assertIdsSubset(
    (await request("GET", `/api/sports?universityId=${univBId}`)).json.data,
    cricketBId,
    cricketAId,
  );

  assertIdsSubset(
    (await request("GET", `/api/tournaments?universityId=${univAId}`)).json.data,
    tournAId,
    tournBId,
  );
  assertIdsSubset(
    (await request("GET", `/api/tournaments?universityId=${univBId}`)).json.data,
    tournBId,
    tournAId,
  );

  assertIdsSubset(
    (await request("GET", `/api/teams?universityId=${univAId}`)).json.data,
    teamA1Id,
    teamB1Id,
  );
  assertIdsSubset(
    (await request("GET", `/api/teams?universityId=${univBId}`)).json.data,
    teamB1Id,
    teamA1Id,
  );

  assertIdsSubset(
    (await request("GET", `/api/team-memberships?universityId=${univAId}`)).json
      .data,
    memA1Id,
    memB1Id,
  );
  assertIdsSubset(
    (await request("GET", `/api/team-memberships?universityId=${univBId}`)).json
      .data,
    memB1Id,
    memA1Id,
  );

  assertIdsSubset(
    (await request("GET", `/api/matches?universityId=${univAId}`)).json.data,
    matchAId,
    matchBId,
  );
  assertIdsSubset(
    (await request("GET", `/api/matches?universityId=${univBId}`)).json.data,
    matchBId,
    matchAId,
  );

  assertIdsSubset(
    (await request("GET", `/api/innings?universityId=${univAId}`)).json.data,
    inningsAId,
    inningsBId,
  );
  assertIdsSubset(
    (await request("GET", `/api/innings?universityId=${univBId}`)).json.data,
    inningsBId,
    inningsAId,
  );

  // Filter-bypass attempts must return empty []
  assert.equal(
    (
      await request(
        "GET",
        `/api/teams?universityId=${univAId}&tournamentId=${tournBId}`,
      )
    ).json.data.length,
    0,
  );
  assert.equal(
    (
      await request(
        "GET",
        `/api/team-memberships?universityId=${univAId}&teamId=${teamB1Id}`,
      )
    ).json.data.length,
    0,
  );
  assert.equal(
    (
      await request(
        "GET",
        `/api/matches?universityId=${univAId}&teamId=${teamB1Id}`,
      )
    ).json.data.length,
    0,
  );
  assert.equal(
    (
      await request(
        "GET",
        `/api/innings?universityId=${univAId}&matchId=${matchBId}`,
      )
    ).json.data.length,
    0,
  );

  // Cross-university detail lookups return 404
  const crossDetails = [
    `/api/sports/${cricketBId}?universityId=${univAId}`,
    `/api/tournaments/${tournBId}?universityId=${univAId}`,
    `/api/teams/${teamB1Id}?universityId=${univAId}`,
    `/api/team-memberships/${memB1Id}?universityId=${univAId}`,
    `/api/matches/${matchBId}?universityId=${univAId}`,
    `/api/innings/${inningsBId}?universityId=${univAId}`,
  ];
  for (const url of crossDetails) {
    assert.equal((await request("GET", url)).status, 404);
  }

  // Malformed UUID validation on live write routes -> 400
  assert.equal(
    (
      await request("PATCH", "/api/universities/bad-uuid", {
        token: superToken,
        body: { name: "X" },
      })
    ).status,
    400,
  );
  assert.equal(
    (
      await request("POST", "/api/tournaments", {
        token: adminAToken,
        body: { name: "X", sportId: "bad-uuid" },
      })
    ).status,
    400,
  );
  assert.equal(
    (
      await request("DELETE", "/api/matches/bad-uuid", {
        token: coordAToken,
      })
    ).status,
    400,
  );

  // Public team-membership visibility defaults vs authorized history view
  assert.equal(
    (
      await request("DELETE", `/api/team-memberships/${memA1Id}`, {
        token: coordAToken,
      })
    ).status,
    200,
  );
  const publicMembersAfterRemoval = (
    await request("GET", `/api/team-memberships?universityId=${univAId}`)
  ).json.data as Array<{ id: string }>;
  assert.equal(
    publicMembersAfterRemoval.some((m) => m.id === memA1Id),
    false,
  );
  assert.equal(
    (
      await request(
        "GET",
        `/api/team-memberships/${memA1Id}?universityId=${univAId}`,
      )
    ).status,
    404,
  );
  assert.equal(
    (
      await request(
        "GET",
        `/api/team-memberships?universityId=${univAId}&status=REMOVED`,
      )
    ).status,
    401,
  );
  assert.equal(
    (
      await request(
        "GET",
        `/api/team-memberships?universityId=${univAId}&status=REMOVED`,
        { token: coordBToken },
      )
    ).status,
    403,
  );
  const historyForCoordA = await request(
    "GET",
    `/api/team-memberships?universityId=${univAId}&status=REMOVED`,
    { token: coordAToken },
  );
  assert.equal(historyForCoordA.status, 200);
  assert.equal(
    (historyForCoordA.json.data as Array<{ id: string }>).some(
      (m) => m.id === memA1Id,
    ),
    true,
  );
  assert.equal(
    (
      await request(
        "GET",
        `/api/team-memberships/${memA1Id}?universityId=${univAId}`,
        { token: coordAToken },
      )
    ).status,
    200,
  );

  // All PostgreSQL DB constraints tested directly via Prisma
  await assert.rejects(
    prisma.match.create({
      data: {
        tournamentId: tournAId,
        tournamentSportId: tournSportAId,
        teamAId: teamA1Id,
        teamBId: teamA1Id,
      },
    }),
  ); // Match_different_teams_check

  await assert.rejects(
    prisma.match.create({
      data: {
        tournamentId: tournAId,
        tournamentSportId: tournSportAId,
        teamAId: teamA1Id,
        teamBId: teamA2Id,
        winnerTeamId: teamA3Id,
      },
    }),
  ); // Match_winner_must_participate_check

  await assert.rejects(
    prisma.match.create({
      data: {
        tournamentId: tournAId,
        tournamentSportId: tournSportAId,
        teamAId: teamA1Id,
        teamBId: teamB1Id,
      },
    }),
  ); // Composite FK Match_teamBId_tournamentSportId_fkey

  await assert.rejects(
    prisma.innings.create({
      data: {
        matchId: matchAId,
        inningsNumber: 2,
        battingTeamId: teamA1Id,
        bowlingTeamId: teamA1Id,
      },
    }),
  ); // Innings_different_teams_check

  await assert.rejects(
    prisma.scoreEvent.create({
      data: {
        inningsId: inningsAId,
        sequenceNumber: 1,
        strikerId: playerA1Id,
        nonStrikerId: playerA2Id,
        bowlerId: playerA3Id,
        runsOffBat: -1,
        extras: 0,
      },
    }),
  ); // ScoreEvent_nonnegative_runs_check

  await assert.rejects(
    prisma.scoreEvent.create({
      data: {
        inningsId: inningsAId,
        sequenceNumber: 0,
        strikerId: playerA1Id,
        nonStrikerId: playerA2Id,
        bowlerId: playerA3Id,
        runsOffBat: 0,
        extras: 0,
      },
    }),
  ); // ScoreEvent_positive_sequence_check

  await assert.rejects(
    prisma.scoreEvent.create({
      data: {
        inningsId: inningsAId,
        sequenceNumber: 1,
        strikerId: playerA1Id,
        nonStrikerId: playerA1Id,
        bowlerId: playerA3Id,
        runsOffBat: 0,
        extras: 0,
      },
    }),
  ); // ScoreEvent_different_batters_check

  // TeamMembership partial unique indexes
  await assert.rejects(
    prisma.teamMembership.create({
      data: {
        teamId: teamA2Id,
        tournamentId: tournAId,
        tournamentSportId: tournSportAId,
        userId: playerA2Id,
        teamRole: "MEMBER",
        status: "ACTIVE",
      },
    }),
  ); // TeamMembership_one_active_team_per_tournament_sport

  await assert.rejects(
    prisma.teamMembership.create({
      data: {
        teamId: teamA2Id,
        tournamentId: tournAId,
        tournamentSportId: tournSportAId,
        userId: playerA1Id,
        teamRole: "CAPTAIN",
        status: "ACTIVE",
      },
    }),
  ); // TeamMembership_one_active_captain_per_team

  // Suspended & deleted SUPER_ADMIN blocked by real PostgreSQL authMiddleware
  const superUser = await prisma.user.findUniqueOrThrow({
    where: { email: SUPER_ADMIN_EMAIL },
  });
  await prisma.user.update({
    where: { id: superUser.id },
    data: { status: "SUSPENDED" },
  });
  const suspendedSuper = await request("GET", "/api/auth/me", {
    token: superToken,
  });
  assert.equal(suspendedSuper.status, 403);

  await prisma.userRole.deleteMany({ where: { userId: superUser.id } });
  await prisma.user.delete({ where: { id: superUser.id } });
  const deletedSuper = await request("GET", "/api/auth/me", {
    token: superToken,
  });
  assert.equal(deletedSuper.status, 401);
});

test("3. Phase 2 multi-sport tournament, team uniqueness, student multi-sport membership, match sport isolation, and cricket-only innings", async () => {
  // Setup an isolated university with ADMIN, Cricket, Football, and students
  const univ = await prisma.university.create({
    data: { name: "MultiSport Verification University" },
  });
  const adminRole = await prisma.role.findUniqueOrThrow({
    where: { name: "ADMIN" },
  });

  const adminUser = await prisma.user.create({
    data: {
      universityId: univ.id,
      fullName: "MS Admin",
      email: "ms.admin@verify.edu",
      passwordHash: await bcrypt.hash("AdminPass123!", 10),
    },
  });
  await prisma.userRole.create({
    data: { userId: adminUser.id, roleId: adminRole.id },
  });

  const loginRes = await request("POST", "/api/auth/login", {
    body: { email: "ms.admin@verify.edu", password: "AdminPass123!" },
  });
  assert.equal(loginRes.status, 200);
  const adminToken = loginRes.json.data.token as string;

  const cricketSport = await prisma.sport.create({
    data: { universityId: univ.id, name: "Cricket" },
  });
  const footballSport = await prisma.sport.create({
    data: { universityId: univ.id, name: "Football" },
  });

  const studentReg1 = await request("POST", "/api/auth/register", {
    body: {
      fullName: "Multi Sport Player",
      email: "ms.player1@verify.edu",
      password: "Password123!",
      universityId: univ.id,
    },
  });
  assert.equal(studentReg1.status, 201);
  const player1Id = studentReg1.json.data.user.id as string;

  const studentReg2 = await request("POST", "/api/auth/register", {
    body: {
      fullName: "Partner Player",
      email: "ms.player2@verify.edu",
      password: "Password123!",
      universityId: univ.id,
    },
  });
  assert.equal(studentReg2.status, 201);
  const player2Id = studentReg2.json.data.user.id as string;

  const studentReg3 = await request("POST", "/api/auth/register", {
    body: {
      fullName: "Bowler Player",
      email: "ms.player3@verify.edu",
      password: "Password123!",
      universityId: univ.id,
    },
  });
  assert.equal(studentReg3.status, 201);
  const player3Id = studentReg3.json.data.user.id as string;

  // A. Multi-sport tournament creation
  const festRes = await request("POST", "/api/tournaments", {
    token: adminToken,
    body: {
      name: "Annual Sports Fest",
      sportIds: [cricketSport.id, footballSport.id],
    },
  });
  assert.equal(festRes.status, 201);
  const festId = festRes.json.data.id as string;
  const tournamentSports = festRes.json.data.tournamentSports as Array<{
    id: string;
    tournamentId: string;
    universityId: string;
    sportId: string;
    sport: { id: string; name: string };
  }>;
  assert.equal(tournamentSports.length, 2);
  const tsCricket = tournamentSports.find((ts) => ts.sportId === cricketSport.id)!;
  const tsFootball = tournamentSports.find((ts) => ts.sportId === footballSport.id)!;
  assert.ok(tsCricket);
  assert.ok(tsFootball);
  assert.equal(tsCricket.tournamentId, festId);
  assert.equal(tsCricket.universityId, univ.id);
  assert.equal(tsFootball.tournamentId, festId);
  assert.equal(tsFootball.universityId, univ.id);

  // B. Team creation & per-TournamentSport name uniqueness
  const cTeam1Res = await request("POST", "/api/teams", {
    token: adminToken,
    body: { tournamentId: festId, tournamentSportId: tsCricket.id, name: "Lions" },
  });
  assert.equal(cTeam1Res.status, 201);
  const cTeam1Id = cTeam1Res.json.data.id as string;

  const cTeam2Res = await request("POST", "/api/teams", {
    token: adminToken,
    body: { tournamentId: festId, tournamentSportId: tsCricket.id, name: "Tigers" },
  });
  assert.equal(cTeam2Res.status, 201);
  const cTeam2Id = cTeam2Res.json.data.id as string;

  const dupCricketTeamRes = await request("POST", "/api/teams", {
    token: adminToken,
    body: { tournamentId: festId, tournamentSportId: tsCricket.id, name: "Lions" },
  });
  assert.equal(dupCricketTeamRes.status, 409);

  // Same team name "Lions" allowed in Football TournamentSport
  const fTeam1Res = await request("POST", "/api/teams", {
    token: adminToken,
    body: { tournamentId: festId, tournamentSportId: tsFootball.id, name: "Lions" },
  });
  assert.equal(fTeam1Res.status, 201);
  const fTeam1Id = fTeam1Res.json.data.id as string;

  const fTeam2Res = await request("POST", "/api/teams", {
    token: adminToken,
    body: { tournamentId: festId, tournamentSportId: tsFootball.id, name: "Wolves" },
  });
  assert.equal(fTeam2Res.status, 201);
  const fTeam2Id = fTeam2Res.json.data.id as string;

  // C. Team membership rules
  // 1. Student joins Cricket Lions
  const memCricket1Res = await request("POST", "/api/team-memberships", {
    token: adminToken,
    body: { teamId: cTeam1Id, userId: player1Id, teamRole: "MEMBER" },
  });
  assert.equal(memCricket1Res.status, 201);
  const memCricket1Id = memCricket1Res.json.data.id as string;

  // 2. Same student joins Football Lions in the same tournament
  const memFootballRes = await request("POST", "/api/team-memberships", {
    token: adminToken,
    body: { teamId: fTeam1Id, userId: player1Id, teamRole: "MEMBER" },
  });
  assert.equal(memFootballRes.status, 201);

  // 3. Same student cannot join a second active Cricket team (Tigers)
  const dupCricketMemRes = await request("POST", "/api/team-memberships", {
    token: adminToken,
    body: { teamId: cTeam2Id, userId: player1Id, teamRole: "MEMBER" },
  });
  assert.equal(dupCricketMemRes.status, 409);

  // 4. Student leaves Cricket Lions and joins Cricket Tigers
  const leaveRes = await request("PATCH", `/api/team-memberships/${memCricket1Id}`, {
    token: adminToken,
    body: { status: "LEFT" },
  });
  assert.equal(leaveRes.status, 200);

  const rejoinCricketRes = await request("POST", "/api/team-memberships", {
    token: adminToken,
    body: { teamId: cTeam2Id, userId: player1Id, teamRole: "MEMBER" },
  });
  assert.equal(rejoinCricketRes.status, 201);

  // 5. Historical LEFT membership is preserved
  const leftHistoryRes = await request(
    "GET",
    `/api/team-memberships?universityId=${univ.id}&userId=${player1Id}&status=LEFT`,
    { token: adminToken },
  );
  assert.equal(leftHistoryRes.status, 200);
  assert.equal(
    (leftHistoryRes.json.data as Array<{ id: string }>).some(
      (m) => m.id === memCricket1Id,
    ),
    true,
  );

  // Add teammates for Cricket scoring check
  await request("POST", "/api/team-memberships", {
    token: adminToken,
    body: { teamId: cTeam2Id, userId: player2Id, teamRole: "CAPTAIN" },
  });
  await request("POST", "/api/team-memberships", {
    token: adminToken,
    body: { teamId: cTeam1Id, userId: player3Id, teamRole: "CAPTAIN" },
  });

  const registerAndAdd = async (fullName: string, email: string, teamId: string) => {
    const reg = await request("POST", "/api/auth/register", {
      body: { fullName, email, password: "Password123!", universityId: univ.id },
    });
    assert.equal(reg.status, 201);
    const uid = reg.json.data.user.id as string;
    const mem = await request("POST", "/api/team-memberships", {
      token: adminToken,
      body: { teamId, userId: uid, teamRole: "MEMBER" },
    });
    assert.equal(mem.status, 201);
    return uid;
  };

  const extraBatterId = await registerAndAdd("Sub Batter", "sub.batter@mbm.test", cTeam2Id);
  const spareBatterId = await registerAndAdd("Spare Batter", "spare.batter@mbm.test", cTeam2Id);
  const player4Id = await registerAndAdd("Lions Bowler 2", "lions.p4@mbm.test", cTeam1Id);
  const player5Id = await registerAndAdd("Lions Bowler 3", "lions.p5@mbm.test", cTeam1Id);
  const spareBowlerId = await registerAndAdd("Lions Spare", "lions.spare@mbm.test", cTeam1Id);

  // D. Match creation & sport isolation
  const cricketMatchRes = await request("POST", "/api/matches", {
    token: adminToken,
    body: {
      tournamentId: festId,
      tournamentSportId: tsCricket.id,
      teamAId: cTeam2Id,
      teamBId: cTeam1Id,
    },
  });
  assert.equal(cricketMatchRes.status, 201);
  const cricketMatchId = cricketMatchRes.json.data.id as string;

  const footballMatchRes = await request("POST", "/api/matches", {
    token: adminToken,
    body: {
      tournamentId: festId,
      tournamentSportId: tsFootball.id,
      teamAId: fTeam1Id,
      teamBId: fTeam2Id,
    },
  });
  assert.equal(footballMatchRes.status, 201);
  const footballMatchId = footballMatchRes.json.data.id as string;

  // Cross-sport match rejected
  const crossSportMatchRes = await request("POST", "/api/matches", {
    token: adminToken,
    body: {
      tournamentId: festId,
      tournamentSportId: tsCricket.id,
      teamAId: cTeam1Id,
      teamBId: fTeam1Id,
    },
  });
  assert.equal(crossSportMatchRes.status, 400);

  // Football teams under Cricket TournamentSport rejected
  const wrongTsMatchRes = await request("POST", "/api/matches", {
    token: adminToken,
    body: {
      tournamentId: festId,
      tournamentSportId: tsCricket.id,
      teamAId: fTeam1Id,
      teamBId: fTeam2Id,
    },
  });
  assert.equal(wrongTsMatchRes.status, 400);

  // E. Cricket compatibility: innings allowed for Cricket, rejected for Football
  const footballInningsRes = await request("POST", "/api/innings", {
    token: adminToken,
    body: {
      matchId: footballMatchId,
      inningsNumber: 1,
      battingTeamId: fTeam1Id,
      bowlingTeamId: fTeam2Id,
    },
  });
  assert.equal(footballInningsRes.status, 400);

  const cricketInningsRes = await request("POST", "/api/innings", {
    token: adminToken,
    body: {
      matchId: cricketMatchId,
      inningsNumber: 1,
      battingTeamId: cTeam2Id,
      bowlingTeamId: cTeam1Id,
    },
  });
  assert.equal(cricketInningsRes.status, 201);
  const cricketInningsId = cricketInningsRes.json.data.id as string;

  await request("PATCH", `/api/matches/${cricketMatchId}`, {
    token: adminToken,
    body: { status: "LIVE" },
  });

  // Stage 3A: Starting innings without totalOvers and toss is rejected (409)
  const startWithoutTossRes = await request(
    "PATCH",
    `/api/innings/${cricketInningsId}`,
    {
      token: adminToken,
      body: { status: "IN_PROGRESS" },
    },
  );
  assert.equal(startWithoutTossRes.status, 409);

  // Set toss with wrong batting team for innings 1 -> start rejected (409)
  const firstOversRes = await request("PATCH", `/api/matches/${cricketMatchId}`, {
    token: adminToken,
    body: {
      totalOvers: 10,
      playersPerSide: 3,
      tossWinnerTeamId: cTeam1Id,
      tossDecision: "BAT",
    },
  });
  assert.equal(firstOversRes.status, 200);
  assert.equal(firstOversRes.json.data.maxOversPerBowler, 4); // max(ceil(10/5)=2, ceil(10/3)=4)

  // Invalid maxOversPerBowler override (2 * 3 < 10) -> 400
  const badBowlerCapRes = await request("PATCH", `/api/matches/${cricketMatchId}`, {
    token: adminToken,
    body: { maxOversPerBowler: 2 },
  });
  assert.equal(badBowlerCapRes.status, 400);

  // Recalculate when totalOvers changes without override, then accept valid override
  const recalcOversRes = await request("PATCH", `/api/matches/${cricketMatchId}`, {
    token: adminToken,
    body: { totalOvers: 6 },
  });
  assert.equal(recalcOversRes.status, 200);
  assert.equal(recalcOversRes.json.data.maxOversPerBowler, 2); // max(ceil(6/5)=2, ceil(6/3)=2)

  const wrongTossBattingRes = await request(
    "PATCH",
    `/api/innings/${cricketInningsId}`,
    {
      token: adminToken,
      body: { status: "IN_PROGRESS" },
    },
  );
  assert.equal(wrongTossBattingRes.status, 409);

  // Set matching toss (cTeam2Id BAT) and start innings 1
  const validMatchUpdateRes = await request(
    "PATCH",
    `/api/matches/${cricketMatchId}`,
    {
      token: adminToken,
      body: {
        totalOvers: 1,
        maxOversPerBowler: 1,
        tossWinnerTeamId: cTeam2Id,
        tossDecision: "BAT",
      },
    },
  );
  assert.equal(validMatchUpdateRes.status, 200);
  assert.equal(validMatchUpdateRes.json.data.maxOversPerBowler, 1);

  // Stage 3F: Starting innings 1 without playing XIs is rejected (409)
  const startWithoutXIRes = await request(
    "PATCH",
    `/api/innings/${cricketInningsId}`,
    {
      token: adminToken,
      body: { status: "IN_PROGRESS" },
    },
  );
  assert.equal(startWithoutXIRes.status, 409);

  const setXI1Res = await request(
    "PATCH",
    `/api/matches/${cricketMatchId}/playing-xi`,
    {
      token: adminToken,
      body: {
        teamId: cTeam2Id,
        playerIds: [player1Id, player2Id, extraBatterId],
      },
    },
  );
  assert.equal(setXI1Res.status, 200);

  const setXI2Res = await request(
    "PATCH",
    `/api/matches/${cricketMatchId}/playing-xi`,
    {
      token: adminToken,
      body: {
        teamId: cTeam1Id,
        playerIds: [player3Id, player4Id, player5Id],
      },
    },
  );
  assert.equal(setXI2Res.status, 200);

  // Guest can read both XIs
  const getXIRes = await request(
    "GET",
    `/api/matches/${cricketMatchId}/playing-xi?universityId=${univ.id}`,
  );
  assert.equal(getXIRes.status, 200);
  assert.equal(getXIRes.json.data.teamA.players.length, 3);
  assert.equal(getXIRes.json.data.teamB.players.length, 3);

  const startInningsRes = await request(
    "PATCH",
    `/api/innings/${cricketInningsId}`,
    {
      token: adminToken,
      body: { status: "IN_PROGRESS" },
    },
  );
  assert.equal(startInningsRes.status, 200);

  // Unused player in XI (player5Id) can be swapped after start, while non-XI spareBatterId cannot bat
  const swapUnusedRes = await request(
    "PATCH",
    `/api/matches/${cricketMatchId}/playing-xi`,
    {
      token: adminToken,
      body: {
        teamId: cTeam1Id,
        playerIds: [player3Id, player4Id, spareBowlerId],
      },
    },
  );
  assert.equal(swapUnusedRes.status, 200);

  // Once innings has started, changing toss/totalOvers/playersPerSide/maxOversPerBowler is blocked (409)
  const lockedMatchRes = await request(
    "PATCH",
    `/api/matches/${cricketMatchId}`,
    {
      token: adminToken,
      body: { maxOversPerBowler: 1 },
    },
  );
  assert.equal(lockedMatchRes.status, 409);

  // Stage 2: Set opening batting pair via PATCH /api/innings/:id/batting-pair
  const setPairRes = await request(
    "PATCH",
    `/api/innings/${cricketInningsId}/batting-pair`,
    {
      token: adminToken,
      body: {
        strikerId: player1Id,
        nonStrikerId: player2Id,
        expectedStrikerId: null,
        expectedNonStrikerId: null,
      },
    },
  );
  assert.equal(setPairRes.status, 200);
  assert.equal(setPairRes.json.data.currentStrikerId, player1Id);
  assert.equal(setPairRes.json.data.currentNonStrikerId, player2Id);

  // Stale expected pair must return 409
  const stalePairRes = await request(
    "PATCH",
    `/api/innings/${cricketInningsId}/batting-pair`,
    {
      token: adminToken,
      body: {
        strikerId: player2Id,
        nonStrikerId: player1Id,
        expectedStrikerId: null,
        expectedNonStrikerId: null,
      },
    },
  );
  assert.equal(stalePairRes.status, 409);

  // Stage 3B: Set current bowler via PATCH /api/innings/:id/bowler
  const setBowlerRes = await request(
    "PATCH",
    `/api/innings/${cricketInningsId}/bowler`,
    {
      token: adminToken,
      body: {
        bowlerId: player3Id,
        expectedBowlerId: null,
      },
    },
  );
  assert.equal(setBowlerRes.status, 200);
  assert.equal(setBowlerRes.json.data.currentBowlerId, player3Id);

  // Stale expectedBowlerId must return 409
  const staleBowlerRes = await request(
    "PATCH",
    `/api/innings/${cricketInningsId}/bowler`,
    {
      token: adminToken,
      body: {
        bowlerId: player3Id,
        expectedBowlerId: null,
      },
    },
  );
  assert.equal(staleBowlerRes.status, 409);

  // Mismatched bowlerId on delivery must return 409
  const mismatchedBowlerDeliveryRes = await request("POST", "/api/score-events", {
    token: adminToken,
    body: {
      inningsId: cricketInningsId,
      bowlerId: player1Id,
      runsOffBat: 1,
      extras: 0,
      completedRuns: 1,
    },
  });
  assert.equal(mismatchedBowlerDeliveryRes.status, 409);

  const scoreRes = await request("POST", "/api/score-events", {
    token: adminToken,
    body: {
      inningsId: cricketInningsId,
      strikerId: player1Id,
      nonStrikerId: player2Id,
      bowlerId: player3Id,
      runsOffBat: 4,
      extras: 0,
      completedRuns: 4,
    },
  });
  assert.equal(scoreRes.status, 201);

  // Stage 3F: Removing a player who already batted/bowled (player1Id) is rejected (409), and non-XI spareBatterId is rejected (400)
  const removeUsedPlayerRes = await request(
    "PATCH",
    `/api/matches/${cricketMatchId}/playing-xi`,
    {
      token: adminToken,
      body: {
        teamId: cTeam2Id,
        playerIds: [player2Id, extraBatterId, spareBatterId],
      },
    },
  );
  assert.equal(removeUsedPlayerRes.status, 409);

  const nonXIBatterRes = await request(
    "PATCH",
    `/api/innings/${cricketInningsId}/retired-hurt`,
    {
      token: adminToken,
      body: {
        retiredBatterId: player1Id,
        replacementBatterId: spareBatterId,
        expectedStrikerId: player1Id,
        expectedNonStrikerId: player2Id,
      },
    },
  );
  assert.equal(nonXIBatterRes.status, 400);

  // Stage 3D: Retired hurt on innings 1, stale check, replacement at retired end, and return via batting-pair
  const retireHurtRes = await request(
    "PATCH",
    `/api/innings/${cricketInningsId}/retired-hurt`,
    {
      token: adminToken,
      body: {
        retiredBatterId: player1Id,
        replacementBatterId: extraBatterId,
        expectedStrikerId: player1Id,
        expectedNonStrikerId: player2Id,
      },
    },
  );
  assert.equal(retireHurtRes.status, 200);
  assert.equal(retireHurtRes.json.data.innings.currentStrikerId, extraBatterId);
  assert.equal(retireHurtRes.json.data.innings.currentNonStrikerId, player2Id);
  assert.equal(retireHurtRes.json.data.innings.wickets, 0);
  assert.equal(retireHurtRes.json.data.innings.totalBalls, 1);
  assert.equal(retireHurtRes.json.data.scoreEvent.eventType, "RETIRED_HURT");

  // Retired-hurt batter (player1Id) can return later via batting-pair
  const returnBatterRes = await request(
    "PATCH",
    `/api/innings/${cricketInningsId}/batting-pair`,
    {
      token: adminToken,
      body: {
        strikerId: player1Id,
        nonStrikerId: player2Id,
        expectedStrikerId: extraBatterId,
        expectedNonStrikerId: player2Id,
      },
    },
  );
  assert.equal(returnBatterRes.status, 200);

  // Stage 3G: Fielder rules on dismissals (CAUGHT, STUMPED, substitute fielder)
  const caughtNoFielderRes = await request("POST", "/api/score-events", {
    token: adminToken,
    body: {
      inningsId: cricketInningsId,
      runsOffBat: 0,
      extras: 0,
      completedRuns: 0,
      dismissedPlayerId: player1Id,
      dismissalType: "CAUGHT",
      incomingBatterId: extraBatterId,
    },
  });
  assert.equal(caughtNoFielderRes.status, 400);

  const stumpedByBowlerRes = await request("POST", "/api/score-events", {
    token: adminToken,
    body: {
      inningsId: cricketInningsId,
      runsOffBat: 0,
      extras: 0,
      completedRuns: 0,
      dismissedPlayerId: player1Id,
      dismissalType: "STUMPED",
      incomingBatterId: extraBatterId,
      fielderId: player3Id, // current bowler cannot stump
    },
  });
  assert.equal(stumpedByBowlerRes.status, 400);

  const stumpedBySubRes = await request("POST", "/api/score-events", {
    token: adminToken,
    body: {
      inningsId: cricketInningsId,
      runsOffBat: 0,
      extras: 0,
      completedRuns: 0,
      dismissedPlayerId: player1Id,
      dismissalType: "STUMPED",
      incomingBatterId: extraBatterId,
      fielderId: player5Id, // sub not in bowling XI cannot stump
    },
  });
  assert.equal(stumpedBySubRes.status, 400);

  const caughtBySubRes = await request("POST", "/api/score-events", {
    token: adminToken,
    body: {
      inningsId: cricketInningsId,
      runsOffBat: 0,
      extras: 0,
      completedRuns: 0,
      dismissedPlayerId: player1Id,
      dismissalType: "CAUGHT",
      incomingBatterId: extraBatterId,
      fielderId: player5Id, // active bowling-team sub allowed for CAUGHT
    },
  });
  assert.equal(caughtBySubRes.status, 201);
  assert.equal(caughtBySubRes.json.data.scoreEvent.fielderId, player5Id);

  // Failed transaction inside createScoreEvent leaves no ScoreEvent or Innings change
  const failedScoreRes = await request("POST", "/api/score-events", {
    token: adminToken,
    body: {
      inningsId: cricketInningsId,
      runsOffBat: 0,
      extras: 0,
      completedRuns: 0,
      dismissedPlayerId: extraBatterId,
      dismissalType: "CAUGHT",
      fielderId: player4Id,
      incomingBatterId: player3Id, // bowling team player cannot bat
    },
  });
  assert.equal(failedScoreRes.status, 400);

  const eventsAfterFailure = await prisma.scoreEvent.findMany({
    where: { inningsId: cricketInningsId },
  });
  assert.equal(eventsAfterFailure.length, 3);

  const inningsAfterFailure = await prisma.innings.findUnique({
    where: { id: cricketInningsId },
  });
  assert.equal(inningsAfterFailure?.totalRuns, 4);
  assert.equal(inningsAfterFailure?.totalBalls, 2);
  assert.equal(inningsAfterFailure?.wickets, 1);
  assert.equal(inningsAfterFailure?.currentStrikerId, extraBatterId);
  assert.equal(inningsAfterFailure?.currentNonStrikerId, player2Id);

  // Stage 5B: Verify scoring-state returns legal deliveries in currentOverEvents when totalBalls % 6 > 0
  const midOverScoringStateRes = await request(
    "GET",
    `/api/innings/${cricketInningsId}/scoring-state?universityId=${univ.id}`,
  );
  assert.equal(midOverScoringStateRes.status, 200);
  const midOverState = midOverScoringStateRes.json.data;
  assert.equal(midOverState.innings.totalBalls, 2);
  const midOverLegalEvents = midOverState.currentOverEvents.filter(
    (ev: { extraType?: string | null; eventType: string }) =>
      ev.eventType !== "PENALTY" &&
      ev.eventType !== "RETIRED_HURT" &&
      ev.extraType !== "WIDE" &&
      ev.extraType !== "NO_BALL",
  );
  assert.equal(midOverLegalEvents.length, 2);

  // Stage 3C: Max 2 innings, innings 2 rules, target, chase completion, and result lock
  const innings3Res = await request("POST", "/api/innings", {
    token: adminToken,
    body: {
      matchId: cricketMatchId,
      inningsNumber: 3,
      battingTeamId: cTeam1Id,
      bowlingTeamId: cTeam2Id,
    },
  });
  assert.equal(innings3Res.status, 400);

  // Unswapped innings 2 rejected (400)
  const badTeamsInnings2Res = await request("POST", "/api/innings", {
    token: adminToken,
    body: {
      matchId: cricketMatchId,
      inningsNumber: 2,
      battingTeamId: cTeam2Id,
      bowlingTeamId: cTeam1Id,
    },
  });
  assert.equal(badTeamsInnings2Res.status, 400);

  // Valid swapped innings 2 created, but cannot start while innings 1 is IN_PROGRESS (409)
  const innings2Res = await request("POST", "/api/innings", {
    token: adminToken,
    body: {
      matchId: cricketMatchId,
      inningsNumber: 2,
      battingTeamId: cTeam1Id,
      bowlingTeamId: cTeam2Id,
    },
  });
  assert.equal(innings2Res.status, 201);
  const innings2Id = innings2Res.json.data.id as string;

  const earlyStart2Res = await request("PATCH", `/api/innings/${innings2Id}`, {
    token: adminToken,
    body: { status: "IN_PROGRESS" },
  });
  assert.equal(earlyStart2Res.status, 409);

  // Complete innings 1, then start innings 2 and verify targetRuns = 5
  const completeInnings1Res = await request(
    "PATCH",
    `/api/innings/${cricketInningsId}`,
    {
      token: adminToken,
      body: { status: "COMPLETED" },
    },
  );
  assert.equal(completeInnings1Res.status, 200);

  const startInnings2Res = await request("PATCH", `/api/innings/${innings2Id}`, {
    token: adminToken,
    body: { status: "IN_PROGRESS" },
  });
  assert.equal(startInnings2Res.status, 200);
  assert.equal(startInnings2Res.json.data.targetRuns, 5);

  // Stage 3E: Revise target on innings 2 to 6 via PATCH /api/innings/:id/limits
  const reviseTargetRes = await request(
    "PATCH",
    `/api/innings/${innings2Id}/limits`,
    {
      token: adminToken,
      body: {
        revisedTarget: 6,
        expectedOversLimit: null,
        expectedMaxOversPerBowler: null,
        expectedRevisedTarget: null,
      },
    },
  );
  assert.equal(reviseTargetRes.status, 200);
  assert.equal(reviseTargetRes.json.data.revisedTarget, 6);
  assert.equal(reviseTargetRes.json.data.targetRuns, 6);

  const matchWithTargetRes = await request(
    "GET",
    `/api/matches/${cricketMatchId}?universityId=${univ.id}`,
  );
  assert.equal(matchWithTargetRes.status, 200);
  assert.equal(matchWithTargetRes.json.data.targetRuns, 6);

  // Chase revised target via two penalty-run events (5 < 6 stays IN_PROGRESS, +1 = 6 >= 6 wins)
  const firstPenaltyRes = await request("POST", "/api/score-events", {
    token: adminToken,
    body: {
      inningsId: innings2Id,
      runsOffBat: 0,
      extras: 5,
      extraType: "PENALTY",
      eventType: "PENALTY_RUNS",
    },
  });
  assert.equal(firstPenaltyRes.status, 201);

  const midChaseMatchRes = await request(
    "GET",
    `/api/matches/${cricketMatchId}?universityId=${univ.id}`,
  );
  assert.equal(midChaseMatchRes.json.data.status, "LIVE");

  const chaseWinRes = await request("POST", "/api/score-events", {
    token: adminToken,
    body: {
      inningsId: innings2Id,
      runsOffBat: 0,
      extras: 1,
      extraType: "PENALTY",
      eventType: "PENALTY_RUNS",
    },
  });
  assert.equal(chaseWinRes.status, 201);

  const completedMatchRes = await request(
    "GET",
    `/api/matches/${cricketMatchId}?universityId=${univ.id}`,
  );
  assert.equal(completedMatchRes.json.data.status, "COMPLETED");
  assert.equal(completedMatchRes.json.data.winnerTeamId, cTeam1Id);
  assert.equal(
    completedMatchRes.json.data.resultDescription,
    "Lions won by 2 wickets",
  );

  // Stage 4A: Undo winning penalty event -> reopens innings 2 & match, stale undo 409, then re-win
  const winningEventId = chaseWinRes.json.data.scoreEvent.id as string;
  const undoChaseRes = await request(
    "POST",
    `/api/innings/${innings2Id}/undo`,
    {
      token: adminToken,
      body: { expectedLastEventId: winningEventId },
    },
  );
  assert.equal(undoChaseRes.status, 200);
  assert.equal(undoChaseRes.json.data.innings.status, "IN_PROGRESS");
  assert.equal(undoChaseRes.json.data.innings.totalRuns, 5);
  assert.equal(undoChaseRes.json.data.undoneEvent.isUndone, true);

  const reopenedMatchRes = await request(
    "GET",
    `/api/matches/${cricketMatchId}?universityId=${univ.id}`,
  );
  assert.equal(reopenedMatchRes.json.data.status, "LIVE");
  assert.equal(reopenedMatchRes.json.data.winnerTeamId, null);

  // Undone event is excluded from GET /api/innings/:id _count.scoreEvents and cannot be edited (409)
  const inningsAfterUndoRes = await request(
    "GET",
    `/api/innings/${innings2Id}?universityId=${univ.id}`,
  );
  assert.equal(inningsAfterUndoRes.status, 200);
  assert.equal(inningsAfterUndoRes.json.data._count.scoreEvents, 1);

  // Stage 5A: Guest-accessible GET /api/innings/:id/scoring-state excludes undone events
  const scoringStateRes = await request(
    "GET",
    `/api/innings/${innings2Id}/scoring-state?universityId=${univ.id}`,
  );
  assert.equal(scoringStateRes.status, 200);
  assert.equal(scoringStateRes.json.data.innings.totalRuns, 5);
  assert.equal(scoringStateRes.json.data.innings.targetRuns, 6);
  assert.equal(
    scoringStateRes.json.data.lastActiveEventId,
    firstPenaltyRes.json.data.scoreEvent.id,
  );
  assert.equal(scoringStateRes.json.data.currentOverEvents.length, 1);

  const editUndoneRes = await request(
    "PATCH",
    `/api/score-events/${winningEventId}/correct`,
    {
      token: adminToken,
      body: { extras: 2, reason: "Try editing undone event" },
    },
  );
  assert.equal(editUndoneRes.status, 409);

  // Stale undo with same event ID returns 409
  const staleUndoRes = await request(
    "POST",
    `/api/innings/${innings2Id}/undo`,
    {
      token: adminToken,
      body: { expectedLastEventId: winningEventId },
    },
  );
  assert.equal(staleUndoRes.status, 409);

  // Undoing innings 1 after innings 2 started returns 409
  const undoInnings1Res = await request(
    "POST",
    `/api/innings/${cricketInningsId}/undo`,
    {
      token: adminToken,
      body: { expectedLastEventId: caughtBySubRes.json.data.scoreEvent.id },
    },
  );
  assert.equal(undoInnings1Res.status, 409);

  // Re-score winning run (sequence number increments past undone event) -> match completes again
  const reWinRes = await request("POST", "/api/score-events", {
    token: adminToken,
    body: {
      inningsId: innings2Id,
      runsOffBat: 0,
      extras: 1,
      extraType: "PENALTY",
      eventType: "PENALTY_RUNS",
    },
  });
  assert.equal(reWinRes.status, 201);
  assert.equal(reWinRes.json.data.scoreEvent.sequenceNumber, 3);

  // Scoring after completion rejected (409)
  const postCompletionScoreRes = await request("POST", "/api/score-events", {
    token: adminToken,
    body: {
      inningsId: innings2Id,
      runsOffBat: 0,
      extras: 5,
      extraType: "PENALTY",
      eventType: "PENALTY_RUNS",
    },
  });
  assert.equal(postCompletionScoreRes.status, 409);

  // Contradicting manual match result edit rejected (409), while CANCELLED still works
  const contradictingResultRes = await request(
    "PATCH",
    `/api/matches/${cricketMatchId}`,
    {
      token: adminToken,
      body: { winnerTeamId: cTeam2Id },
    },
  );
  assert.equal(contradictingResultRes.status, 409);

  const cancelMatchRes = await request(
    "PATCH",
    `/api/matches/${cricketMatchId}`,
    {
      token: adminToken,
      body: { status: "CANCELLED" },
    },
  );
  assert.equal(cancelMatchRes.status, 200);
  assert.equal(cancelMatchRes.json.data.status, "CANCELLED");
});
