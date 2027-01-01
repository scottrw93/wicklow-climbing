# Wicklow Climbing

A static React climbing guide for County Wicklow. Browse crags and sectors on an interactive map, search by name or grade, filter by discipline, and open a climb to see its defined start and line. Each crag, sector and climb has a shareable URL.

The catalogue covers Luggala, Lough Dan and The Scalp. Guide pins are approximate unless a source pin is provided.

## Printed guide

The [Wicklow book generator](book/README.md) builds an A6 guide and double-sided A4 print sheets from the guide JSON, photos and OpenStreetMap extract.

## Run locally

Use Node.js 24 and npm. The start script installs dependencies as needed and runs Vite.

```sh
./scripts/start
```

Open <http://localhost:8080>. Stop with Ctrl+C or set `PORT=8081` to change the port.

## React code structure

Inside `frontend/src`, `main.tsx` mounts React and loads the global styles. `App.tsx` coordinates the current page and connects the following features.

| Folder | Responsibility |
| --- | --- |
| `guide/` | Shared types, guide loading, search, entry headings and lists |
| `navigation/` | URL selection, old links, page history, keyboard and swipe controls |
| `climbing/` | Climb details, boulder groups and moving climbs between them |
| `topos/` | Photo selection, drawing, line geometry and previews |
| `maps/` | MapLibre, markers, pins and outlines |
| `photos/` | Gallery, uploads and draft image previews |
| `editing/` | Forms, draft storage, undo, imports and submissions |

The TypeScript migration is incremental. New typed modules use strict checking and existing JavaScript modules can be imported directly. Keep guide types in `guide/types.ts` aligned with runtime checks in `frontend/server/validate.js`. For an edit, `editing/guideActions.ts` updates the relevant branch of the guide and `editing/useDraft.ts` saves one undo step.

## Check changes

Run from `frontend` with Node.js 24.

```sh
npm ci
npm run check
npm run build:pages
npx playwright install chromium webkit
npm run test:e2e
```

`npm run check` checks TypeScript, ESLint, Prettier and unit tests. Use `npm run format` to apply formatting. The guide JSON and photos are excluded. The browser suite starts a temporary preview of the Pages build on port 4178. Rebuild after changing source files.

GitHub Actions runs the checks and browser tests on pull requests and before deployments. Pull request runs skip production deployment. Eligible guide submissions get a separate read-only preview.

## Edit the guide

Entries are nested as **region → crag → sector → climb**. A crag represents a broad climbing area, a sector groups nearby climbs, and each climb describes a distinct path up a boulder or cliff face. IDs form shareable links such as `/#lough-dan/main-buttress-west/hat-trick`.

Crag and sector coordinates place pins. A sector without confirmed coordinates can omit them and remain browsable in the list. Each climb records its grade system, difficulty, discipline, start and line. The current guide uses French sport grades at Luggala and UK trad grades at Lough Dan. Climbs can also have coordinates. The regional map fits the crags in the catalogue.

Editing is available in desktop windows at least 721 pixels wide with a mouse or trackpad. Select **Edit → Start editing** on the website or locally. Click a name, grade or any field with a pencil to edit it in place. Select **Add detail** for extra notes and links. Photo captions and alt text are editable under **Photo details**. The editor supports names, descriptions, labelled information such as access or approach links, photo references and captions, and route fields such as grade, start, line, length and topo number.

Save with Ctrl+Enter or ⌘+Enter, or press Escape to cancel. Use the add button beside each section heading. The bin beside an entry or photo removes it from your draft after confirmation. Photos shared from a sector are managed on that sector’s page. **Save & add another** keeps the same parent for batch entry.

1. On the home page, choose **+ Add crag**. Inside a crag, choose **+ Add sector**. Inside a sector, choose **+ Add climb**.
2. After creation, click the map or paste a latitude and longitude pair into either coordinate field. Select **Save location**. Close the location editor to skip placement. Use **Add parking** on a crag map to place the parking pin.
3. Drag the six-dot handles to reorder crags, sectors, climbs, notes and photos. To use the keyboard, focus a handle and press ↑ or ↓. Clear search filters first. Each sector numbers climbs from 1 across all its views. Reordering preserves links and updates topo numbers. Editing a number moves the climb to that position. The list next to a climb’s topo also supports reordering.
4. **Organise** changes list order, moves entries to another parent or removes them. Moving to a different parent changes the share link. Renaming preserves it. **Review → Undo last save** can step back through up to ten saves in this tab before reload.

On a bouldering sector, select **Add boulder** to group existing climbs by name and optionally set a map pin. To set coordinates, use **Save & place on map** or click the pin beside a boulder name. Click the map, then select **Save location**. You can also choose a single-boulder sector under **Source** to move its climbs, photos and coordinates into this sector. Drag a climb’s six-dot handle onto a boulder to move it, or onto **+ Add boulder** to create a boulder with that climb selected. Moving a climb preserves its photo and line. Add climbs from the boulder heading to reuse its topo photo. Ungrouping keeps the climbs and their lines in the sector.

**Save changes** stores a draft in this browser’s local storage, including a copy of the original guide. Select **Review** to see edited fields or switch back to the published guide. After a reload, choose **Draft → Resume editing**. Download a backup before clearing site data or changing devices. Each origin has its own draft.

### Guide checks

On desktop select **Edit → Start editing → Guide checks**. Filter by crag, category or text. Selecting a finding opens its entry, pin picker or topo drawing tool. Reopen checks after a correction to review the current draft. These are suggestions and do not block submissions.

Checks cover missing crag, sector and boulder pins, missing climb lines, incomplete descriptions and starts, unassigned problems and empty boulders, duplicate image references within an entry, byte-identical local photo files and unexpected sector numbering. Multiple climbs can share a topo. The photo index is generated at build time.

### Propose changes

1. Select **Review → Submit changes** on the production website. Enter a public name or nickname and a short description. Leave the optional public email blank for privacy.
2. Complete the Turnstile check and select **Create pull request**. Follow the returned GitHub link to track review. No contributor account is required. The branch and all submitted information are public.
3. After merge and deployment, verify the published guide and discard your local draft. If another edit conflicts, reconcile it against the latest guide before submitting.

Select **Edit → Download JSON** to save a copy of the current guide or draft. **Load JSON** accepts a complete Wicklow guide. Review additions and removals, then choose **Load as draft**. Compatible edits from an existing draft are kept. Conflicts stop the import. The file contains photo paths, so the images must be available separately.

**Download or submit manually** offers a patch and a GitHub editor link. The editor option requires signing into GitHub and pasting the updated file into a branch. A patch contains edits, a digest identifying the base guide and any newly uploaded WebPs. The full JSON download only contains photo paths. The manual GitHub editor is available for drafts without new uploads. To preview a downloaded patch against a matching checkout, run `node frontend/scripts/preview-patch.mjs /path/to/patch.json /tmp/guide-files > /tmp/guide-preview.json`. Inspect the diff and any photos extracted to /tmp/guide-files/photos/uploads before copying them into frontend/public.

### Photos and topos

In desktop edit mode, open a crag, sector or climb and choose **Add photos**. Select files or drop them into the form. Enter alt text and choose **Save changes**. The browser resizes each JPEG, PNG or WebP (up to 30 MiB, 64 megapixels) to at most 2400 pixels on its longest edge, strips metadata and encodes a WebP up to 768 KiB. Compressed photos stay in IndexedDB while you edit and after submission. Discarding the draft clears them. Each draft can include four unique new files.

**Submit changes** includes the photos and guide in a single public GitHub PR. Only share photos you have permission to publish. The original filenames and source files stay on your device. Reusing the same photo across entries only uploads it once.

For files already in `frontend/public/photos/`, use **Add by URL or path** with a path such as `/photos/st-kevins-slab.jpeg` or an HTTPS image URL. Add alt text and an optional caption. Select **Photo has printed topo markings** for an annotated image to give it a full-size topo link. Saved drawn lines follow the photo’s path or URL.

When adding a climb, select a face or choose to upload a photo, then use **Create & draw topo**. This is the only time you can add a new line. The sector and climb share the image and the climb owns the line.

Place points from the start to the finish. **Save topo** writes the line as a draft to that photo's `topo` field in your browser draft.

Choose **Edit line** to drag saved points, double-click a point to delete it or redraw the line. In the details editor, choose **Reuse a photo** to share an existing image without copying another route’s line. Each point is `[x, y]` measured from the top left as a fraction of the image size. Saved lines appear automatically. Select a route line, start number or finish marker on a shared topo to open that climb. Tap the current route or empty rock to enlarge the photo.

## Install the web app

Open [Wicklow Climbing](https://wicklow.dreap.rocks/) in Safari on iPhone
and choose **Share → Add to Home Screen**. Leave **Open as Web App** enabled if shown.
On Android, use **Install app** in Chrome. Launch the new icon while connected,
open **Downloads**, and download the crags you need. Wait for **Saved offline**
before closing. Home Screen apps can have separate storage from browser tabs.

The public site saves guide text, coordinates, app files and a local OpenStreetMap extract automatically.
Downloads add local photos and topos by crag. Updates refresh saved crags when
their photos change. External links and Terrain need a connection. Device
storage can be cleared, so check the downloads before travelling.
Use the left and right arrow keys or swipe across a sector topo to switch photos. Swipe left for the next photo and right for the previous one.
Swipe left on a climb for the next climb and right for the previous one.
Swiping right from a sector’s first climb returns to that sector.

## Map

The map uses [MapLibre GL JS](https://maplibre.org/maplibre-gl-js/docs/) with [OpenFreeMap](https://openfreemap.org/quick_start/) for the vector basemap and [OpenTopoMap](https://opentopomap.org/about) for the contour layer. Pan and zoom to explore, use **Fit Wicklow**, **Fit crag** or **Fit sector** to return to the guide area, and use the location control to show your position where supported. The guide list remains available when the map or its tiles cannot load.

**Offline map** appears automatically when the device goes offline. The extract covers Lough Dan, Luggala and The Scalp and the area between them. Open the guide online and wait for the Downloads list to load before heading out. Outside the extract, the offline map has no basemap detail. A mapped path does not establish access rights.

The [local GeoJSON](frontend/src/maps/wicklow.geojson) is derived from © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright) and distributed under the [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/). The build bundles the checked-in extract. To refresh it from Overpass, run these commands from the repository root and review the resulting map before committing.

```sh
npm install --prefix build/osm --ignore-scripts osmtogeojson@3.0.0-beta.5 @turf/bbox-clip@7.5.1 @turf/simplify@7.5.1
node frontend/scripts/refresh-map.mjs
npm --prefix frontend run build:pages
```


The basemaps require internet access. Set `VITE_MAP_STYLE_URL` before building to use a different MapLibre style. The contour tile URL and attribution are defined in `frontend/src/maps/Terrain.jsx`.

Map detail changes as you zoom anywhere in Wicklow. Crag pins appear below zoom 13, sector pins from zoom 13 to below 17, and numbered climb pins from zoom 17. Select a pin to open its entry in the guide.

### Add or move a map pin

Open the climb, sector or crag you want to place. Open the map. Select **Place on map** or **Move pin**.

Click or tap the map to place the pin, or enter latitude and longitude in decimal degrees. Select **Save location** to save the coordinates in your draft.

Climb pins are clickable and use `topoNumber` when available, or the climb’s position in its sector. Each pin uses the saved climb coordinates. When no climbs have individual coordinates, the sector pin stays visible at high zoom. Use the numbered topo to locate each start.

### Walking approaches

Open a crag or sector in desktop edit mode. Under **Approach**, enter the estimated one-way walking time in minutes. Use the existing approach notes for directions and access information.

Choose **Draw path**. Click the starting point or choose **Start at parking** when available. Click each turn in order. Use **Undo** or **Redraw** to correct the path, then click the destination or use the saved destination pin. **Save path** adds a GeoJSON LineString to the draft. The displayed distance follows the drawn line and ignores elevation. Walking times are entered separately.

Each crag and sector can have its own path. Readers can use **Show path** to open and fit the map. Only add routes you have verified.

### Draw map outlines

Open a crag or sector in edit mode. Open the map. Then select **Edit map outlines**.

1. Check that the editor shows the correct crag or sector boundary.
2. Select **Draw outline** and tap around the outside of the area in order. You can pan and zoom between corners. Use **Undo** to remove the last corner.
3. Select **Save outline**. The editor closes the polygon and saves it in your draft. To change a saved shape, select it, choose **Edit outline**, then adjust by undoing corners or choosing **Redraw**.

Crag boundaries appear from zoom 11 to below 13, and sector boundaries appear from zoom 13 to below 17. The selected boundary stays visible while the outline editor is open. The editor stores GeoJSON polygons in longitude/latitude order.

## Publish to Cloudflare Pages

Pushes outside `guide-submissions/**` trigger
[GitHub Actions](.github/workflows/pages.yml). Push `main` to update the public site.
Other eligible branches receive public preview URLs. Only push material suitable for publication.
A new push supersedes an unfinished deployment on the same branch.

### Review guide submissions

For same-repository PRs from `guide-submissions/*` into `main`, the guide-preview job builds the trusted base app with the proposed merged JSON and validated WebP uploads. It posts a link to a public read-only Pages deployment with links to changed entries. New pushes refresh that PR’s preview. No submission endpoint, offline pack or draft controls are included. Closing or merging the PR queues cleanup of all Cloudflare preview deployments for that PR. Reopening it builds a new preview. If cleanup fails, rerun the cleanup job while the PR is closed. Ordinary branch previews are unaffected.

The job uses the existing Cloudflare secrets and the workflow token for comments. To reproduce a preview locally, use a checkout with the base images, then run these commands from `frontend` with full commit IDs available locally.

```sh
node scripts/guide-preview.mjs "$BASE_SHA" "$MERGE_SHA" "$PR"
VITE_GUIDE_PREVIEW="$PR" npm run build:pages
npx vite preview --outDir ../build/guide-preview --port 4179
```

### Preview locally

Use Node.js 24 and run these commands from the repository root.

```sh
npm --prefix frontend ci
npm --prefix frontend run build:pages
npm --prefix frontend run preview:pages
```

Open <http://localhost:8788>. Rebuild after changing the catalogue or a photo.
The deployable folder is `build/pages`. It includes the React app, referenced photos,
and static files `wicklow.json` and `downloads.json`.

### One-time submission setup

The public site serves static files except for `/api/submit`. Wrangler bundles `frontend/functions` during deployment from the frontend directory. The function only accepts production hostnames. Local and preview builds support draft editing and downloads.

1. Run `node frontend/scripts/setup-github.mjs`, open the printed loopback address while signed in as the repository owner, and register the private GitHub App. Install it only on `scottrw93/wicklow-climbing`. The app needs Contents and Pull requests write access. Keep the resulting `~/.wicklow-guide-app.json` private.
2. Provide `PAGES_TOKEN` with Cloudflare Pages Edit and `TURNSTILE_TOKEN` with Turnstile Edit. These default to local files `~/.cloudeflare` and `~/.cloudflare-dns` respectively. For a `cfk_` Global API Key, the setup script uses `CLOUDFLARE_EMAIL` or the Git author email. Set `CLOUDFLARE_ACCOUNT_ID` if the Pages token cannot read the dreap.rocks zone.
3. Run `node frontend/scripts/setup-submissions.mjs` to verify access. Add `--apply` to create or reuse the managed widget and set production bindings. The function uses `APP_ID` and `TURNSTILE_SITE_KEY` plus encrypted `APP_KEY` (base64 PKCS#8 DER) and `TURNSTILE_SECRET`. Keep secrets out of preview builds and Vite.
4. Run `cd frontend && node --test` and deploy main. Verify a small submission and review its diff. The app creates a branch and PR with changes limited to `frontend/public/wicklow.json` and referenced WebPs under `frontend/public/photos/uploads/`. Check accuracy, links, photo rights and any new files before merging. Submission branches are excluded from automatic deployment.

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

The license excludes the climbing catalogue, route descriptions, coordinates, topo lines, photographs, artwork and guide PDFs. This includes the content in `frontend/public/wicklow.json`, `frontend/public/photos/` and `frontend/pwa/icon.png`, along with copies bundled into the web app. The project grants no permission to reuse these materials.

Third-party software, maps and tiles remain subject to their own licenses and attribution requirements.
