import { buildApp } from "./app.js";
import { ConfigurationError, loadConfig } from "./config.js";

async function start(): Promise<void> {
  const config = loadConfig();
  const app = buildApp(config);

  try {
    await app.listen({ host: config.host, port: config.port });
  } catch (error) {
    await app.close().catch(() => app.log.error("Resources could not be closed after startup failed"));
    throw error;
  }

  let shuttingDown = false;

  function shutdown(signal: NodeJS.Signals): void {
    if (shuttingDown) {
      return;
    }
    shuttingDown = true;

    app.log.info({ signal }, "Shutting down");
    void app.close().catch(() => {
      app.log.error("Shutdown failed");
      process.exitCode = 1;
    });
  }

  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);
}

try {
  await start();
} catch (error) {
  const message = error instanceof ConfigurationError ? error.message : "The API could not start.";
  const errorCode = error instanceof Error && "code" in error ? error.code : undefined;
  console.error(JSON.stringify({ level: "error", message, errorCode }));
  process.exitCode = 1;
}
