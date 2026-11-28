# Tenant Management System

A Node.js reference application for comparing shared tables, schema per tenant, and database per tenant in PostgreSQL. The foundation runs the API, PostgreSQL, and Redis locally. Tenant provisioning and project endpoints are planned for the next milestones.

## Run locally

### With Docker

With Docker and Docker Compose installed, run this from the repository root.

```sh
docker compose up --build --wait
```

Compose uses local development credentials and publishes the API on loopback. Set `APP_PORT` to choose a different host port. Run `docker compose down` to stop the services and keep the PostgreSQL volume.

### Without Docker

Use Node.js 24 and npm. Start PostgreSQL and Redis locally, or reuse instances your machine can reach. PostgreSQL 18 and Redis 8 match the Compose setup. On Windows, you can run the same setup in WSL. [Install PostgreSQL](https://www.postgresql.org/download/) · [Install Redis](https://redis.io/docs/latest/operate/oss_and_stack/install/install-stack/#install-on-your-platform) · [Redis on WSL](https://redis.io/docs/latest/operate/oss_and_stack/install/install-redis/install-redis-on-windows/)

Use an existing PostgreSQL development database, or run `createdb tenant_management` if your local PostgreSQL login is already configured. Create a `.env` file in the repository root with your connection details.

```dotenv
DATABASE_URL=postgresql://your_user:your_password@127.0.0.1:5432/tenant_management
REDIS_URL=redis://127.0.0.1:6379
```

Replace the PostgreSQL credentials and database name as needed. Omit `:your_password` if your local PostgreSQL instance allows passwordless connections. If Redis requires authentication, use its full connection URL.

```sh
npm ci
npm run dev
```

The dev command loads `.env`. `HOST`, `PORT`, and `LOG_LEVEL` default to `127.0.0.1`, `3000`, and `info`.

### Check the API

From another terminal, run these checks against either setup. If you changed the port, use that port in the URLs.

```sh
curl --fail --silent --show-error http://127.0.0.1:3000/health/live
curl --fail --silent --show-error http://127.0.0.1:3000/health/ready
```

Both endpoints return `{"status":"ok"}` when healthy. Liveness checks that the API can serve requests. Readiness checks that the API can query PostgreSQL and ping Redis, and returns HTTP 503 when a dependency is unavailable.

## Run checks

Use Node.js 24 and npm.

```sh
npm ci
npm run lint
npm run typecheck
npm test
npm run build
```

The [CI workflow](.github/workflows/ci.yml) runs these checks and starts the packaged app against real PostgreSQL and Redis. It runs for pull requests targeting `main` and for pushes to `main`.

## License

[MIT](LICENSE).
