# Climbing guide generator

The generator follows the JSON order, groups routes by photo, measures copy in LuaLaTeX, and builds A6 pages with maps, indexes and a directory of sector QR codes. Portrait topos can share a page when the route descriptions fit beneath them. For a single-sector chapter, the back cover links straight to that sector. The default edition reads `frontend/public/wicklow.json`. Use `--crag` with any crag ID to build a single chapter.

## Build

From the repository root, with Node.js 24 and LuaLaTeX (fontspec, geometry and PGF/TikZ) installed, run

```sh
npm ci --prefix book
npm --prefix book run book
npm --prefix book run book -- --crag luggala
npm --prefix book run book -- --routes-only --exclude-crag the-scalp
npm --prefix book test
```

Run all three builds before testing. The test command also needs Poppler (`pdftoppm` and `pdftotext`). On this Mac the generator can use the project-local TinyTeX installation in `build/tex/TinyTeX/bin/universal-darwin` if LuaLaTeX is absent from PATH. On another machine install TeX Live or TinyTeX with the listed packages. The web build does not depend on these tools.

Use `--routes-only` for facing photo and description pages with numbered topo lines and no separate start text, grouped by the space available. It selects sport and trad climbs. Repeat `--exclude-crag` with a crag ID to omit any crag. These filters leave the original JSON and complete edition intact.

Generated files go to `build/book/`. Keep the generated TeX with its fonts, locator PDF and image files. Edit the guide or the source templates instead of the generated files.

| File | Use |
| --- | --- |
| wicklow-routes-reader.pdf | Laptop edition. Use single-page view. Click a contents or index row to open the corresponding spread. |
| wicklow-routes.pdf | A6 route guide. Use the matching -a4.pdf for duplex printing. |
| wicklow.pdf | Complete A6 guide in reading order. |
| wicklow-a4.pdf | Print sheets in eight-page sections, one double-sided sheet per section. |
| wicklow.tex | Full generated LuaLaTeX source. |
| wicklow-proof.json | Sector links, route page numbers, image resolutions and draft lines. |
| luggala.pdf | A6 in reading order. View with the cover on its own and pages 6–7 together. |
| luggala-a4.pdf | Two sides of one A4 sheet, already arranged for folding. |
| luggala.tex | Generated LuaLaTeX source with TikZ overlays. |
| luggala-proof.json | QR destination, effective photo resolution and draft route lines. |

## Use another area

Run the following from the repository root with absolute paths. The photo root contains a `photos/` folder. It defaults to the directory containing the JSON. Supply `--map` for the same GeoJSON format used by the app. A sibling file named `<guide-id>.geojson` is discovered automatically for external guides. If absent, the generator draws schematic locators from guide coordinates.

```sh
npm --prefix book run book -- --guide /path/to/guide.json --public /path/to/public --out /path/to/output
```

The schema is shared with the web guide. Use a lowercase slug as the region ID. The desktop editor still validates submissions against its own Wicklow installation. In edit mode on the region page, open **Book settings**. Save the settings to the draft, then export the full JSON to preview it locally or submit the normal guide PR. Browser drafts are not read automatically.

Optional region fields live in `book` and include `title`, `edition`, `introduction`, `website`, `coverPhoto` and `backPhoto`. The website is the HTTPS root of a guide using the same hash routes. Leave it empty to omit QR codes. Select existing photos by path. Automatic selection prefers gallery photos. No images are fetched from remote hosts. The proof report lists missing topos and effective print resolution. Single-crag selections use the crag name.

## Print a copy

1. Print `wicklow-a4.pdf` on portrait A4 sheets at **actual size / 100%**, double-sided, flipping on the **long edge**. Turn off fit-to-page and booklet mode.
2. Work one sheet at a time. With the first page of each section at top right, cut along both horizontal rules to remove the 1 mm strip in the middle. Each half should be 210 × 148 mm.
3. Fold each piece vertically in half. Nest the bottom half inside the top half so each sheet makes a separate eight-page section. Stack the sections in order. Check the page sequence before binding. For a test, print only pages 1–2 of the A4 PDF.

## Editorial checks

The tests cover pagination, route references, QR readability, a second catalogue and the rendered cover photo. Inspect the pages after each change. Locator maps use a local projection, with blue approaches drawn only where supplied. Contact, phone and email detail labels are excluded from print. Check other text for personal information.

This is a home-print design proof. Confirm access, route geometry, equipment, hardware, credits, image rights and print permissions before publication. Agree bleed, binding allowances, colour profile and final file format with the printer. The photos and guide content are separate from the software licence. Map data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), ODbL. Lora and Source Sans 3 are supplied through the Expo Google Fonts packages under the SIL Open Font License.
