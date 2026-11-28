import type { FastifyBaseLogger } from "fastify";
import { Pool } from "pg";
import { createClient } from "redis";
import type { Config } from "./config.js";

const probeTimeoutMs = 1000;

export interface HealthChecks {
  postgres(): Promise<void>;
  redis(): Promise<void>;
}

export function createDependencies(config: Config, log: FastifyBaseLogger) {
  const postgres = new Pool({
    connectionString: config.databaseUrl,
    connectionTimeoutMillis: probeTimeoutMs,
    query_timeout: probeTimeoutMs,
  });
  postgres.on("error", () => log.warn({ dependency: "postgres" }, "Database connection failed"));

  const redis = createClient({
    url: config.redisUrl,
    disableOfflineQueue: true,
    socket: { connectTimeout: probeTimeoutMs, reconnectStrategy: false },
  });
  redis.on("error", () => log.warn({ dependency: "redis" }, "Redis connection failed"));

  async function probeRedis(): Promise<void> {
    let deadline: NodeJS.Timeout | undefined;

    function startReplyTimeout(): void {
      // Queued command timeouts cannot abort a command already sent to Redis.
      deadline = setTimeout(() => {
        if (redis.isOpen) {
          redis.destroy();
        }
      }, probeTimeoutMs);
    }

    try {
      if (redis.isOpen) {
        startReplyTimeout();
      } else {
        // The driver owns the dial timeout. Start our deadline when there is a socket to close.
        redis.once("connect", startReplyTimeout);
        await redis.connect();
      }
      await redis.ping();
    } finally {
      redis.off("connect", startReplyTimeout);
      clearTimeout(deadline);
    }
  }

  let pendingRedisProbe: Promise<void> | undefined;

  return {
    async postgres(): Promise<void> {
      await postgres.query("SELECT 1");
    },
    redis(): Promise<void> {
      // Concurrent requests share one probe and one connection attempt.
      pendingRedisProbe ??= probeRedis().finally(() => {
        pendingRedisProbe = undefined;
      });
      return pendingRedisProbe;
    },
    async close(): Promise<void> {
      if (redis.isOpen) {
        redis.destroy();
      }
      await postgres.end();
    },
  };
}
