const TEST_DB_NAME_REGEX = /^[a-zA-Z0-9_]+_test$/;

function normalizeHost(hostname: string): string {
  const lower = hostname.toLowerCase();
  if (
    lower === "localhost" ||
    lower === "127.0.0.1" ||
    lower === "::1" ||
    lower === "[::1]" ||
    lower === "0.0.0.0"
  ) {
    return "__local__";
  }
  return lower;
}

function parsePostgresUrl(rawUrl: string, label: string) {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new Error(`${label} is not a valid URL.`);
  }

  if (parsed.protocol !== "postgres:" && parsed.protocol !== "postgresql:") {
    throw new Error(
      `${label} must use postgres:// or postgresql:// protocol.`,
    );
  }

  const dbName = parsed.pathname.replace(/^\//, "");
  if (!dbName) {
    throw new Error(`${label} must include a database name.`);
  }

  return {
    url: parsed,
    host: normalizeHost(parsed.hostname),
    port: parsed.port || "5432",
    dbName,
  };
}

export function validateTestDatabaseIdentifier(dbName: string): string {
  if (!TEST_DB_NAME_REGEX.test(dbName)) {
    throw new Error(
      `Invalid test database identifier "${dbName}". Database name must match /^[a-zA-Z0-9_]+_test$/.`,
    );
  }
  return dbName;
}

export function resolveTestDatabaseUrl(env: {
  TEST_DATABASE_URL?: string | undefined;
  DATABASE_URL?: string | undefined;
}): string {
  const rawTestUrl = env.TEST_DATABASE_URL?.trim();
  if (!rawTestUrl) {
    throw new Error(
      "TEST_DATABASE_URL must be explicitly configured before running integration tests. Refusing to derive a test database from DATABASE_URL.",
    );
  }

  const testTarget = parsePostgresUrl(rawTestUrl, "TEST_DATABASE_URL");
  validateTestDatabaseIdentifier(testTarget.dbName);

  const rawDevUrl = env.DATABASE_URL?.trim();
  if (rawDevUrl) {
    const devTarget = parsePostgresUrl(rawDevUrl, "DATABASE_URL");
    if (
      testTarget.host === devTarget.host &&
      testTarget.port === devTarget.port &&
      testTarget.dbName === devTarget.dbName
    ) {
      throw new Error(
        `TEST_DATABASE_URL points to the same PostgreSQL database ("${testTarget.dbName}") as DATABASE_URL. Integration tests must target a separate test database.`,
      );
    }
  }

  return testTarget.url.toString();
}
