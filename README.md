# Wicklow Climbing

A small, read-only climbing guide for County Wicklow. Browse crags and sectors on an interactive map, filter by name, discipline or grade, and open a climb to see its defined start and line. Each crag, sector and climb has a shareable URL.

The catalogue covers Luggala and Lough Dan. Guide pins are approximate unless a source pin is provided.

## Run locally

Requires JDK 17+, Node.js 22+ with npm, and curl. The first frontend build downloads npm dependencies. The first backend start downloads and verifies Gson from Maven Central.

```sh
./scripts/build
./scripts/start
```

Open <http://localhost:8080>. The Java server serves both the compiled React app and its API. Stop it with Ctrl+C. Use `PORT=8081 ./scripts/start` to run on another port.

For frontend development, run `./scripts/start` in one terminal and `npm --prefix frontend run dev` in another after building once. Open the URL printed by Vite. Vite proxies API calls to port 8080 by default. Set `WICKLOW_API_URL` on the Vite process if you change the backend address.

## Edit the guide

Entries are nested as **region → crag → sector**, with boulders, cliffs and individual climbs within a sector. A crag represents a broad climbing area, a sector groups nearby climbs, and each climb describes a distinct path up a boulder or cliff face. IDs form shareable links such as `/#glendalough/miners-boulders/quartz-step`.

Crag and sector coordinates place pins. A sector without confirmed coordinates can omit them and remain browsable in the list. Each climb records its grade system, difficulty, discipline, rock feature, start and line. The supplied grades use Fontainebleau for boulders and UK trad for cliff routes. Climbs can also have coordinates. The regional map fits the crags in the catalogue.

Open an entry in the local guide and select **Edit crag details**, **Edit sector details**, **Edit boulder details**, or **Edit climb details**. Boulders and cliffs are listed on sector pages and have their own map labels. The editor supports names, descriptions, labelled information such as access or approach links, photo references and captions, and route fields such as grade, start, line, length and topo number.

**Save changes** writes directly to [backend/data/wicklow.json](backend/data/wicklow.json) or the file selected by `GUIDE_FILE`. Use the map tools below for pins and outlines. Editing is enabled by `./scripts/start` on localhost and disabled by `TOPO_EDIT=false ./scripts/start`. The hosted container serves the guide in read-only mode.

### Photos and topos

Put web-ready JPEG, PNG, WebP or AVIF images in `frontend/public/photos/`. Rebuild the frontend to serve the new files, then use **Add photo** with a path such as `/photos/st-kevins-slab.jpeg` or an HTTP(S) image URL. Add alt text and an optional caption. Select **Photo has printed topo markings** for an annotated image to give it a full-size topo link. Saved drawn lines follow the photo’s path or URL.

Use **Draw topo** on a photo to place points from the start to the finish. **Save topo** writes the line as a draft to that photo's `topo` field in `backend/data/wicklow.json` (or the file selected by `GUIDE_FILE`). Local saving is enabled by `./scripts/start` on localhost. Use `TOPO_EDIT=false ./scripts/start` for a read-only local guide. The hosted container starts in read-only mode.

The editor also shows the generated JSON for manual copying. Each point is `[x, y]` measured from the top left as a fraction of the image size. Saved lines are visible when you reopen the climb and drafts are dashed. Set `draft` to `false` after verifying a line. Use `hiddenByDefault: true` to require readers to select **Show topo**, and `note` to explain an overlay.

- `GET /api/guide` returns the catalogue as JSON.
- `GET /api/health` checks that the Java process is responding.

## Install the web app

Open [Wicklow Climbing](https://wicklow-climbing.pages.dev/) in Safari on iPhone
and choose **Share → Add to Home Screen**. Leave **Open as Web App** enabled if shown.
On Android, use **Install app** in Chrome. Launch the new icon while connected,
open **Downloads**, and download the crags you need. Wait for **Saved offline**
before closing. Home Screen apps can have separate storage from browser tabs.

The public site saves the guide text, coordinates and app files automatically.
Downloads add local photos and topos by crag. Updates refresh saved crags when
their photos change. External links and the basemap need a connection. Device
storage can be cleared, so check the downloads before travelling.
Swipe left on a climb for the next climb and right for the previous one.
Swiping right from a sector’s first climb returns to that sector.

## iOS and Android app

The read-only Expo React Native app lives in [mobile](mobile/). It includes searchable crags, sectors, boulders and climbs, photos with route overlays, and a map that shows more detail as you zoom. The catalogue, local photos, map pins and outlines are bundled for offline use. The OpenStreetMap basemap requires an internet connection.

```sh
cd mobile
npm ci
npm start
```

Scan the Metro QR code with an Expo Go build that supports SDK 58 on a phone on the same network. The mobile app uses Node.js 22.13+ or 24.3+. With the native tools installed, use `npm run ios` or `npm run android` to open a simulator or emulator. `npm run export -- --platform ios --platform android` checks the production JavaScript bundles for both platforms.

The app bundles the current `backend/data/wicklow.json` and its local photo files each time it starts or exports. Set `EXPO_PUBLIC_GUIDE_URL=https://your-guide.example` in `mobile/.env.local` before starting or building to let the app refresh from the hosted guide. It reads `/api/guide` and falls back to the bundled guide when offline. There are no editing controls or write requests in the app.

The `preview` EAS build profile is for internal distribution and `production` builds for the stores. Signed builds require your Expo account and platform signing credentials.

## Map

The map uses [MapLibre GL JS](https://maplibre.org/maplibre-gl-js/docs/) with [OpenFreeMap](https://openfreemap.org/quick_start/) for the vector basemap and [OpenTopoMap](https://opentopomap.org/about) for the contour layer. Pan and zoom to explore, use **Fit Wicklow**, **Fit crag** or **Fit sector** to return to the guide area, and use the location control to show your position where supported. The guide list remains available when the map or its tiles cannot load.

The basemaps require internet access. Set `VITE_MAP_STYLE_URL` before building to use a different MapLibre style. The contour tile URL and attribution are defined in `frontend/src/Terrain.jsx`.

Map detail changes as you zoom anywhere in Wicklow. Crag pins appear below zoom 13, sector pins from zoom 13 to below 17, and mapped boulder outlines and numbered climb pins from zoom 17. Select a pin to open its entry in the guide.

### Add or move a map pin

Open the climb, sector or crag you want to place. On a phone, select **Show map**. Select **Add location** or **Edit location** for that entry in the map toolbar.

Click or tap the map to place the pin, or enter latitude and longitude in decimal degrees. Select **Save location** to write the coordinates to `backend/data/wicklow.json` or your configured `GUIDE_FILE`. The editor uses the local `TOPO_EDIT` setting.

Climb pins are clickable and use `topoNumber` when available, or the climb’s position in its sector. An individual pin inside or within 12 m of a mapped rock in the sector snaps to the nearest outline edge on the map. The saved coordinates keep the position you entered. Clicking the pin opens the climb and lists other climbs matched to that rock. Routes with only a shared sector position, such as the Luggala North Gully routes, show the location’s precision in the climb details. Saving a new pin replaces the shared position for that climb.

### Draw map outlines

Open a crag or sector in the local guide. On a phone, select **Show map**. Then select **Edit map outlines**.

1. Under **Shape**, choose the crag or sector boundary. On a sector page you can also choose **Add a boulder or cliff** and name the rock.
2. Select **Draw outline** and tap around the outside of the area or rock in order. You can pan and zoom between corners. Use **Undo** to remove the last corner.
3. Select **Save outline**. The editor closes the polygon and saves it directly to the catalogue. To change a saved shape, select it, choose **Edit outline**, then adjust by undoing corners or choosing **Redraw**.

Crag boundaries appear from zoom 11 to below 13, and sector boundaries appear from zoom 13 to below 17. The selected boundary stays visible while the outline editor is open. The editor stores GeoJSON polygons in longitude/latitude order. Local editing uses the same `TOPO_EDIT` setting as topo saving.

## Publish to Cloudflare Pages

The local Java editor remains the source of changes. Each branch push triggers
[GitHub Actions](.github/workflows/pages.yml). Push `main` to update the public site.
Other branches receive public preview URLs. Only push material suitable for publication.
A new push supersedes an unfinished deployment on the same branch.

### Preview locally

Use Node.js 24 and run these commands from the repository root.

```sh
npm --prefix frontend ci
npm --prefix frontend run build:pages
npm --prefix frontend run preview:pages
```

Open <http://localhost:8788>. Rebuild after changing the catalogue or a photo.
The deployable folder is `build/pages`. It includes the React app, referenced photos,
and static JSON responses for `/api/guide`, `/api/topos` and `/api/health`.
The mobile app can use the deployed origin as `EXPO_PUBLIC_GUIDE_URL`.
The local editor uses a separate build in `frontend/dist`.

### One-time setup

1. Sign in with `gh auth login`. For a new repository, run
   `gh repo create wicklow-climbing --private --source=. --remote=origin` without pushing yet.
2. Copy your account ID from the Cloudflare dashboard. Create a
   [Cloudflare API token](https://dash.cloudflare.com/profile/api-tokens)
   with **Account → Cloudflare Pages → Edit** limited to that account.
3. Run `./scripts/setup-pages` in a terminal. Enter the ID and token when prompted.
   It creates a new Direct Upload project and sets the GitHub Actions repository
   secrets `CLOUDFLARE_ACCOUNT_ID` and `CLOUDFLARE_API_TOKEN`.
   If you already own the intended project, verify that its production branch is
   `main` and set both secrets directly under GitHub Settings → Secrets and variables → Actions.
   Leave Cloudflare Git integration off to avoid duplicate builds.
4. Push with `git push -u origin main`. View **Actions → Deploy Wicklow Climbing**
   for the deployment URL. Use **Run workflow** to redeploy without changing the guide.

For subsequent edits, commit the catalogue and any new files under
`frontend/public/photos/` together, then push. Missing local photos fail the build.
Keep the token out of the repository, frontend environment and chat.

## Optional Docker hosting

The Docker build packages the frontend, Java backend and catalogue into one image.

```sh
docker build -t wicklow-climbing .
docker run --rm -p 127.0.0.1:8080:8080 wicklow-climbing
```

The map and grade-filter workflow was inspired by [Boolder](https://www.boolder.com/en/about). The [Wicklow Mountains National Park](https://www.nationalparks.ie/wicklow/things-to-do/) and [Mountaineering Ireland](https://www.mountaineering.ie/shop/product/?ProdCode=1006) provide background on climbing in the region.
