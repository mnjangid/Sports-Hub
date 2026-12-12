import test from "node:test";
import assert from "node:assert/strict";
import {
  resolveTestDatabaseUrl,
  validateTestDatabaseIdentifier,
} from "./helpers/testDbGuard.js";

test("resolveTestDatabaseUrl fails when TEST_DATABASE_URL is missing", () => {
  assert.throws(
    () =>
      resolveTestDatabaseUrl({
        DATABASE_URL: "postgresql://postgres:pass@localhost:5432/sports_hub",
      }),
    /TEST_DATABASE_URL must be explicitly configured/,
  );

  assert.throws(
    () =>
      resolveTestDatabaseUrl({
        TEST_DATABASE_URL: "   ",
        DATABASE_URL: "postgresql://postgres:pass@localhost:5432/sports_hub",
      }),
    /TEST_DATABASE_URL must be explicitly configured/,
  );
});

test("resolveTestDatabaseUrl rejects invalid test database names", () => {
  assert.throws(
    () =>
      resolveTestDatabaseUrl({
        TEST_DATABASE_URL: "postgresql://postgres:pass@localhost:5432/sports_hub",
      }),
    /Invalid test database identifier/,
  );

  assert.throws(
    () =>
      resolveTestDatabaseUrl({
        TEST_DATABASE_URL: "postgresql://postgres:pass@localhost:5432/sports-hub_test",
      }),
    /Invalid test database identifier/,
  );
});

test("resolveTestDatabaseUrl unconditionally rejects same database as DATABASE_URL", () => {
  assert.throws(
    () =>
      resolveTestDatabaseUrl({
        TEST_DATABASE_URL: "postgresql://postgres:pass@localhost:5432/sports_hub_test",
        DATABASE_URL: "postgresql://postgres:pass@localhost:5432/sports_hub_test",
      }),
    /same PostgreSQL database/,
  );
});

test("resolveTestDatabaseUrl rejects equivalent URLs with different query params, ports, or local host aliases", () => {
  assert.throws(
    () =>
      resolveTestDatabaseUrl({
        TEST_DATABASE_URL:
          "postgresql://postgres:pass@127.0.0.1/sports_hub_test?sslmode=disable",
        DATABASE_URL:
          "postgresql://postgres:pass@localhost:5432/sports_hub_test?schema=public",
      }),
    /same PostgreSQL database/,
  );
});

test("validateTestDatabaseIdentifier rejects unsafe SQL identifiers", () => {
  assert.throws(
    () => validateTestDatabaseIdentifier('bad"db_test'),
    /Invalid test database identifier/,
  );
  assert.throws(
    () => validateTestDatabaseIdentifier("bad;DROP_test"),
    /Invalid test database identifier/,
  );
  assert.equal(
    validateTestDatabaseIdentifier("sports_hub_test"),
    "sports_hub_test",
  );
});

test("resolveTestDatabaseUrl accepts a valid isolated test database", () => {
  const url = resolveTestDatabaseUrl({
    TEST_DATABASE_URL: "postgresql://postgres:pass@localhost:5432/sports_hub_test",
    DATABASE_URL: "postgresql://postgres:pass@localhost:5432/sports_hub",
  });
  assert.equal(
    url,
    "postgresql://postgres:pass@localhost:5432/sports_hub_test",
  );
});
