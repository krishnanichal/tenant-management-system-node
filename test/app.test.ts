import assert from "node:assert/strict";
import { test } from "node:test";
import { buildApp } from "../src/app.js";
import type { Config } from "../src/config.js";

const config: Config = {
  host: "127.0.0.1",
  port: 3000,
  logLevel: "silent",
  databaseUrl: "postgresql://localhost/tenants",
  redisUrl: "redis://localhost:6379",
};

async function healthy(): Promise<void> {}

async function unavailable(): Promise<void> {
  throw new Error("Private connection details");
}

test("liveness skips both dependency checks", async (context) => {
  let checks = 0;
  async function check() {
    checks += 1;
    await unavailable();
  }
  const app = buildApp(config, { postgres: check, redis: check });
  context.after(() => app.close());

  const response = await app.inject("/health/live");

  assert.equal(response.statusCode, 200);
  assert.deepEqual(response.json(), { status: "ok" });
  assert.equal(checks, 0);
});

test("readiness checks both PostgreSQL and Redis", async (context) => {
  const checked: string[] = [];
  const app = buildApp(config, {
    async postgres() {
      checked.push("postgres");
    },
    async redis() {
      checked.push("redis");
    },
  });
  context.after(() => app.close());

  const response = await app.inject("/health/ready");

  assert.equal(response.statusCode, 200);
  assert.deepEqual(response.json(), { status: "ok" });
  assert.deepEqual(checked.sort(), ["postgres", "redis"]);
});

for (const dependency of ["postgres", "redis"] as const) {
  test(`readiness returns a sanitized error when ${dependency} is unavailable`, async (context) => {
    const app = buildApp(config, { postgres: healthy, redis: healthy, [dependency]: unavailable });
    context.after(() => app.close());

    const response = await app.inject("/health/ready");

    assert.equal(response.statusCode, 503);
    assert.deepEqual(response.json(), {
      error: {
        code: "DEPENDENCY_UNAVAILABLE",
        message: "A required service is unavailable.",
        requestId: response.headers["x-request-id"],
      },
    });
  });
}

test("unknown routes return a generated request ID in the error", async (context) => {
  const app = buildApp(config, { postgres: healthy, redis: healthy });
  context.after(() => app.close());

  const response = await app.inject({
    url: "/unknown",
    headers: { "x-request-id": "client-supplied" },
  });
  const requestId = response.headers["x-request-id"];

  assert.equal(response.statusCode, 404);
  assert.ok(typeof requestId === "string");
  assert.match(requestId, /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  assert.deepEqual(response.json(), {
    error: { code: "NOT_FOUND", message: "The requested resource was not found.", requestId },
  });
});

test("unexpected errors return a consistent response without private details", async (context) => {
  const app = buildApp(config, { postgres: healthy, redis: healthy });
  app.get("/failure", unavailable);
  context.after(() => app.close());

  const response = await app.inject("/failure");

  assert.equal(response.statusCode, 500);
  assert.deepEqual(response.json(), {
    error: {
      code: "INTERNAL_ERROR",
      message: "An unexpected error occurred.",
      requestId: response.headers["x-request-id"],
    },
  });
});
