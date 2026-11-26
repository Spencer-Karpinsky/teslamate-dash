# teslamate-dash

A lightweight, phone-friendly dashboard for an existing [TeslaMate](https://github.com/teslamate-org/teslamate) install. Open it on your phone and see your car at a glance: how it is right now, where it has been, what charging has cost, and how the battery is ageing.

- **Read-only.** It only runs `SELECT`s, through a login that can't write and can't reach your Tesla tokens.
- **Never talks to Tesla.** TeslaMate owns that connection; this app reads what TeslaMate stored.
- **Small.** One container, about 155 MB, about 35 MB of RAM idle. Runs on a Raspberry Pi.
- **Follows TeslaMate's settings.** Miles or km, °F or °C, and rated or ideal range.

Screens: **Now** (battery, range, state, location, live charging, today), **Drives** (by day, with route map and speed, power and elevation charts), **Charging** (sessions, charge curve, monthly totals for Home, Supercharger and other), **Recap** (month and year totals, highlights, compared with the last period), **Battery health** and **Status**.

## Install next to TeslaMate

These steps assume TeslaMate's standard `docker-compose.yml`, with Postgres running as the `database` service.

### 1. Get the code

In the folder that holds TeslaMate's `docker-compose.yml`:

```bash
git clone https://github.com/spencer-karpinsky/teslamate-dash.git
```

### 2. Create the read-only login

Pick a password and put it in `teslamate-dash/scripts/readonly-role.sql` in place of `change-me`. Then run:

```bash
docker compose exec -T database psql -U teslamate teslamate < teslamate-dash/scripts/readonly-role.sql
```

That creates a `teslamate_dash` login that can read only the tables this app needs. TeslaMate keeps your Tesla tokens in a separate `private` schema, which this login can't reach. The Status page confirms it.

### 3. Add the service

Add this under `services:` in TeslaMate's `docker-compose.yml`, beside `teslamate`, `database` and `grafana`:

```yaml
  teslamate-dash:
    build: ./teslamate-dash
    restart: unless-stopped
    depends_on:
      - database
    environment:
      - DATABASE_HOST=database
      - DATABASE_USER=teslamate_dash
      - DATABASE_PASS=the-password-you-picked
      - TZ=America/New_York
    ports:
      - 4100:3000
```

Once a release image is published, you can use `image: ghcr.io/spencer-karpinsky/teslamate-dash:0.1` in place of `build: ./teslamate-dash`.

### 4. Start it

```bash
docker compose up -d --build teslamate-dash
```

Open `http://<server>:4100`. The **Status** page says whether the database connected, which units it detected, and how fresh the data is. `docker compose logs teslamate-dash` prints the same check at startup.

To update later:

```bash
git -C teslamate-dash pull && docker compose up -d --build teslamate-dash
```

### 5. Keep it private

The app has no user accounts, and it shows where your car has been. Put it behind your reverse proxy's login, such as Nginx Proxy Manager with Tinyauth or Authelia, or behind a VPN. Don't expose it to the internet as is.

- **Behind a proxy:** point the proxy host at `http://<server>:4100`. If the proxy runs in Docker on the same machine, you can drop the `ports:` lines, join the proxy to TeslaMate's network, and point it at `http://teslamate-dash:3000`. Then nothing is published on your LAN.
- **No proxy login:** set `AUTH_PASSWORD` for a single shared password. It works over plain http on a LAN and over https behind a proxy.

## Settings

| Variable | Default | What it does |
| --- | --- | --- |
| `DATABASE_HOST` | `database` | Postgres host (TeslaMate's service name) |
| `DATABASE_PORT` | `5432` | Postgres port |
| `DATABASE_NAME` | `teslamate` | Database name |
| `DATABASE_USER` | required | The read-only role's name |
| `DATABASE_PASS` | required | The read-only role's password |
| `TZ` | `UTC` | Time zone for days, months and times, such as `America/New_York` |
| `UNITS` | `auto` | `auto` follows TeslaMate; `imperial` or `metric` overrides |
| `CURRENCY` | `USD` | Currency code for costs |
| `LOCALE` | `en-US` | Number and date formatting, such as `en-GB` or `de-DE` |
| `MAP_TILE_URL` | OpenStreetMap | Tile server URL template |
| `MAP_ATTRIBUTION` | OpenStreetMap credit | Attribution shown on maps |
| `AUTH_PASSWORD` | empty | Optional single password; empty means off |
| `BASE_PATH` | empty | Serve under a sub-path such as `/tesla`. It's a **build argument**: `build: { context: ./teslamate-dash, args: { BASE_PATH: /tesla } }` |
| `PORT` | `3000` | Port inside the container |

`GET /healthz` answers 200 when the database is reachable and the schema fits, otherwise 503 with the reason. The image's Docker health check uses it.

## How the numbers are worked out

- **Drive energy** is range lost × the car's efficiency, the same estimate TeslaMate's Grafana dashboards use, so the numbers match.
- **Drive cost** is that energy × your average price per kWh over the last 12 months of charging sessions that have a cost.
- **Charging cost** is the `cost` TeslaMate stores on each session. A session with no cost shows a dash.
- **Home** is any geofence with "home" in its name. **Supercharger** is Tesla DC charging. Everything else is **Other**.
- **Battery health**: after each charge that ends at 40% or more, range at 100% = end range ÷ end %, and capacity = that × efficiency. Health compares the median of the latest 10 sessions with the best of the first 10.
- Times are stored in UTC and grouped by day and month in `TZ`.
- **Maps** load tiles from `MAP_TILE_URL` (OpenStreetMap by default). Tile requests send your site's origin, such as `https://tesla.example.com`, because OpenStreetMap's tile policy requires a Referer. They never send the page path. Nothing else leaves your server.

## Development

Everything runs against a fake TeslaMate database: a year of made-up drives and charges around public places in Denver. There's no real data anywhere.

With Docker:

```bash
docker compose -f docker-compose.dev.yml up --build   # http://localhost:4100
```

Without Docker (needs Postgres 16+ binaries, for example `brew install postgresql@18`):

```bash
npm install
cp .env.example .env
npm run db:start     # local cluster in .devdb: schema, demo data, read-only role
npm run dev          # http://localhost:5173
npm test             # unit, time-zone and query tests against the demo database
npm run check        # types
```

`npm run db:reseed` regenerates the data, and `npm run db:stop` stops the cluster.

- `scripts/demo/schema.sql` is TeslaMate's schema (Postgres 18 era), with no data.
- `src/lib/server/queries/` holds every query, each with a comment naming the indexes it relies on.
- `src/lib/server/queries/schema.ts` lists every column the app reads. The startup check uses it.
- `src/lib/units.ts` is the one place units, time zones and money are converted.

CI runs the tests against the demo database on every push. A `v*` tag publishes `linux/amd64` and `linux/arm64` images to GitHub Container Registry.

## Licence

MIT
