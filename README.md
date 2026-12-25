# Wicklow Climbing

A small, read-only climbing guide for County Wicklow. Browse crags and sectors on an interactive map, search by name or grade, filter by discipline, and open a climb to see its defined start and line. Each crag, sector and climb has a shareable URL.

The catalogue covers Luggala and Lough Dan. Guide pins are approximate unless a source pin is provided.

## Run locally

Requires JDK 17+, Node.js 22+ with npm, and curl. The start script builds the React frontend and compiles the Java editor. The first run installs npm packages and downloads and verifies Gson from Maven Central.

```sh
./scripts/start
```

Open <http://localhost:8080>. The Java server serves both the compiled React app and its API. Stop it with Ctrl+C. Use `PORT=8081 ./scripts/start` to run on another port.

For frontend development, run `./scripts/start` in one terminal and `npm --prefix frontend run dev` in another. Open the URL printed by Vite. Vite proxies API calls to port 8080 by default. Set `WICKLOW_API_URL` on the Vite process if you change the backend address.

## Edit the guide

Entries are nested as **region → crag → sector**, with boulders, cliffs and individual climbs within a sector. A crag represents a broad climbing area, a sector groups nearby climbs, and each climb describes a distinct path up a boulder or cliff face. IDs form shareable links such as `/#lough-dan/main-buttress-west/hat-trick`.

Crag and sector coordinates place pins. A sector without confirmed coordinates can omit them and remain browsable in the list. Each climb records its grade system, difficulty, discipline, rock feature, start and line. The current guide uses French sport grades at Luggala and UK trad grades at Lough Dan. Climbs can also have coordinates. The regional map fits the crags in the catalogue.

Open an entry in the local guide and select **Edit crag details**, **Edit sector details**, **Edit boulder details**, or **Edit climb details**. Boulders and cliffs are listed on sector pages and have their own map labels. The editor supports names, descriptions, labelled information such as access or approach links, photo references and captions, and route fields such as grade, start, line, length and topo number.

**Save changes** writes directly to [backend/data/wicklow.json](backend/data/wicklow.json) or the file selected by `GUIDE_FILE`. Use the map tools below for pins and outlines. Editing is enabled by `./scripts/start` on localhost and disabled by `TOPO_EDIT=false ./scripts/start`. Cloudflare Pages serves a read-only copy of the guide.

### Photos and topos

Put web-ready JPEG, PNG, WebP or AVIF images in `frontend/public/photos/`. Rebuild the frontend to serve the new files, then use **Add photo** with a path such as `/photos/st-kevins-slab.jpeg` or an HTTP(S) image URL. Add alt text and an optional caption. Select **Photo has printed topo markings** for an annotated image to give it a full-size topo link. Saved drawn lines follow the photo’s path or URL.

For a gallery photo, select **Edit topos** first. Use **Draw topo** to place points from the start to the finish. **Save topo** writes the line as a draft to that photo's `topo` field in `backend/data/wicklow.json` (or the file selected by `GUIDE_FILE`).

The editor also shows the generated JSON for manual copying. Each point is `[x, y]` measured from the top left as a fraction of the image size. Saved lines appear automatically. Select a route line, start number or finish marker on a shared topo to open that climb. Tap the current route or empty rock to enlarge the photo.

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
Use the left and right arrow keys or swipe across a sector topo to switch photos. Swipe left for the next photo and right for the previous one.
Swipe left on a climb for the next climb and right for the previous one.
Swiping right from a sector’s first climb returns to that sector.

## Map

The map uses [MapLibre GL JS](https://maplibre.org/maplibre-gl-js/docs/) with [OpenFreeMap](https://openfreemap.org/quick_start/) for the vector basemap and [OpenTopoMap](https://opentopomap.org/about) for the contour layer. Pan and zoom to explore, use **Fit Wicklow**, **Fit crag** or **Fit sector** to return to the guide area, and use the location control to show your position where supported. The guide list remains available when the map or its tiles cannot load.

The basemaps require internet access. Set `VITE_MAP_STYLE_URL` before building to use a different MapLibre style. The contour tile URL and attribution are defined in `frontend/src/Terrain.jsx`.

Map detail changes as you zoom anywhere in Wicklow. Crag pins appear below zoom 13, sector pins from zoom 13 to below 17, and mapped boulder outlines and numbered climb pins from zoom 17. Select a pin to open its entry in the guide.

### Add or move a map pin

Open the climb, sector or crag you want to place. On a phone, select **Show map**. Select **Add location** or **Edit location** for that entry in the map toolbar.

Click or tap the map to place the pin, or enter latitude and longitude in decimal degrees. Select **Save location** to write the coordinates to `backend/data/wicklow.json` or your configured `GUIDE_FILE`. The editor uses the local `TOPO_EDIT` setting.

Climb pins are clickable and use `topoNumber` when available, or the climb’s position in its sector. An individual pin inside or within 12 m of a mapped rock in the sector snaps to the nearest outline edge on the map. The saved coordinates keep the position you entered. Clicking the pin opens the climb and lists other climbs matched to that rock. When no climbs have individual coordinates, the sector pin stays visible at high zoom. Use the numbered topo to locate each start.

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
The local editor uses a separate build in `frontend/dist`.

### Deployment settings

The workflow deploys directly to the Cloudflare Pages project `wicklow-climbing`.
Keep `CLOUDFLARE_ACCOUNT_ID` and `CLOUDFLARE_API_TOKEN` in GitHub Actions repository
secrets. The token needs Cloudflare Pages Edit access for the target account.
Use **Actions → Deploy Wicklow Climbing → Run workflow** to redeploy manually.

For subsequent edits, commit the catalogue and any new files under
`frontend/public/photos/` together, then push. Missing local photos fail the build.
Keep the token out of the repository, frontend environment and chat.

## Credits

The map was inspired by [Boolder](https://www.boolder.com/en/about). The [Wicklow Mountains National Park](https://www.nationalparks.ie/wicklow/things-to-do/) and [Mountaineering Ireland](https://www.mountaineering.ie/shop/product/?ProdCode=1006) provide background on climbing in the region.

## License

The [MIT License](LICENSE) covers the original Wicklow Climbing software, build scripts and software documentation.

The license excludes the climbing catalogue, route descriptions, coordinates, topo lines, photographs, artwork and guide PDFs. This includes the content in `backend/data/`, `frontend/public/photos/`, `images/` and `frontend/pwa/icon.png`, along with copies bundled into the web app. The project grants no permission to reuse these materials.

Third-party software, maps and tiles remain subject to their own licenses and attribution requirements.
