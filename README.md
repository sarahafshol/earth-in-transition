# Earth in Transition — V4
Independent research atlas by Sarah Afsholnissa.

## Studies
- Living with Floods — Bekasi flood susceptibility and SAR-derived potential residual inundation.
- A Changing Landscape — Yogyakarta land-cover transitions, 2017–2025.

## Deploy to the existing GitHub / Vercel website
1. Back up the current repository by downloading its ZIP. This release is built from the earlier V3 workspace snapshot, not a fresh checkout of your live repository. If the current repository includes any additional changes, merge them before replacing files.
2. Extract this ZIP. Upload the files **inside** it directly to the existing repository root (do not upload the enclosing folder or the ZIP). Preserve the `assets/bekasi/`, `assets/yogyakarta/`, `data/bekasi/` and `data/yogyakarta/` paths. GitHub's browser upload can accept folders dragged into the upload area. Keep the repository root's existing configuration files if any.
3. Commit to main. Vercel should deploy automatically if the repository and branch remain connected. Check the deployment status.
4. Test the homepage, Research, Atlas and About navigation, then both `study.html?id=bekasi-flood` and `study.html?id=yogyakarta-landcover`. On Yogyakarta, test the before/after slider, all map tabs, confidence scenarios, district comparisons, transition diagram and CSV downloads. Test at mobile width as well.
5. Interactive maps use Leaflet and OpenStreetMap tiles (requires internet). Static research maps remain visible if the external map library cannot load. Serve the site over HTTP(S), not a file:// URL.

## Update the content
Use Content Studio (footer link) to edit/add project records and export the complete projects.json. Replace `data/projects.json` in GitHub and commit. Studio is a local draft editor, not a remote CMS; it does not write to GitHub.
For a full study, create a new folder in data/ and assets/. Set studyUrl and studyData in the project record. The generic study renderer uses the Bekasi JSON structure; the dedicated Yogyakarta renderer uses layout=landcover and three JSON files in data/yogyakarta/. Keep existing projects and asset paths. The homepage uses a published project's featured and heroMap fields to select the featured map.

## Yogyakarta analytical scope
Six co-registered source GeoTIFFs and three exported CSVs were supplied by the researcher. Original CSVs are preserved, and the supplied confidence scenario results are recorded in a fourth CSV. Web maps are display-only WebP images derived from the GeoTIFFs on their common EPSG:3857 display grid (30 m). Original analytical resolution: 10 m, EPSG:32749. Do not compute analytical area from the WebPs. Data contains all nine classes, 81 transition cells and ten administrative scenario records. Two date-matched seasonal composites retain at least three valid observations per pixel in both years. Threshold sensitivity changes the sample domain; confidence is not independent accuracy. Visual diagnostic examples do not establish classification accuracy. Snow/ice labels are retained as potential anomalies, not interpreted as genuine snow. Study is a portfolio research release, not a peer-reviewed publication.

## Bekasi analytical scope
Original V3 analytical content and display assets retained. WorldPop 2020 extracted total (7,426,187) differs from BPS SP2020 (5,656,693); uncalibrated counts must not be presented as directly affected people. Original native 10 m flood area 33.072418665 km². Corrected 10 m RGB export color area matches native area to approximately 0.001%, but this is not independent validation. SAR imagery postdates the reported flood peak. No operational hazard or emergency response claims are made.

## QA
JSON/CSV reconciliation, source image grid checks, and JavaScript syntax checks were performed. Live browser/deployment and mobile verification remain necessary after upload.
