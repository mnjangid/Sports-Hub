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
  const tournAId = (
    await request("POST", "/api/tournaments", {
      token: adminAToken,
      body: { name: "MBM Cricket Cup", sportId: cricketAId },
    })
  ).json.data.id as string;
  const tournBId = (
    await request("POST", "/api/tournaments", {
      token: adminBToken,
      body: { name: "Partner Cricket Cup", sportId: cricketBId },
    })
  ).json.data.id as string;

  const teamA1Id = (
    await request("POST", "/api/teams", {
      token: coordAToken,
      body: { tournamentId: tournAId, name: "MBM Alpha" },
    })
  ).json.data.id as string;
  const teamA2Id = (
    await request("POST", "/api/teams", {
      token: coordAToken,
      body: { tournamentId: tournAId, name: "MBM Beta" },
    })
  ).json.data.id as string;
  const teamA3Id = (
    await request("POST", "/api/teams", {
      token: coordAToken,
      body: { tournamentId: tournAId, name: "MBM Gamma" },
    })
  ).json.data.id as string;

  const teamB1Id = (
    await request("POST", "/api/teams", {
      token: coordBToken,
      body: { tournamentId: tournBId, name: "Partner Titans" },
    })
  ).json.data.id as string;
  const teamB2Id = (
    await request("POST", "/api/teams", {
      token: coordBToken,
      body: { tournamentId: tournBId, name: "Partner Knights" },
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
      body: { tournamentId: tournAId, teamAId: teamA1Id, teamBId: teamA2Id },
    })
  ).json.data.id as string;
  await request("PATCH", `/api/matches/${matchAId}`, {
    token: coordAToken,
    body: { status: "LIVE" },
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
      body: { tournamentId: tournBId, teamAId: teamB1Id, teamBId: teamB2Id },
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
        teamAId: teamA1Id,
        teamBId: teamA1Id,
      },
    }),
  ); // Match_different_teams_check

  await assert.rejects(
    prisma.match.create({
      data: {
        tournamentId: tournAId,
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
        teamAId: teamA1Id,
        teamBId: teamB1Id,
      },
    }),
  ); // Composite FK Match_teamBId_tournamentId_fkey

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
        userId: playerA2Id,
        teamRole: "MEMBER",
        status: "ACTIVE",
      },
    }),
  ); // TeamMembership_one_active_team_per_tournament

  await assert.rejects(
    prisma.teamMembership.create({
      data: {
        teamId: teamA2Id,
        tournamentId: tournAId,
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
