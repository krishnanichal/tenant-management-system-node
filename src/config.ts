const logLevels = ["fatal", "error", "warn", "info", "debug", "trace", "silent"] as const;

export interface Config {
  host: string;
  port: number;
  databaseUrl: string;
  redisUrl: string;
  logLevel: (typeof logLevels)[number];
}

export class ConfigurationError extends Error {
  override name = "ConfigurationError";
}

function connectionUrl(
  value: string | undefined,
  variable: string,
  protocols: string[],
): string {
  if (!value) {
    throw new ConfigurationError(`${variable} is required.`);
  }

  const url = URL.parse(value);
  if (!url?.hostname || !protocols.includes(url.protocol)) {
    throw new ConfigurationError(`${variable} must be a valid ${protocols.join(" or ")} URL.`);
  }

  return value;
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const host = (env.HOST ?? "127.0.0.1").trim();
  if (!host) {
    throw new ConfigurationError("HOST must be nonempty.");
  }

  const portValue = env.PORT ?? "3000";
  const port = Number(portValue);
  if (!/^\d+$/.test(portValue) || port < 1 || port > 65535) {
    throw new ConfigurationError("PORT must be an integer from 1 to 65535.");
  }

  const logLevel = logLevels.find((value) => value === (env.LOG_LEVEL ?? "info"));
  if (logLevel === undefined) {
    throw new ConfigurationError(`LOG_LEVEL must be one of ${logLevels.join(", ")}.`);
  }

  return {
    host,
    port,
    logLevel,
    databaseUrl: connectionUrl(env.DATABASE_URL, "DATABASE_URL", ["postgres:", "postgresql:"]),
    redisUrl: connectionUrl(env.REDIS_URL, "REDIS_URL", ["redis:", "rediss:"]),
  };
}
