# Wicklow Climbing

A small, read-only climbing guide for County Wicklow. Browse crags and sectors on an illustrated map, filter by name, discipline or grade, and open a climb to see its defined start and line. Each crag, sector and climb has a shareable URL.

The demo uses real crag names with fictional sectors and climbs. The map is an illustration with approximate pins. Replace the demo catalogue and map with verified data before publishing it as a guide.

## Run locally

Requires JDK 17+ and Node.js 22+ with npm. The first frontend build downloads dependencies from the npm registry.

```sh
./scripts/build
./scripts/start
```

Open <http://localhost:8080>. The Java server serves both the compiled React app and its API. Stop it with Ctrl+C. Use `PORT=8081 ./scripts/start` to run on another port.

For frontend development, run `./scripts/start` in one terminal and `npm --prefix frontend run dev` in another after building once. Open the URL printed by Vite. Vite proxies API calls to port 8080 by default. Set `WICKLOW_API_URL` on the Vite process if you change the backend address.

## Edit the guide

Edit [backend/data/wicklow.json](backend/data/wicklow.json) and restart Java. Entries are nested as **region → crag → sector → climb**. A crag represents a broad climbing area, a sector groups nearby climbs, and each climb describes a distinct path up a boulder or cliff face. Keep IDs stable and unique within each parent, using lowercase letters, digits and hyphens. The IDs form shareable links such as `/#glendalough/miners-boulders/quartz-step`.

Crag and sector coordinates place pins. Each climb records its grade system, difficulty, discipline, rock feature, start and line. The supplied grades use Fontainebleau for boulders and UK trad for cliff routes. The illustrated map covers central Wicklow. If you expand the guide outside that area, update the map bounds in `frontend/src/Terrain.jsx`.

- `GET /api/guide` returns the catalogue as JSON.
- `GET /api/health` checks that the Java process is responding.

## Host later

The Docker build packages the frontend, Java backend and catalogue into one image. The running app needs one process and no database, map service or API keys.

```sh
docker build -t wicklow-climbing .
docker run --rm -p 127.0.0.1:8080:8080 wicklow-climbing
```

For a public deployment, run the same container on a small Linux VPS such as [AWS Lightsail](https://aws.amazon.com/lightsail/pricing/). Put an HTTPS reverse proxy in front of it and use `/api/health` for health checks. The server listens on loopback locally by default and on all interfaces inside the container. Set `HOST` and `PORT` to match your host. Guide updates can ship in a new image, or mount a read-only JSON file into the container and set `GUIDE_FILE` to its path.

The map and grade-filter workflow was inspired by [Boolder](https://www.boolder.com/en/about). The [Wicklow Mountains National Park](https://www.nationalparks.ie/wicklow/things-to-do/) and [Mountaineering Ireland](https://www.mountaineering.ie/shop/product/?ProdCode=1006) provide background on climbing in the region.
