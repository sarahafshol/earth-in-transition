# Earth in Transition V2
Replace index.html, style.css, app.js and add studio.html and studio.js at repository root. Existing data/projects.json can remain unchanged. Use a local HTTP server or Vercel. Studio edits a local draft and exports the full JSON; replace data/projects.json in GitHub and commit to main. No credentials required. Map uses Leaflet and OpenStreetMap tiles (internet required). Markers are approximate study locations, not results. Cover illustrations are decorative. Use licensed imagery and cite sources. mapUrl accepts an embeddable HTTPS URL or relative HTML file. No backend or authentication; Studio does not write to GitHub. 

## V3 — Living with Floods
This is the publication-ready portfolio edition of the first full study. The previous homepage, filters, atlas and Studio are retained. The Bekasi card links to the reusable study page.

### Upload
1. Back up your current GitHub repository (download ZIP) and extract this ZIP.
2. Upload the contents of the extracted folder, not the enclosing ZIP, to the repository root. Preserve the nested `assets/bekasi/` and `data/bekasi/` paths. Replace existing `app.js`, `data/projects.json`, and README.md only after ensuring no other current projects will be lost. This package uses the earlier V2 snapshot, not the live GitHub repo.
3. Commit to main. Vercel will ordinarily redeploy if connected to the branch. Check the deployment and open the Bekasi card → Read full investigation.
4. The project is marked Published for the portfolio release. No uncalibrated population exposure counts are publicly displayed as affected people.

### Adding future projects without redesigning the website
- Use Studio to edit/add standard project records, download the complete projects.json and replace data/projects.json in GitHub.
- For a full research page, create a unique folder under data/ and assets/. Copy data/bekasi/study.json and layers.json as starting structures, then change all values and paths (including the overlay bounds, legends, and sources).
- In the project record, set `studyUrl` to `study.html?id=YOUR-ID` and `studyData` to your study JSON path. The updated Studio exposes both fields, so you can set them there. Status can also be changed in Studio.
- Upload new assets and data files, replace projects.json and commit. Core design files remain unchanged.
- Interactive overlays are georeferenced RGB imagery from UTM 48S to EPSG:3857. The context, terrain and FSI plates use 60 m exports; the three inundation-bearing maps use corrected 10 m source exports, with RGB area averaging to 20 m for web overlays. The publication plates are reduced for display; source analytical resolutions are unchanged. They are RGB pictures, not original analytical rasters. Full-size static plates remain usable offline with a local HTTP server. Live basemap requires Leaflet and OpenStreetMap internet access.
- Source files are personal portfolio analysis; do not use the display maps as an authoritative flood forecast or emergency response map.

### QA and limitations
WorldPop 2020 extracted total: 7,426,187. BPS SP2020 total: 5,656,693. Difference ~31.3%. Diagnose before presenting absolute population exposure. BPS source linked in study.
Native 10 m flood area 33.072418665 km². All three corrected 10 m RGB exports have 330,727 exact blue pixels (33.0727 km² in projected units), matching the native area within ~0.001%. This reconciles the earlier 60 m rendering discrepancy, not independent flood validation. Web images are display-only; use the analytic raster for area statistics.
