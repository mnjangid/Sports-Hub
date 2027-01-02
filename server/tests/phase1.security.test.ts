import test, { afterEach, before } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import { PassThrough } from "node:stream";
import type { Socket } from "node:net";
import jwt from "jsonwebtoken";
import app from "../src/app.js";
import { prisma } from "../src/db/prisma.js";

type RestoreFn = () => void;

const restorers: RestoreFn[] = [];

const UNIV_A = "11111111-1111-1111-1111-111111111111";
const UNIV_B = "22222222-2222-2222-2222-222222222222";
const USER_ADMIN_A = "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa";
const USER_SUPER_ADMIN = "bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb";
const USER_COORD_A = "cccccccc-cccc-cccc-cccc-cccccccccccc";
const USER_STUDENT_A = "dddddddd-dddd-dddd-dddd-dddddddddddd";
const SPORT_A = "33333333-3333-3333-3333-333333333333";
const SPORT_B = "44444444-4444-4444-4444-444444444444";
const INNINGS_1 = "55555555-5555-5555-5555-555555555555";
const MATCH_1 = "66666666-6666-6666-6666-666666666666";

function stubMethod<T extends object, K extends keyof T>(
  obj: T,
  method: K,
  impl: T[K],
) {
  const original = obj[method];
  obj[method] = impl;
  restorers.push(() => {
    obj[method] = original;
  });
}

function makeToken(userId: string, universityId: string | null) {
  const secret = process.env.JWT_SECRET || "test-secret";
  return jwt.sign({ userId, universityId }, secret, { expiresIn: "1h" });
}

function mockAuthUser(
  userId: string,
  universityId: string | null,
  roles: string[],
  status: "ACTIVE" | "SUSPENDED" | "DEACTIVATED" = "ACTIVE",
) {
  stubMethod(prisma.user, "findUnique", (async () => ({
    id: userId,
    universityId,
    fullName: "Test User",
    email: "user@example.com",
    rollNumber: null,
    department: null,
    academicYear: null,
    phoneNumber: null,
    profilePhotoUrl: null,
    status,
    createdAt: new Date(),
    userRoles: roles.map((name) => ({ role: { name } })),
  })) as unknown as typeof prisma.user.findUnique);

  stubMethod(prisma.userRole, "findMany", (async (args?: {
    where?: { role?: { name?: { in?: string[] } } };
  }) => {
    const allowed = args?.where?.role?.name?.in;
    const matched = allowed
      ? roles.filter((r) => allowed.includes(r))
      : roles;
    return matched.map((name) => ({ role: { name } }));
  }) as unknown as typeof prisma.userRole.findMany);

  stubMethod(prisma.userRole, "findFirst", (async (args?: {
    where?: { role?: { name?: string } };
  }) => {
    const target = args?.where?.role?.name;
    if (target && roles.includes(target)) {
      return { userId };
    }
    return null;
  }) as unknown as typeof prisma.userRole.findFirst);
}

async function request(
  method: string,
  path: string,
  options?: { token?: string; body?: unknown },
) {
  const reqSocket = new PassThrough() as unknown as Socket & {
    remoteAddress?: string;
  };
  reqSocket.remoteAddress = "127.0.0.1";

  const req = new http.IncomingMessage(reqSocket);
  req.method = method;
  req.url = path;
  req.headers = {};

  if (options?.token) {
    req.headers["authorization"] = `Bearer ${options.token}`;
  }

  let bodyBuffer: Buffer | undefined;
  if (options?.body !== undefined) {
    bodyBuffer = Buffer.from(JSON.stringify(options.body), "utf8");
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
    json: { success: boolean; message?: string; data?: unknown };
  }>((resolve, reject) => {
    res.on("finish", () => {
      try {
        const raw = Buffer.concat(chunks).toString("utf8");
        const headerEnd = raw.indexOf("\r\n\r\n");
        const bodyText = headerEnd !== -1 ? raw.slice(headerEnd + 4) : raw;
        const json = JSON.parse(bodyText) as {
          success: boolean;
          message?: string;
          data?: unknown;
        };
        resolve({ status: res.statusCode, json });
      } catch (err) {
        reject(err);
      }
    });

    res.on("error", reject);
    app(req, res);
  });
}

before(() => {
  if (!process.env.JWT_SECRET) {
    process.env.JWT_SECRET = "test-secret";
  }
});

afterEach(() => {
  while (restorers.length > 0) {
    const restore = restorers.pop();
    restore?.();
  }
});

test("authMiddleware rejects suspended users even with valid JWT", async () => {
  mockAuthUser(USER_STUDENT_A, UNIV_A, ["STUDENT"], "SUSPENDED");
  const token = makeToken(USER_STUDENT_A, UNIV_A);

  const res = await request("GET", "/api/auth/me", { token });
  assert.equal(res.status, 403);
  assert.equal(res.json.message, "This account is inactive.");
});

test("authMiddleware rejects deleted user with valid JWT", async () => {
  stubMethod(
    prisma.user,
    "findUnique",
    (async () => null) as unknown as typeof prisma.user.findUnique,
  );
  const token = makeToken(USER_STUDENT_A, UNIV_A);

  const res = await request("GET", "/api/auth/me", { token });
  assert.equal(res.status, 401);
});

test("authMiddleware allows active user", async () => {
  mockAuthUser(USER_STUDENT_A, UNIV_A, ["STUDENT"], "ACTIVE");
  const token = makeToken(USER_STUDENT_A, UNIV_A);

  const res = await request("GET", "/api/auth/me", { token });
  assert.equal(res.status, 200);
  assert.equal(res.json.success, true);
});

test("register rejects inactive university", async () => {
  stubMethod(prisma.university, "findUnique", (async () => ({
    id: UNIV_A,
    status: "INACTIVE",
  })) as unknown as typeof prisma.university.findUnique);

  const res = await request("POST", "/api/auth/register", {
    body: {
      fullName: "Student One",
      email: "student1@example.com",
      password: "password123",
      universityId: UNIV_A,
    },
  });

  assert.equal(res.status, 400);
  assert.equal(res.json.message, "The specified university is not active.");
});

test("register returns 500 if STUDENT role is not seeded", async () => {
  stubMethod(prisma.university, "findUnique", (async () => ({
    id: UNIV_A,
    status: "ACTIVE",
  })) as unknown as typeof prisma.university.findUnique);
  stubMethod(
    prisma.role,
    "findUnique",
    (async () => null) as unknown as typeof prisma.role.findUnique,
  );

  const res = await request("POST", "/api/auth/register", {
    body: {
      fullName: "Student One",
      email: "student1@example.com",
      password: "password123",
      universityId: UNIV_A,
    },
  });

  assert.equal(res.status, 500);
});

test("university write routes block unauthenticated requests", async () => {
  const createRes = await request("POST", "/api/universities", {
    body: { name: "MBM University" },
  });
  const patchRes = await request("PATCH", `/api/universities/${UNIV_A}`, {
    body: { name: "Hacked" },
  });
  const deleteRes = await request("DELETE", `/api/universities/${UNIV_A}`);

  assert.equal(createRes.status, 401);
  assert.equal(patchRes.status, 401);
  assert.equal(deleteRes.status, 401);
});

test("university ADMIN cannot create, deactivate, or update another university or its status", async () => {
  mockAuthUser(USER_ADMIN_A, UNIV_A, ["ADMIN"]);
  const token = makeToken(USER_ADMIN_A, UNIV_A);

  const createRes = await request("POST", "/api/universities", {
    token,
    body: { name: "New Univ" },
  });
  assert.equal(createRes.status, 403);

  const deleteRes = await request("DELETE", `/api/universities/${UNIV_A}`, {
    token,
  });
  assert.equal(deleteRes.status, 403);

  const otherPatchRes = await request("PATCH", `/api/universities/${UNIV_B}`, {
    token,
    body: { description: "Tampered" },
  });
  assert.equal(otherPatchRes.status, 403);

  const statusPatchRes = await request("PATCH", `/api/universities/${UNIV_A}`, {
    token,
    body: { status: "INACTIVE" },
  });
  assert.equal(statusPatchRes.status, 403);
});

test("university ADMIN can update own university branding and SUPER_ADMIN can create/deactivate", async () => {
  mockAuthUser(USER_ADMIN_A, UNIV_A, ["ADMIN"]);
  stubMethod(prisma.university, "findUnique", (async () => ({
    id: UNIV_A,
  })) as unknown as typeof prisma.university.findUnique);
  stubMethod(prisma.university, "update", (async () => ({
    id: UNIV_A,
    name: "MBM University",
    description: "Official",
    status: "ACTIVE",
  })) as unknown as typeof prisma.university.update);

  const adminToken = makeToken(USER_ADMIN_A, UNIV_A);
  const ownPatch = await request("PATCH", `/api/universities/${UNIV_A}`, {
    token: adminToken,
    body: { description: "Official" },
  });
  assert.equal(ownPatch.status, 200);

  mockAuthUser(USER_SUPER_ADMIN, UNIV_A, ["SUPER_ADMIN"]);
  stubMethod(prisma.university, "create", (async () => ({
    id: UNIV_B,
    name: "Partner University",
    status: "ACTIVE",
  })) as unknown as typeof prisma.university.create);

  const superToken = makeToken(USER_SUPER_ADMIN, UNIV_A);
  const createRes = await request("POST", "/api/universities", {
    token: superToken,
    body: { name: "Partner University" },
  });
  assert.equal(createRes.status, 201);

  const deleteRes = await request("DELETE", `/api/universities/${UNIV_A}`, {
    token: superToken,
  });
  assert.equal(deleteRes.status, 200);
});

test("sport routes enforce university tenant isolation for ADMIN", async () => {
  mockAuthUser(USER_ADMIN_A, UNIV_A, ["ADMIN"]);
  const token = makeToken(USER_ADMIN_A, UNIV_A);

  const crossCreate = await request("POST", "/api/sports", {
    token,
    body: { universityId: UNIV_B, name: "Cricket" },
  });
  assert.equal(crossCreate.status, 403);

  stubMethod(prisma.sport, "findUnique", (async () => ({
    id: SPORT_B,
    universityId: UNIV_B,
  })) as unknown as typeof prisma.sport.findUnique);

  const crossPatch = await request("PATCH", `/api/sports/${SPORT_B}`, {
    token,
    body: { name: "Hacked Sport" },
  });
  assert.equal(crossPatch.status, 403);

  const crossDelete = await request("DELETE", `/api/sports/${SPORT_B}`, {
    token,
  });
  assert.equal(crossDelete.status, 403);

  stubMethod(prisma.university, "findUnique", (async () => ({
    id: UNIV_A,
    status: "ACTIVE",
  })) as unknown as typeof prisma.university.findUnique);
  stubMethod(prisma.sport, "create", (async () => ({
    id: SPORT_A,
    universityId: UNIV_A,
    name: "Cricket",
    status: "ACTIVE",
  })) as unknown as typeof prisma.sport.create);

  const validCreate = await request("POST", "/api/sports", {
    token,
    body: { name: "Cricket" },
  });
  assert.equal(validCreate.status, 201);
});

test("POST /api/tournaments authorizes using sportId and enforces university ownership", async () => {
  mockAuthUser(USER_ADMIN_A, UNIV_A, ["ADMIN"]);
  const adminToken = makeToken(USER_ADMIN_A, UNIV_A);

  const missingSportId = await request("POST", "/api/tournaments", {
    token: adminToken,
    body: { name: "MBM Cup" },
  });
  assert.equal(missingSportId.status, 400);

  stubMethod(prisma.sport, "findUnique", (async () => ({
    id: SPORT_B,
    universityId: UNIV_B,
    status: "ACTIVE",
  })) as unknown as typeof prisma.sport.findUnique);

  const crossTenant = await request("POST", "/api/tournaments", {
    token: adminToken,
    body: { name: "MBM Cup", sportId: SPORT_B },
  });
  assert.equal(crossTenant.status, 403);

  stubMethod(prisma.sport, "findUnique", (async () => ({
    id: SPORT_A,
    universityId: UNIV_A,
    status: "INACTIVE",
  })) as unknown as typeof prisma.sport.findUnique);

  const inactiveSport = await request("POST", "/api/tournaments", {
    token: adminToken,
    body: { name: "MBM Cup", sportId: SPORT_A },
  });
  assert.equal(inactiveSport.status, 400);

  stubMethod(prisma.sport, "findUnique", (async () => ({
    id: SPORT_A,
    universityId: UNIV_A,
    status: "ACTIVE",
  })) as unknown as typeof prisma.sport.findUnique);
  stubMethod(prisma, "$transaction", (async (
    fn: (tx: unknown) => Promise<unknown>,
  ) =>
    fn({
      sport: {
        findMany: async () => [
          { id: SPORT_A, universityId: UNIV_A, status: "ACTIVE" },
        ],
      },
      tournament: {
        create: async () => ({
          id: "77777777-7777-7777-7777-777777777777",
          universityId: UNIV_A,
          name: "MBM Cup",
          status: "DRAFT",
        }),
        findUniqueOrThrow: async () => ({
          id: "77777777-7777-7777-7777-777777777777",
          universityId: UNIV_A,
          name: "MBM Cup",
          status: "DRAFT",
          tournamentSports: [
            {
              sportId: SPORT_A,
              sport: { id: SPORT_A, name: "Cricket", status: "ACTIVE" },
            },
          ],
        }),
      },
      tournamentSport: {
        createMany: async () => ({ count: 1 }),
      },
    })) as unknown as typeof prisma.$transaction);

  const validCreate = await request("POST", "/api/tournaments", {
    token: adminToken,
    body: { name: "MBM Cup", sportId: SPORT_A },
  });
  assert.equal(validCreate.status, 201);

  mockAuthUser(USER_COORD_A, UNIV_A, ["COORDINATOR"]);
  const coordToken = makeToken(USER_COORD_A, UNIV_A);
  const coordCreate = await request("POST", "/api/tournaments", {
    token: coordToken,
    body: { name: "MBM Cup", sportId: SPORT_A },
  });
  assert.equal(coordCreate.status, 403);
});

test("PATCH /api/innings/:id blocks direct totalRuns/wickets/totalBalls edits and validates transitions", async () => {
  mockAuthUser(USER_ADMIN_A, UNIV_A, ["ADMIN"]);
  const adminToken = makeToken(USER_ADMIN_A, UNIV_A);

  stubMethod(prisma.innings, "findUnique", (async () => ({
    id: INNINGS_1,
    matchId: MATCH_1,
    inningsNumber: 1,
    battingTeamId: "team-a",
    status: "NOT_STARTED",
    match: {
      id: MATCH_1,
      status: "LIVE",
      teamAId: "team-a",
      teamBId: "team-b",
      totalOvers: 20,
      playersPerSide: 11,
      tossWinnerTeamId: "team-a",
      tossDecision: "BAT",
      tournamentSport: {
        sportId: SPORT_A,
        universityId: UNIV_A,
      },
      tournament: {
        sportId: SPORT_A,
        sport: { universityId: UNIV_A },
      },
    },
  })) as unknown as typeof prisma.innings.findUnique);

  const tamperRes = await request("PATCH", `/api/innings/${INNINGS_1}`, {
    token: adminToken,
    body: { totalRuns: 999 },
  });
  assert.equal(tamperRes.status, 400);

  stubMethod(
    prisma.innings,
    "findFirst",
    (async () => null) as unknown as typeof prisma.innings.findFirst,
  );
  stubMethod(prisma.innings, "update", (async () => ({
    id: INNINGS_1,
    matchId: MATCH_1,
    status: "IN_PROGRESS",
  })) as unknown as typeof prisma.innings.update);
  stubMethod(prisma, "$transaction", (async (fn: (tx: unknown) => Promise<unknown>) =>
    fn({
      innings: prisma.innings,
      match: prisma.match,
      matchLineupPlayer: { count: async () => 11 },
    })) as unknown as typeof prisma.$transaction);

  const startRes = await request("PATCH", `/api/innings/${INNINGS_1}`, {
    token: adminToken,
    body: { status: "IN_PROGRESS" },
  });
  assert.equal(startRes.status, 200);

  stubMethod(prisma.innings, "findUnique", (async () => ({
    id: INNINGS_1,
    matchId: MATCH_1,
    status: "COMPLETED",
    match: {
      id: MATCH_1,
      status: "LIVE",
      tournamentSport: {
        sportId: SPORT_A,
        universityId: UNIV_A,
      },
      tournament: {
        sportId: SPORT_A,
        sport: { universityId: UNIV_A },
      },
    },
  })) as unknown as typeof prisma.innings.findUnique);

  const reopenRes = await request("PATCH", `/api/innings/${INNINGS_1}`, {
    token: adminToken,
    body: { status: "IN_PROGRESS" },
  });
  assert.equal(reopenRes.status, 409);
});

test("scoreEvent endpoints return standardized HTTP status codes via errorHandler", async () => {
  mockAuthUser(USER_ADMIN_A, UNIV_A, ["ADMIN"]);
  const adminToken = makeToken(USER_ADMIN_A, UNIV_A);

  stubMethod(prisma.innings, "findUnique", (async () => ({
    id: INNINGS_1,
    match: {
      tournamentSport: {
        sportId: SPORT_A,
        universityId: UNIV_A,
      },
      tournament: {
        sportId: SPORT_A,
        sport: { universityId: UNIV_A },
      },
    },
  })) as unknown as typeof prisma.innings.findUnique);

  const badInputRes = await request("POST", "/api/score-events", {
    token: adminToken,
    body: { inningsId: INNINGS_1, runsOffBat: -1, extras: 0 },
  });
  assert.equal(badInputRes.status, 400);

  stubMethod(prisma.scoreEvent, "findUnique", (async () => ({
    id: "88888888-8888-8888-8888-888888888888",
    innings: {
      match: {
        tournamentSport: {
          sportId: SPORT_A,
          universityId: UNIV_A,
        },
        tournament: {
          sportId: SPORT_A,
          sport: { universityId: UNIV_A },
        },
      },
    },
  })) as unknown as typeof prisma.scoreEvent.findUnique);

  stubMethod(prisma, "$transaction", (async (
    fn: (tx: unknown) => Promise<unknown>,
  ) =>
    fn({
      scoreEvent: {
        findUnique: async () => null,
      },
    })) as unknown as typeof prisma.$transaction);

  const notFoundRes = await request(
    "PATCH",
    "/api/score-events/88888888-8888-8888-8888-888888888888/correct",
    {
      token: adminToken,
      body: { runsOffBat: 2, reason: "Fix score" },
    },
  );
  assert.equal(notFoundRes.status, 404);
});

test("legacy test routes are removed", async () => {
  const res1 = await request("GET", "/api/test/student");
  const res2 = await request("GET", "/api/test/admin");
  assert.equal(res1.status, 404);
  assert.equal(res2.status, 404);
});

test("SUPER_ADMIN with universityId null can access platform endpoints but is blocked from university-scoped sport writes", async () => {
  mockAuthUser(USER_SUPER_ADMIN, null, ["SUPER_ADMIN"]);
  const superToken = makeToken(USER_SUPER_ADMIN, null);

  const meRes = await request("GET", "/api/auth/me", { token: superToken });
  assert.equal(meRes.status, 200);

  stubMethod(prisma.university, "create", (async () => ({
    id: UNIV_A,
    name: "MBM University",
    status: "ACTIVE",
  })) as unknown as typeof prisma.university.create);

  const createUnivRes = await request("POST", "/api/universities", {
    token: superToken,
    body: { name: "MBM University" },
  });
  assert.equal(createUnivRes.status, 201);

  const tournamentRes = await request("POST", "/api/tournaments", {
    token: superToken,
    body: { name: "Cup", sportId: SPORT_A },
  });
  assert.equal(tournamentRes.status, 403);
});

test("public GET endpoints require a valid universityId query parameter", async () => {
  const endpoints = [
    "/api/sports",
    `/api/sports/${SPORT_A}`,
    "/api/tournaments",
    `/api/tournaments/${SPORT_A}`,
    "/api/teams",
    `/api/teams/${SPORT_A}`,
    "/api/team-memberships",
    `/api/team-memberships/${SPORT_A}`,
    "/api/matches",
    `/api/matches/${SPORT_A}`,
    "/api/innings",
    `/api/innings/${SPORT_A}`,
  ];

  for (const endpoint of endpoints) {
    const missing = await request("GET", endpoint);
    assert.equal(missing.status, 400, `Expected 400 for missing universityId on ${endpoint}`);

    const invalid = await request("GET", `${endpoint}?universityId=not-a-uuid`);
    assert.equal(invalid.status, 400, `Expected 400 for invalid universityId on ${endpoint}`);
  }
});

test("write endpoints reject malformed UUIDs with HTTP 400 before hitting Prisma", async () => {
  mockAuthUser(USER_SUPER_ADMIN, null, ["SUPER_ADMIN"]);
  const superToken = makeToken(USER_SUPER_ADMIN, null);

  assert.equal(
    (
      await request("PATCH", "/api/universities/not-a-uuid", {
        token: superToken,
        body: { name: "Test" },
      })
    ).status,
    400,
  );
  assert.equal(
    (
      await request("DELETE", "/api/universities/not-a-uuid", {
        token: superToken,
      })
    ).status,
    400,
  );
  assert.equal(
    (
      await request("POST", `/api/universities/${UNIV_A}/admins`, {
        token: superToken,
        body: { userId: "not-a-uuid" },
      })
    ).status,
    400,
  );

  mockAuthUser(USER_ADMIN_A, UNIV_A, ["ADMIN"]);
  const adminToken = makeToken(USER_ADMIN_A, UNIV_A);

  assert.equal(
    (
      await request("POST", "/api/tournaments", {
        token: adminToken,
        body: { name: "Cup", sportId: "not-a-uuid" },
      })
    ).status,
    400,
  );
  assert.equal(
    (
      await request("POST", "/api/teams", {
        token: adminToken,
        body: { tournamentId: "not-a-uuid", name: "Team X" },
      })
    ).status,
    400,
  );
  assert.equal(
    (
      await request("PATCH", "/api/teams/not-a-uuid", {
        token: adminToken,
        body: { name: "Team Y" },
      })
    ).status,
    400,
  );
  assert.equal(
    (
      await request("DELETE", "/api/matches/not-a-uuid", {
        token: adminToken,
      })
    ).status,
    400,
  );
  assert.equal(
    (
      await request("POST", "/api/coordinator-assignments", {
        token: adminToken,
        body: { userId: "not-a-uuid", sportId: SPORT_A },
      })
    ).status,
    400,
  );
  assert.equal(
    (
      await request("PATCH", "/api/innings/not-a-uuid", {
        token: adminToken,
        body: { status: "IN_PROGRESS" },
      })
    ).status,
    400,
  );
  assert.equal(
    (
      await request("PATCH", "/api/score-events/not-a-uuid/correct", {
        token: adminToken,
        body: { runsOffBat: 1, reason: "Fix" },
      })
    ).status,
    400,
  );
});

test("public visibility defaults hide INACTIVE universities and REMOVED memberships from guests", async () => {
  stubMethod(
    prisma.university,
    "findMany",
    (async (args?: { where?: { status?: string } }) => {
      assert.equal(args?.where?.status, "ACTIVE");
      return [{ id: UNIV_A, name: "Active Univ", status: "ACTIVE" }];
    }) as unknown as typeof prisma.university.findMany,
  );

  const publicUnivList = await request("GET", "/api/universities");
  assert.equal(publicUnivList.status, 200);

  const guestInactiveUnivList = await request(
    "GET",
    "/api/universities?status=INACTIVE",
  );
  assert.equal(guestInactiveUnivList.status, 401);

  stubMethod(
    prisma.teamMembership,
    "findMany",
    (async (args?: { where?: { status?: string } }) => {
      assert.equal(args?.where?.status, "ACTIVE");
      return [];
    }) as unknown as typeof prisma.teamMembership.findMany,
  );

  const publicMemList = await request(
    "GET",
    `/api/team-memberships?universityId=${UNIV_A}`,
  );
  assert.equal(publicMemList.status, 200);

  const guestRemovedMem = await request(
    "GET",
    `/api/team-memberships?universityId=${UNIV_A}&status=REMOVED`,
  );
  assert.equal(guestRemovedMem.status, 401);
});
