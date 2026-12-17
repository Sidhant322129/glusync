import { createApp } from './app.js';
import { closePool } from './config/db.js';
import { loadEnv } from './config/env.js';

const runtimeEnv = loadEnv({ requireDatabaseUrl: true, requireJwtSecret: true });
const app = createApp();

const server = app.listen(runtimeEnv.port, () => {
  console.log(`GluSync API listening on http://localhost:${runtimeEnv.port}`);
});

async function shutdown(signal) {
  console.log(`Received ${signal}. Shutting down GluSync API...`);
  server.close(async () => {
    await closePool();
    process.exit(0);
  });
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
