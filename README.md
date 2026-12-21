# Earth in Transition — V5
Independent geospatial portfolio by Sarah Afsholnissa.

## Deploy to your existing GitHub / Vercel site
1. Back up the existing repository before overwriting files: GitHub → Code → Download ZIP.
2. Extract this release. Upload the files and directories **inside** the ZIP to the existing repository root (not the enclosing folder or ZIP). Preserve any existing deployment configuration or changes not present in V4. This release uses the last supplied V4 workspace as its basis, not a live checkout.
3. Commit to the deployment branch. Vercel should deploy automatically if the repository remains connected. Check the deployment status, then open the site in a fresh tab.
4. Verify homepage / Portfolio / Research / Atlas / About, all three study URLs, before/after sliders, Garut scenario buttons, rank sorting, Leaflet zoom and layer changes, and download links on desktop and phone.
5. Serve over HTTP(S), not file://. All fonts, Leaflet assets, reference geography and the analytical overlays are bundled. No external tile requests are required. Generalized Natural Earth geography is not a street basemap. Third-party reference links require internet. Content Studio remains a local draft editor; export its projects.json and commit to the repository.

## Studies
- Living with Floods — Bekasi flood susceptibility and SAR-derived potential residual inundation.
- A Changing Landscape — Yogyakarta land-cover transitions, 2017–2025.
- Rethinking the Watershed — Upper Cimanuk catchment, landscape and rainfall observations, 2016–2026, and spatial management scenario sensitivity.

The Bekasi and Yogyakarta data and image assets are unchanged byte-for-byte from V4. Homepage navigation and the shared local basemap were updated. The academic research section is separate from the independent portfolio; Kyoto University experience is identified as Special Auditor coursework (13 credits), not a degree.

## Garut evidence and scope
Source exports supplied by the researcher: four GEE GeoTIFFs (90 m terrain/hydrology, 30 m land cover, 30 m vegetation/RGB, 90 m management priorities), a GeoJSON of the watershed, reference outlet and 10 sub-basins, and 20 CSVs. Native GeoTIFF EPSG:32748 grids, band names, hashes and visualization extent are in data/garut/publication-raster-manifest.json. Web maps use a common display-only EPSG:3857 grid, nearest neighbour, and geometry clipping to remove peripheral invalid artifacts. Numerical results come from source analytical grids and original CSVs; do not calculate area from web overlays. Original GeoTIFFs are not duplicated in this web package; keep them and your GEE scripts/assets in the project archive.
- Polygon approximation 1,514.70 km²; terrain grid 1,508.22 km², land-cover grid 1,508.23 km². HydroBASINS connectivity passed; the reference catchment differs by 3.60%.
- Final 2016–2024 land cover is the harmonized MapBiomas Indonesia Collection 4 map, not the exploratory Random Forest predictions. RF spatial holdout agreement was 61.81% and 66.05%, not independent accuracy. Mapped forest change does not establish restoration.
- Landsat 8 June–November composites of 2016/2024/2026, shared valid-observation domains, and CHIRPS daily June–November rainfall; 2016 season includes the event and is not strictly pre-event. Three observations and rainfall differences are not causal proof or a continuous trend.
- Management screening and percentile-based MCDA are illustrative, not a calibrated hazard map or a guaranteed restoration plan. Four core weight scenarios; strict slope and spectral adjustment are separate sensitivity tests. Field assessment, feasibility, land tenure and community consultation are not included.
- Source CSVs are preserved byte-for-byte under data/garut/source/. Original Garut_Decision_Simulation_QC_V1.csv actually contains the combined sensitivity summary. Original Garut_Decision_Sensitivity_Summary_V1.csv has incomplete fields for slope and spectral rows. The corrected publication summary (Decision_Sensitivity_Verified.csv) takes all combined sensitivity fields from the former and the separately named Decision_Simulation_QC_Console.csv transcribes the QC object supplied in chat. Neither original is overwritten. annualMedians and terrain/site metadata in analysis.json are transcribed from the GEE console. Other numeric values are parsed from CSV. No raw sensitive academic documents included.
- Raw source datasets: HydroBASINS, NASA SRTM, MERIT Hydro, MapBiomas Indonesia Collection 4, Landsat 8 Collection 2, CHIRPS. The source catalog links are on the Garut page. Leaflet and fonts are bundled under their included licenses. Reference geography: generalized country boundaries, Natural Earth 1:10m v4.1.0 as distributed with QGIS; South/Southeast Asia extract, public domain. Attribution is visible in maps.

## Yogyakarta and Bekasi analytical scope
Yogyakarta: source 10 m seasonal Dynamic World composites and original statistics; the baseline domain covers 82.78% of raster AOI, confidence is not accuracy, and apparent snow/ice label anomalies are not interpreted as snow. Display reprojection at 30 m. Bekasi: original V4 analytical data unchanged; SAR detection 33.07 km² potential residual inundation, not peak flood extent; flood susceptibility not an operational prediction. WorldPop differs from census and is an exposure proxy, not an affected-person count.

## QA
Checked source grid alignment, categorical transition and scenario agreement consistency, source CSV retention, 36 transition records, areas, 20 originals, 36 rainfall seasons/18 focus months, four scenarios and ten matching sub-basin IDs; verified generated maps visually and checked JavaScript syntax and file links. Garut rendering and controls exercised with a lightweight JavaScript harness. Browser binary was unavailable in the current workspace, so actual browser-rendered layouts, Leaflet interaction and mobile display require the deployment checks in step 4. This release has not been deployed to GitHub or Vercel.
