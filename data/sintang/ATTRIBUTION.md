# Data sources

**Source: EC JRC** — Tropical Moist Forests, v2025, Landsat Collection 2 annual
change collection, 1990–2025. https://forobs.jrc.ec.europa.eu/TMF/data
The JRC tutorial describes the data as free of charge and without restriction
of use, with source attribution required: https://forobs.jrc.ec.europa.eu/TMF/resources/tutorial/gee .
Reference: Vancutsem et al. (2021), https://doi.org/10.1126/sciadv.abe1603 .
The annual class data and transition statistics are derived from JRC in GEE,
and the 90 m display raster is nearest-neighbour sampled. Web rasters are
reprojected and colorized; they are not used to estimate areas.

Administrative boundary: geoBoundaries CGAZ v6 ADM2, © geoBoundaries,
https://developers.google.com/earth-engine/datasets/catalog/WM_geoLab_geoBoundaries_600_ADM2 ,
CC BY 4.0 https://creativecommons.org/licenses/by/4.0/ .
The Sintang feature is extracted from the source dataset using the stated
attribute filter; its exported geometry is retained unchanged in this package.
Context: Natural Earth generalized geography, existing Earth in Transition layer.

CSV, source-export GeoTIFF and GeoJSON are the supplied GEE exports; hashes
and QC results are in qc.json. No land-tenure or programme-impact claim is made.
