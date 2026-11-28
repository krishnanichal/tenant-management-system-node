import { randomUUID } from "node:crypto";
import fastify, { type FastifyReply } from "fastify";
import type { Config } from "./config.js";
import { createDependencies, type HealthChecks } from "./dependencies.js";

function sendError(
  reply: FastifyReply,
  status: number,
  code: string,
  message: string,
): FastifyReply {
  return reply.code(status).send({ error: { code, message, requestId: reply.request.id } });
}

export function buildApp(config: Config, healthChecks?: HealthChecks) {
  const app = fastify({
    logger: {
      level: config.logLevel,
      redact: ["req.headers.authorization", "req.headers.cookie", "res.headers['set-cookie']"],
      serializers: {
        req(request) {
          return { method: request.method, path: request.url?.split("?", 1)[0] };
        },
      },
    },
    requestIdHeader: false,
    genReqId: () => randomUUID(),
  });

  if (healthChecks === undefined) {
    const dependencies = createDependencies(config, app.log);
    healthChecks = dependencies;
    app.addHook("onClose", () => dependencies.close());
  }
  const checks = healthChecks;

  app.addHook("onRequest", async (request, reply) => {
    reply.header("x-request-id", request.id);
  });

  app.setNotFoundHandler((_request, reply) => {
    return sendError(reply, 404, "NOT_FOUND", "The requested resource was not found.");
  });

  app.setErrorHandler((error, request, reply) => {
    const failure = error instanceof Error ? error : undefined;
    const status = failure && "statusCode" in failure ? failure.statusCode : undefined;
    if (typeof status === "number" && Number.isInteger(status) && status >= 400 && status < 500) {
      return sendError(reply, status, "INVALID_REQUEST", "The request could not be processed.");
    }

    const code = failure && "code" in failure ? failure.code : undefined;
    request.log.error({ errorType: failure?.name, errorCode: code }, "Request failed");
    return sendError(reply, 500, "INTERNAL_ERROR", "An unexpected error occurred.");
  });

  app.get("/health/live", async () => ({ status: "ok" }));

  app.get("/health/ready", async (request, reply) => {
    const [postgres, redis] = await Promise.allSettled([checks.postgres(), checks.redis()]);
    if (postgres.status === "rejected" || redis.status === "rejected") {
      request.log.warn({ postgres: postgres.status, redis: redis.status }, "Readiness check failed");
      return sendError(reply, 503, "DEPENDENCY_UNAVAILABLE", "A required service is unavailable.");
    }
    return { status: "ok" };
  });

  return app;
}
