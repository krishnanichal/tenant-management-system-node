import assert from "node:assert/strict";
import { test } from "node:test";
import { ConfigurationError, loadConfig } from "../src/config.js";

const connections = {
  DATABASE_URL: "postgresql://localhost/tenants",
  REDIS_URL: "redis://localhost:6379",
};

test("applies local server defaults", () => {
  assert.deepEqual(loadConfig(connections), {
    host: "127.0.0.1",
    port: 3000,
    databaseUrl: connections.DATABASE_URL,
    redisUrl: connections.REDIS_URL,
    logLevel: "info",
  });
});

test("uses explicit server settings and accepts a TLS Redis URL", () => {
  const config = loadConfig({
    ...connections,
    HOST: "0.0.0.0",
    PORT: "4100",
    LOG_LEVEL: "debug",
    REDIS_URL: "rediss://localhost:6379",
  });

  assert.equal(config.host, "0.0.0.0");
  assert.equal(config.port, 4100);
  assert.equal(config.logLevel, "debug");
  assert.equal(config.redisUrl, "rediss://localhost:6379");
});

test("rejects invalid listener settings", () => {
  for (const PORT of ["", "0", "65536", "3000.5", "0xBB8"]) {
    assert.throws(() => loadConfig({ ...connections, PORT }), /PORT must be an integer/);
  }
  assert.throws(() => loadConfig({ ...connections, HOST: " " }), /HOST must be nonempty/);
  assert.throws(() => loadConfig({ ...connections, LOG_LEVEL: "verbose" }), /LOG_LEVEL must be/);
});

test("requires both service URLs and hides invalid values in errors", () => {
  assert.throws(() => loadConfig({ REDIS_URL: connections.REDIS_URL }), /DATABASE_URL is required/);
  assert.throws(() => loadConfig({ DATABASE_URL: connections.DATABASE_URL }), /REDIS_URL is required/);

  assert.throws(
    () => loadConfig({ ...connections, DATABASE_URL: "https://user:secret@localhost" }),
    { name: ConfigurationError.name, message: "DATABASE_URL must be a valid postgres: or postgresql: URL." },
  );
  assert.throws(() => loadConfig({ ...connections, REDIS_URL: "redis:localhost" }), /REDIS_URL must be/);
});
