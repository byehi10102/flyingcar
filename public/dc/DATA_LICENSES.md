# Data licences

The MIT licence in [LICENSE](LICENSE) covers the code. It does not cover the data. This page lists what the data is made from and the terms each source states. "Read" means we read the source's own statement on 27 December 2026. Anything we could not confirm says so. This is a good-faith summary, not legal advice.

## Sources

| Source | Used for | Terms | Status |
|---|---|---|---|
| [OpenStreetMap](https://www.openstreetmap.org/copyright) | traffic and walking network, Metro tracks, shops and places, land use, bike lanes, building names, surroundings | [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/). Credit "© OpenStreetMap contributors"; data built on it stays under the ODbL | Read |
| [DC Open Data](https://opendata.dc.gov) map layers: footprints, roads, sidewalks, trees, lamps, signals, signs, addresses, bus lines and stops, bike lanes, building records, licences and others | most of the city | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Credit the DC Office of the Chief Technology Officer (OCTO) and say that you changed it | Read on the catalogue entries for footprints, Metro lines, stations and entrances. The entries of the other layers were not checked one by one |
| [DC aerial photo 2025](https://opendata.dc.gov) | paving, lawns, roof and tree colours, positions. The photo itself is not included; colours sampled from it are | CC BY 4.0 | Read on the catalogue entry |
| DC laser survey 2024 (surface and terrain models) | heights, terrain, trees | Probably CC BY 4.0. Related 2024 catalogue entries say CC BY 4.0 (3D buildings) and CC0 (topography) | **Unconfirmed**: no licence found on the image service we used |
| DC "Buildings (Detailed Roof)", made by CyberCity 3D | roof shapes | Probably CC BY 4.0, as a DC Open Data layer | **Unconfirmed** |
| [Overture Maps](https://docs.overturemaps.org/attribution/) places | shop names, together with OpenStreetMap and DC records | By original source, see below | Read |
| [WMATA](https://developer.wmata.com/license) rail and bus schedules | trains, buses, arrival boards | WMATA Transit Data Terms of Use, see below | Read. Whether they allow this use is **unconfirmed** |
| [Capital Bikeshare](https://capitalbikeshare.com/data-license-agreement) station feed | station names, sizes, positions | Capital Bikeshare Data License Agreement, see below | Read |
| National Park Service trails | checking bike and walking trails | Works of the US government are generally in the public domain | **Unconfirmed** for this layer |

Photographs from Wikimedia Commons, Panoramax and similar sites were looked at to see what buildings look like. None is included, and no texture is made from one.

### Overture Maps places, by source

- Data from Meta, Microsoft, PinMeTo, RenderSEO, DAC, BrightQuery, Birdeye, Uberall and OpenTravel Alliance: [CDLA Permissive 2.0](https://cdla.dev/permissive-2-0/).
- Data from Foursquare. Copyright 2024 Foursquare Labs, Inc. All rights reserved. [Apache 2.0](https://www.apache.org/licenses/LICENSE-2.0). Foursquare data was transformed to the Overture schema. We then merged and changed it.
- Data from AllThePlaces: [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/).

Overture Maps Foundation, overturemaps.org, accessed December 2026.

### WMATA

The terms give a limited licence, which WMATA can withdraw, to use and redistribute transit data inside an application. They forbid passing the data on to others separately, suggesting any link with WMATA, claiming that the copy is better than the source, and using WMATA's marks without a separate written licence. The data comes as is, without warranty. For Open DC this means:

- The schedules here are a dated copy for the game. For a real trip use [wmata.com](https://www.wmata.com). To build something else, get the data from WMATA under its terms, not from this repository.
- Rail times and bus times were read from the public schedule pages on wmata.com. The bus times were then checked against, and may later be replaced by, WMATA's downloadable bus schedule (GTFS, version B_2612). Whether the developer terms or other site terms apply to those pages is **unconfirmed**.

### Capital Bikeshare

The agreement allows use, change and distribution of the data inside a product. It forbids offering it as a stand-alone dataset, suggesting endorsement, and using the name or logo without written permission. Do not extract `public/data/cabi.json` and publish it on its own.

## What share-alike means for the files here

The ODbL says that a database built from OpenStreetMap data, if you publish it, must be under the ODbL too. We treat these files as such databases and offer them under the ODbL 1.0, © OpenStreetMap contributors, as far as our rights go:

- `public/data/`: `roads.bin`, `peds.bin`, `metro.json`, `metro.bin`, `metro_entrances.json`, `buses.json`, `buses.bin`, `bikeway.bin`, `pois.json`, `places.json`, `streets.json`, `bldsigns.json`, `brands.json`, `bldrec.bin`, `waterdepth.bin`
- the folders `public/data/ground`, `groundfar`, `bld`, `bldfar`, `bldseg`, `props`, `signs`, `trees`, `nav` and `public/ui`
- `pipeline/bike_facts.json` and the other data files in `pipeline/` and `facades/` that come from OpenStreetMap

This list is deliberately wide. Some of these files hold little or no OpenStreetMap data. The CC BY credit to DC Open Data, and the WMATA, Bikeshare and Overture terms above, still apply to their parts of the same files.

If you use these files:

- **You show the game, a picture or a video of it.** That is a "produced work". Show the credit "© OpenStreetMap contributors" and "DC Open Data (CC BY 4.0)". The picture itself does not have to be under the ODbL.
- **You change the data and publish it, or something that runs on it.** Offer your changed data under the ODbL and keep the credits.
- **You use only the code with other data.** The ODbL does not apply.

Landmark meshes in `public/data/landmarks` and their source in `landmarks/` are our own models, under the MIT licence. Many follow DC Open Data footprints and heights, so keep that credit. Surface textures in `public/data/tex` and people in `people.bin` are generated by our code, also under the MIT licence.

## Names and marks

Names, signs and emblems of transit agencies, shops, museums and public bodies appear in the model because they stand in the street. They belong to their owners. No licence in this repository covers them, and none of the owners has approved this project.
