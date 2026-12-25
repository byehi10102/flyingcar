# Sources and licences

Copyright 2026 [f+e](https://formandelement.com) – Built by [Houssam](https://haidar.io)

The program, and all that is listed under *Made for this project*, stands under the Toronto Simulator License 1.0: see `LICENSE` (on the published site `LICENSE.txt`).

The data, pictures, sounds and figures below belong to their makers and stand under the licences named here. The Toronto Simulator License does not apply to them.

The page shows the two data attributions on the map (`M`) and in the help sheet (`?`). Details for every file are in `docs/credits/`; the production build appends them to this text.

## Data of the city

> © OpenStreetMap contributors, available under the Open Database License (https://www.openstreetmap.org/copyright).
>
> Contains information licensed under the Open Government Licence – Toronto (https://open.toronto.ca/open-data-license/).
>
> Contains information licensed under the Open Government Licence – Ontario (https://www.ontario.ca/page/open-government-licence-ontario).
>
> Contains information licensed under the Open Government Licence – Canada (https://open.canada.ca/en/open-government-licence-canada).
>
> Contains modified Copernicus Sentinel data 2025/2026.
>
> Contains places of the Overture Maps Foundation (https://overturemaps.org), CDLA-Permissive 2.0, some of them from Foursquare (Apache License 2.0) and AllThePlaces (CC0 1.0). See `docs/credits/businesses.md`.

`streets.json`, `buildings.json`, `harbour.png`, `harbour.json`, `town.bin`, `ways.json`, `yards.bin` and `parks.json` in `public/data` are databases derived from OpenStreetMap. So are the ferry lines at the head of `src/render/water/courses.ts`. They are offered under the [Open Database License 1.0](https://opendatacommons.org/licenses/odbl/1-0/), and have to stay under it when they are passed on or published. This concerns the data, not the program or the pictures it draws.

One open question: the City's *Street Tree Data* carries no explicit licence in its own metadata, although its page names the Open Government Licence. See `docs/credits/streets.md` before you publish.

## People

Microsoft Rocketbox Avatar Library, © 2020 Microsoft, MIT License, https://github.com/microsoft/Microsoft-Rocketbox

## Photographs of surfaces and leaves

From [ambientCG](https://ambientcg.com) (Lennart Demes) and [Poly Haven](https://polyhaven.com) (Rob Tuytel, Dimitrios Savva, Jenelle van Heerden, Sergej Majboroda, Amal Kumar, Dario Barresi, Charlotte Baglioni, Rico Cilliers), all released under CC0 1.0.

## Sounds

Recordings that their authors released under [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/): most from Freesound, through the collection FSD50K, the others from the Internet Archive. All of them are listed in `docs/credits/audio.md`, with thanks.

## Typefaces

Overpass (© 2021 The Overpass Project Authors) and Jost (© 2020 The Jost Project Authors) in the interface, both under the [SIL Open Font License 1.1](https://openfontlicense.org). The faces drawn into the shop signs are listed in `docs/credits/signs.md`.

## Program libraries

- PlayCanvas Engine, © 2011-2026 PlayCanvas Ltd., MIT License, https://github.com/playcanvas/engine
- earcut, © 2026 Mapbox, ISC License, https://github.com/mapbox/earcut

## Made for this project

All models of buildings, landmarks, vehicles, trees and street furniture, all room interiors, signs, advertisements and icons are made by the code in this folder. Real businesses appear by name only, in plain lettering, because the City's lists and the map have them there. No logos are used, and nothing here is endorsed by the places or companies it shows.

## Licence texts

### MIT License (PlayCanvas Engine, Microsoft Rocketbox)

Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.

### ISC License (earcut)

Permission to use, copy, modify, and/or distribute this software for any purpose with or without fee is hereby granted, provided that the above copyright notice and this permission notice appear in all copies.

THE SOFTWARE IS PROVIDED "AS IS" AND THE AUTHOR DISCLAIMS ALL WARRANTIES WITH REGARD TO THIS SOFTWARE INCLUDING ALL IMPLIED WARRANTIES OF MERCHANTABILITY AND FITNESS. IN NO EVENT SHALL THE AUTHOR BE LIABLE FOR ANY SPECIAL, DIRECT, INDIRECT, OR CONSEQUENTIAL DAMAGES OR ANY DAMAGES WHATSOEVER RESULTING FROM LOSS OF USE, DATA OR PROFITS, WHETHER IN AN ACTION OF CONTRACT, NEGLIGENCE OR OTHER TORTIOUS ACTION, ARISING OUT OF OR IN CONNECTION WITH THE USE OR PERFORMANCE OF THIS SOFTWARE.

# Sound credits

All sounds in `public/audio/` are cut and mixed from recordings that their authors released under
[CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/). CC0 asks for no credit; they get it here with thanks.
Fifteen sounds are our own: the eight pieces that clubs, bars and rooftop patios play (tools/audio/music.ts), the organ and the rides of the fair (tools/audio/fair.ts), what the guitar players in the street play, the two signals at pedestrian crossings, the cooing of the pigeons, and the
helicopter, which is calculated while you play (src/audio/rotor.ts).

| Recording | Author | Source | Used for |
| --- | --- | --- | --- |
| 120308 TimesSquareOp02 | blaukreuz (Freesound) | https://freesound.org/s/212194/ | cityDay |
| 120308 Manhattan59th01 | blaukreuz (Freesound) | https://freesound.org/s/212197/ | cityDay, cityNight |
| Street | 3dm0nd_M (Freesound) | https://freesound.org/s/380029/ | cityDay |
| Calle | jorgepotter (Freesound) | https://freesound.org/s/335184/ | cityDay |
| City Ambience Cars Night | kmyers1316 (Freesound) | https://freesound.org/s/344573/ | cityNight |
| traffic ambience | pawsound (Freesound) | https://freesound.org/s/154858/ | cityNight |
| HWY-I90 | davenatale (Freesound) | https://freesound.org/s/184609/ | wash, tyre |
| Cars driving on a wet road (3) | macdaddyno1 (Freesound) | https://freesound.org/s/396488/ | wetWash, tyreWet |
| Loud air condition/ventilator | askeseverin (Freesound) | https://freesound.org/s/372548/ | hvac |
| noisy ventilation fan | thedapperdan (Freesound) | https://freesound.org/s/118767/ | hvac |
| Metro station 161021 0324 | AlexanderChe (Freesound) | https://freesound.org/s/363733/ | station |
| Large hotel lobby | USC School of Cinematic Arts and Sunset Editorial collections | https://archive.org/details/SSE_Library_AMBIENCE | station |
| folla fiera | Flylab (Freesound) | https://freesound.org/s/121877/ | babble |
| chattering crowd | cognito perceptu (Freesound) | https://freesound.org/s/266191/ | babble |
| chattering crowd 2 | cognito perceptu (Freesound) | https://freesound.org/s/266192/ | babble |
| restaurant | cognito perceptu (Freesound) | https://freesound.org/s/174229/ | babble |
| people talking at bar | andrebola (Freesound) | https://freesound.org/s/347537/ | voices |
| Outdoor voices | USC School of Cinematic Arts and Sunset Editorial collections | https://archive.org/details/Red_Library_Crowds_Outdoor | voices |
| Crowd walla at outdoor farmers' market | USC School of Cinematic Arts and Sunset Editorial collections | https://archive.org/details/SSE_Library_AMBIENCE | voices |
| Restaurant or bar walla | Nicholas A. Judy, The Designer's Choice | https://archive.org/details/Designers-Choice-Collection-Ambiences | bar |
| rain session 11sec 2006 | vibe_crc (Freesound) | https://freesound.org/s/50057/ | rainLight |
| rain session 10sec 2007 | vibe_crc (Freesound) | https://freesound.org/s/50056/ | rainLight, rainSteady |
| rain session 27sec 2007 | vibe_crc (Freesound) | https://freesound.org/s/50061/ | rainSteady |
| rain session 13sec 2007 | vibe_crc (Freesound) | https://freesound.org/s/50058/ | rainHeavy |
| rain session 14sec 2006 | vibe_crc (Freesound) | https://freesound.org/s/50059/ | rainHeavy |
| Louisiana Rain 1 | uberhuberman (Freesound) | https://freesound.org/s/21189/ | rainHeavy |
| Rain on car roof | jakobhandersen (Freesound) | https://freesound.org/s/73260/ | awning |
| rain on window | Northern Rebel (Freesound) | https://freesound.org/s/54964/ | awning |
| ruin wind | Zixem (Freesound) | https://freesound.org/s/69509/ | wind, windHigh |
| !rm tree wind | raremess (Freesound) | https://freesound.org/s/238040/ | wind |
| wind howling 01 | Fasolt (Freesound) | https://freesound.org/s/113173/ | windHigh |
| whislingwind | stomachache (Freesound) | https://freesound.org/s/45642/ | whistle |
| Ext-amb Leaves-Rustle-in-tree | nmscher (Freesound) | https://freesound.org/s/85570/ | leaves |
| 20131204 leaves2 H2nextXY | Soundscape_Leuphana (Freesound) | https://freesound.org/s/209620/ | leaves |
| big thunder | sdholmes (Freesound) | https://freesound.org/s/128343/ | thunder |
| peal of thunder close | bastipictures (Freesound) | https://freesound.org/s/243778/ | thunder |
| thunder crack | cognito perceptu (Freesound) | https://freesound.org/s/347853/ | thunder |
| Thunder 1 | Yoyodaman234 (Freesound) | https://freesound.org/s/253953/ | thunder |
| Thunder clap # 2 | the_yura (Freesound) | https://freesound.org/s/240229/ | thunder |
| Thunder | Vurca (Freesound) | https://freesound.org/s/237519/ | thunder |
| Thunder clap # 1 | the_yura (Freesound) | https://freesound.org/s/240230/ | thunder |
| Thunder Clap And Rumble | Kinoton (Freesound) | https://freesound.org/s/397952/ | thunder |
| 6th May 2013 distant thunder | csengeri (Freesound) | https://freesound.org/s/187772/ | thunder |
| Thunder Long (chill) | Samulis (Freesound) | https://freesound.org/s/242016/ | thunder |
| Thunder Long 2 | Samulis (Freesound) | https://freesound.org/s/242014/ | thunder |
| w c oo 06 | sandome (Freesound) | https://freesound.org/s/68326/ | drip |
| w c oo 07 | sandome (Freesound) | https://freesound.org/s/68327/ | drip |
| w c oo 10 | sandome (Freesound) | https://freesound.org/s/68330/ | drip |
| Suburban atmosphere, after rain, drips from roof to dirt | Nicholas A. Judy, The Designer's Choice | https://archive.org/details/Designers-Choice-Collection-Ambiences | drip |
| Water Waves | alegemaate (Freesound) | https://freesound.org/s/364694/ | waves |
| Opatija Choppy Waves | freesoundjon01 (Freesound) | https://freesound.org/s/323781/ | waves |
| Water background, urban noise in background | USC School of Cinematic Arts and Sunset Editorial collections | https://archive.org/details/SSE_Library_AMBIENCE | waves |
| crickets | FreethinkerAnon (Freesound) | https://freesound.org/s/129678/ | crickets |
| 4 | eliasheuninck (Freesound) | https://freesound.org/s/2538/ | crickets |
| Seagulls Circling | ahill86 (Freesound) | https://freesound.org/s/207131/ | gull |
| Seagull single call | isteak (Freesound) | https://freesound.org/s/263786/ | gull |
| Gull | nigelcoop (Freesound) | https://freesound.org/s/73497/ | gull |
| Bird, Robin Isolated | JohnsonBrandEditing (Freesound) | https://freesound.org/s/434024/ | robin |
| Northern cardinal sings, amongst other birds | Nicholas A. Judy, The Designer's Choice | https://archive.org/details/Designers-Choice-Collection-Ambiences | cardinal |
| Birds chirping | cafity (Freesound) | https://freesound.org/s/369546/ | sparrow |
| blue jay | cognito perceptu (Freesound) | https://freesound.org/s/57906/ | jay |
| Bird Wings.aif | TOC1 (Freesound) | https://freesound.org/s/120107/ | wings |
| pigeon_take_off | sinewave1kHz (Freesound) | https://freesound.org/s/207387/ | wings |
| Beating wings of a pigeon | gerardcatala (Freesound) | https://freesound.org/s/153277/ | wings |
| Pigeons Taking Off | AMTR (Freesound) | https://freesound.org/s/138029/ | flock |
| Dog Bark 1 | esperri (Freesound) | https://freesound.org/s/118961/ | bark |
| Dog Bark 3 | esperri (Freesound) | https://freesound.org/s/118963/ | bark |
| Dog Bark 4 | esperri (Freesound) | https://freesound.org/s/118964/ | bark |
| Dog barking | Ryding (Freesound) | https://freesound.org/s/110134/ | bark |
| Single Dog Bark | kwahmah_02 (Freesound) | https://freesound.org/s/277058/ | bark |
| dogbark | ipears1 (Freesound) | https://freesound.org/s/118072/ | bark |
| barking across street | Yuval (Freesound) | https://freesound.org/s/196127/ | bark |
| Two plastic bags | xenognosis (Freesound) | https://freesound.org/s/137247/ | raccoon |
| plasticbag | j1987 (Freesound) | https://freesound.org/s/123012/ | raccoon |
| bin 1 | zinzan_101 (Freesound) | https://freesound.org/s/91040/ | raccoon |
| bin 3 | zinzan_101 (Freesound) | https://freesound.org/s/91041/ | raccoon |
| man cough | bowlingballout (Freesound) | https://freesound.org/s/87411/ | cough.man |
| Short Cough | fattirewhitey (Freesound) | https://freesound.org/s/259512/ | cough.man |
| Cough and Clear throat 24-96 Stereo | higginsdj (Freesound) | https://freesound.org/s/93029/ | cough.man |
| Man coughing | paulw2k (Freesound) | https://freesound.org/s/196283/ | cough.man |
| cough1 | loisgwenllian (Freesound) | https://freesound.org/s/142604/ | cough.woman |
| cough2 | loisgwenllian (Freesound) | https://freesound.org/s/142603/ | cough.woman |
| cough_female.m4a | Clurky (Freesound) | https://freesound.org/s/426271/ | cough.woman |
| cough | mariiao2 (Freesound) | https://freesound.org/s/240375/ | cough.woman |
| Child Cough | bvaudio (Freesound) | https://freesound.org/s/395199/ | cough.child |
| cough | goldkelchen (Freesound) | https://freesound.org/s/371360/ | cough.child |
| Sneeze | transitking (Freesound) | https://freesound.org/s/59324/ | sneeze.man |
| Man sneezing | jmayoff (Freesound) | https://freesound.org/s/254884/ | sneeze.man |
| Sneeze01 | robiso32 (Freesound) | https://freesound.org/s/339414/ | sneeze.man |
| Man Sneezing Sneeze 2 | deleted_user_7146007 (Freesound) | https://freesound.org/s/383786/ | sneeze.man |
| sneeze | jes5ika (Freesound) | https://freesound.org/s/370761/ | sneeze.woman |
| sneeze | sagetyrtle (Freesound) | https://freesound.org/s/54505/ | sneeze.woman |
| woman sneeze | Danieka (Freesound) | https://freesound.org/s/221518/ | sneeze.woman |
| Sneeze Female x3 JGray | JGrayArt (Freesound) | https://freesound.org/s/156844/ | sneeze.woman |
| Cutlery | tiptoe84 (Freesound) | https://freesound.org/s/155903/ | cutlery |
| dishes clearing | benjaminharveydesign (Freesound) | https://freesound.org/s/316643/ | cutlery |
| Construction site with a tractor | antique98 (Freesound) | https://freesound.org/s/160679/ | dig |
| Construction_Site_Pickhammer | ivolipa (Freesound) | https://freesound.org/s/337096/ | dig |
| 3 JACKHAMMERS | charliemidi (Freesound) | https://freesound.org/s/68080/ | hammer |
| JackHammer | Mark_Ian (Freesound) | https://freesound.org/s/131918/ | hammer |
| Truck Reverse Beeper | Disasteradio (Freesound) | https://freesound.org/s/197166/ | reverse |
| BELL | kgeshev (Freesound) | https://freesound.org/s/378799/ | churchbell |
| waiting_for_subway | martats (Freesound) | https://freesound.org/s/127817/ | metro_far |
| Subway Station Amb 04 | swelltoe77 (Freesound) | https://freesound.org/s/160529/ | metro_far |
| Wing Flap (Flag Flapping) 4a | ani_music (Freesound) | https://freesound.org/s/244976/ | flag |
| Wing Flap (Flag Flapping) 3a | ani_music (Freesound) | https://freesound.org/s/244977/ | flag |
| Wing Flap (Flag Flapping) 2a | ani_music (Freesound) | https://freesound.org/s/244978/ | flag |
| Wing Flap (Flag Flapping) 1a | ani_music (Freesound) | https://freesound.org/s/244979/ | flag |
| Water, mall fountain | giddster (Freesound) | https://freesound.org/s/387955/ | fountain |
| fountain, stream, water | blukotek (Freesound) | https://freesound.org/s/276279/ | fountain |
| Car by med Civic DonFX | Donmann (Freesound) | https://freesound.org/s/233467/ | tyre |
| Car by Med 2 Toyotas DonFX | Donmann (Freesound) | https://freesound.org/s/233466/ | tyre |
| Car by Med Smart Car DonFX | Donmann (Freesound) | https://freesound.org/s/233465/ | tyre |
| Car by Med Toyota SUV DonFX | Donmann (Freesound) | https://freesound.org/s/233464/ | tyre |
| engine idle loop 2 | RichieMcMullen (Freesound) | https://freesound.org/s/386792/ | engine |
| Porsche idle | victormalloy (Freesound) | https://freesound.org/s/113216/ | supercar |
| bus2 | qubodup (Freesound) | https://freesound.org/s/54910/ | diesel |
| Bus Motor/Engine Sound Loop | qubodup (Freesound) | https://freesound.org/s/54909/ | diesel |
| DM550683 | Borys_Kozielski (Freesound) | https://freesound.org/s/361113/ | brakes, airBrake |
| Truck Brakes | bretbernhoft (Freesound) | https://freesound.org/s/131171/ | brakes |
| Car turn around with tire squeal | USC School of Cinematic Arts and Sunset Editorial collections | https://archive.org/details/Red_Library_Cars_3 | tyreSing |
| Car skids with heavy to medium motor noise | USC School of Cinematic Arts and Sunset Editorial collections | https://archive.org/details/SSE_Library_VEHICLES | tyreSing, tyreScrub |
| Cars skidding around corners | USC School of Cinematic Arts and Sunset Editorial collections | https://archive.org/details/SSE_Library_VEHICLES | tyreSing, tyreScrub |
| Big optical car skids | USC School of Cinematic Arts and Sunset Editorial collections | https://archive.org/details/SSE_Library_VEHICLES | tyreSing |
| Choice heavy car skids, medium distance | USC School of Cinematic Arts and Sunset Editorial collections | https://archive.org/details/SSE_Library_VEHICLES | tyreHowl |
| Old auto tire skids | USC School of Cinematic Arts and Sunset Editorial collections | https://archive.org/details/Red_Library_Cars_1 | tyreScrub |
| Classic car skid | USC School of Cinematic Arts and Sunset Editorial collections | https://archive.org/details/SSE_Library_VEHICLES | tyreScrub |
| Car skids, dirt | USC School of Cinematic Arts and Sunset Editorial collections | https://archive.org/details/SSE_Library_VEHICLES | tyreDirt |
| bus door | zombiechick (Freesound) | https://freesound.org/s/380320/ | door |
| train door 1 | Ferdinger (Freesound) | https://freesound.org/s/146206/ | door |
| train door 2 | Ferdinger (Freesound) | https://freesound.org/s/146207/ | door |
| Tram Passing on Market Street, San Francisco | mhtaylor67 (Freesound) | https://freesound.org/s/237471/ | tramRoll |
| Street Car | dggrunzweig (Freesound) | https://freesound.org/s/341569/ | tramRoll |
| Squeaking tram departing | dersinnsspace (Freesound) | https://freesound.org/s/417657/ | squeal |
| Tram bell, Amsterdam | Richard Rose, 2005 | https://archive.org/details/AmsterdamFieldRecordings | gong |
| Tram bell, twice, Amsterdam | Richard Rose, 2005 | https://archive.org/details/AmsterdamFieldRecordings | gong |
| bell | arfei (Freesound) | https://freesound.org/s/127451/ | trainbell |
| Empty train cars pass by, no engine noise | USC School of Cinematic Arts and Sunset Editorial collections | https://archive.org/details/SSE_Library_TRAINS | trainRoll |
| carhorn | ipears1 (Freesound) | https://freesound.org/s/118070/ | horn |
| Car Horn | bsumusictech (Freesound) | https://freesound.org/s/83465/ | horn |
| car-horn | krissyeliot (Freesound) | https://freesound.org/s/125520/ | horn |
| horn | dADDoiT (Freesound) | https://freesound.org/s/49974/ | horn |
| Car_horn_short | Adam_N (Freesound) | https://freesound.org/s/164625/ | horn |
| Car_horn_mid | Adam_N (Freesound) | https://freesound.org/s/164626/ | horn |
| Car Horn Beeps | hsaunier10 (Freesound) | https://freesound.org/s/254678/ | horn |
| Car Door Porter Closing Muffled | RutgerMuller (Freesound) | https://freesound.org/s/50698/ | slam |
| autotuer2 | baujahr66 (Freesound) | https://freesound.org/s/157256/ | slam |
| car door close | ninebilly (Freesound) | https://freesound.org/s/173009/ | slam |
| car door close | monotraum (Freesound) | https://freesound.org/s/208695/ | slam |
| Maserati door | victormalloy (Freesound) | https://freesound.org/s/113208/ | slam |
| Museumship Friesland Horn | odilonmarcenaro (Freesound) | https://freesound.org/s/120832/ | shiphorn |
| Staten Island Ferry Horn | nathanvladimirovich (Freesound) | https://freesound.org/s/261846/ | shiphorn |
| MISC Police Siren Wailer Static 001 | conleec (Freesound) | https://freesound.org/s/159753/ | siren |
| Wail and Yelp | WBJB1 (Freesound) | https://freesound.org/s/223824/ | police |
| yelp | guitarguy1985 (Freesound) | https://freesound.org/s/58015/ | ambulance |
| police | guitarguy1985 (Freesound) | https://freesound.org/s/70936/ | fire |
| airhorn-short | guitarguy1985 (Freesound) | https://freesound.org/s/68999/ | airhorn |
| BikeBell3 | RoofDog (Freesound) | https://freesound.org/s/78968/ | bell |
| Bikebell1 | RoofDog (Freesound) | https://freesound.org/s/78969/ | bell |
| Bikebell2 | RoofDog (Freesound) | https://freesound.org/s/78970/ | bell |
| 20131112_Bicycle_Bell_2 | Soundscape_Leuphana (Freesound) | https://freesound.org/s/206081/ | bell |
| Bike Bell | OTBTechno (Freesound) | https://freesound.org/s/134688/ | bell |
| Bell Ring | qubodup (Freesound) | https://freesound.org/s/168709/ | bell |
| Footsteps on Concrete | harrietniamh (Freesound) | https://freesound.org/s/219673/ | step.concrete |
| 4 steps | mariiao2 (Freesound) | https://freesound.org/s/240356/ | step.concrete |
| Running Boots medium speed | jcdecha (Freesound) | https://freesound.org/s/235470/ | step.asphalt |
| RUNNING 2 | vmgraw (Freesound) | https://freesound.org/s/257697/ | step.asphalt |
| male-foot-walk-marble-stereo | ragamuffin (Freesound) | https://freesound.org/s/118985/ | step.stone |
| footsteps - gravel 01 | Anthousai (Freesound) | https://freesound.org/s/398778/ | step.gravel |
| Walk Gravel | alegemaate (Freesound) | https://freesound.org/s/364702/ | step.gravel |
| SFX_Steps_Gravel_Run | GiocoSound (Freesound) | https://freesound.org/s/401346/ | step.gravel |
| Pasos Tierra | Camilo_Vargas13 (Freesound) | https://freesound.org/s/429802/ | step.grass |
| Running on grass with wet feet | nathanaelsams (Freesound) | https://freesound.org/s/127955/ | step.grass |
| Footsteps Deck Walking | crcavol (Freesound) | https://freesound.org/s/154663/ | step.wood |
| steg på trä 1 | Ryding (Freesound) | https://freesound.org/s/94348/ | step.wood |
| Footstep_Metal_1 | GiocoSound (Freesound) | https://freesound.org/s/421134/ | step.metal |
| Footstep_Metal_Crouch_1 | GiocoSound (Freesound) | https://freesound.org/s/421147/ | step.metal |
| Footsteps Metallic Muffled Louder | RutgerMuller (Freesound) | https://freesound.org/s/50724/ | step.metal |
| footsteps on metal floor | niamhd00145229 (Freesound) | https://freesound.org/s/422687/ | step.metal |
| gå i mjuk snö + byxprassel | Ryding (Freesound) | https://freesound.org/s/94367/ | step.snow |
| Walk Snow | alegemaate (Freesound) | https://freesound.org/s/231852/ | step.snow |
| footsteps in a water puddle | hintringer (Freesound) | https://freesound.org/s/249911/ | step.splash |
| Footsteps; sloshing 1-2 | domrodrig (Freesound) | https://freesound.org/s/119086/ | step.splash |

Recordings from Freesound were taken from the data set FSD50K (E. Fonseca et al., 2020, https://zenodo.org/records/4060432),
clip by clip and only where its licence list names CC0.

## Changes

`tools/audio/` removes rumble, brings takes from different places to one colour and loudness, weaves loops out of random pieces so
that no repeat can be made out, and cuts single steps, calls and bells.

# Building credits

`public/data/buildings.json` and `public/data/horizon.json` are made by `bun tools/data/buildings.ts` from the two open data sets below.
The shapes were cleaned, simplified, merged and restyled for this project, and the city's sloping ground was made flat.

## City of Toronto, 3D Massing

| Used for | Resource | Source | Licence |
| --- | --- | --- | --- |
| Shapes and heights in `buildings.json` | 3DMassingMultipatch_2026_WGS84.zip | https://open.toronto.ca/dataset/3d-massing/ | Open Government Licence – Toronto |
| Ground elevations | 3DMassingShapefile_2026_WGS84.zip | https://open.toronto.ca/dataset/3d-massing/ | Open Government Licence – Toronto |
| Cross-check of doubtful shapes, outlines of towers that are only a stump in the model of 2026 (`tools/data/buildings-skyline.ts`), and all of `horizon.json` | 3DMassingShapefile_2025_WGS84.zip | https://open.toronto.ca/dataset/3d-massing/ | Open Government Licence – Toronto |

Author: City of Toronto, City Planning. Licence text: https://open.toronto.ca/open-data-license/

> Contains information licensed under the Open Government Licence – Toronto.

## OpenStreetMap

| Used for | Resource | Source | Licence |
| --- | --- | --- | --- |
| Names, uses, storeys, materials, colours, streets and businesses; outlines of buildings missing from the city's model | Toronto.osm.pbf, extract by BBBike | https://download.bbbike.org/osm/bbbike/Toronto/ | Open Database License 1.0 |

Author: OpenStreetMap contributors, https://www.openstreetmap.org/copyright. Licence text: https://opendatacommons.org/licenses/odbl/1-0/

> © OpenStreetMap contributors, available under the Open Database License.

`buildings.json` contains a substantial part of the OpenStreetMap data and is therefore offered under the same licence, the ODbL 1.0.

## Not from any data set

- Cladding, glass colours and official roof heights of about 190 well-known buildings (`tools/data/buildings-known.ts`) were written by hand.
- Heights of towers finished since 2025, and how far the unfinished ones are (`tools/data/buildings-skyline.ts`, `src/models/props/rising-plan.ts`): published figures, named there, checked against the shadows in satellite pictures of August to November 2026. Contains modified Copernicus Sentinel data 2026.
- Shops marked `real: false` are invented. Real businesses appear by name only, as plain lettering; no logos or brand artwork are used.

## Looked at, not included

Photographs on Wikimedia Commons. Panes and folds of Royal Bank Plaza (`tools/data/buildings-pleat.ts`) were counted on them and its colours judged by eye; no picture, and nothing traced from one, is part of the project.

- "Royal Bank Plaza 2025-05-24" by JK Liu, CC BY-SA 4.0, https://commons.wikimedia.org/wiki/File:Royal_Bank_Plaza_2025-05-24.jpg
- "View from CN Tower 2023j" by Antony-22, CC BY-SA 4.0, https://commons.wikimedia.org/wiki/File:View_from_CN_Tower_2023j.jpg

## The Well

Model in `src/models/landmarks/the-well.ts`, `well-lane.ts`, `well-parts.ts` and `well-plan.ts`.

- Footprints, the edges of the lane, levels, stairs, footbridges and most of the shops: OpenStreetMap, © OpenStreetMap contributors, ODbL 1.0, https://www.openstreetmap.org/copyright
- Heights and upper storeys: City of Toronto, 3D Massing (see above). Contains information licensed under the Open Government Licence – Toronto.
- Heights of floors in the lane, bays, arches, bracing and colours were judged by eye on the photographs below and on pictures on the architects' pages. None of them is part of the project and nothing was traced from one. Names of shops are plain lettering.

Photographs on Wikimedia Commons, looked at only:

- "Inside The Well, Toronto 2026" by Chicken4War, CC BY-SA 4.0, https://commons.wikimedia.org/wiki/File:Inside_The_Well,_Toronto_2026.jpg
- "Inside of Wellington Market, The Well, Toronto 2026" by Chicken4War, CC BY-SA 4.0, https://commons.wikimedia.org/wiki/File:Inside_of_Wellington_Market,_The_Well,_Toronto_2026.jpg
- "Night in Toronto outside The Well, 2026" by Chicken4War, CC BY-SA 4.0, https://commons.wikimedia.org/wiki/File:Night_in_Toronto_outside_The_Well,_2026.jpg
- "Stairs at The Well, Toronto 2025" by Chicken4War, CC BY-SA 4.0, https://commons.wikimedia.org/wiki/File:Stairs_at_The_Well,_Toronto_2025.jpg
- "Sweat and Tonic building at The Well at night, Toronto 2026" by Chicken4War, CC BY-SA 4.0, https://commons.wikimedia.org/wiki/File:Sweat_and_Tonic_building_at_The_Well_at_night,_Toronto_2026.jpg
- "The Well, Toronto, March 16 2025 (01)" by Dillan Payne, CC BY-SA 2.0, https://commons.wikimedia.org/wiki/File:The_Well,_Toronto,_March_16_2025_(01).jpg
- "The Well, Toronto, Ontario, 2025-08-25" by Chris Woodrich, CC BY-SA 4.0, https://commons.wikimedia.org/wiki/File:The_Well,_Toronto,_Ontario,_2025-08-25.jpg
- "The Well, Toronto 2025" by Chicken4War, CC BY-SA 4.0, https://commons.wikimedia.org/wiki/File:The_Well,_Toronto_2025.jpg
- "The Well - 20240210" by Sikander Iqbal, CC BY-SA 4.0, https://commons.wikimedia.org/wiki/File:The_Well_-_20240210.jpg
- "The Well - 20250816" by Sikander Iqbal, CC BY-SA 4.0, https://commons.wikimedia.org/wiki/File:The_Well_-_20250816.jpg
- "The Well at night, Toronto 2026" by Chicken4War, CC BY-SA 4.0, https://commons.wikimedia.org/wiki/File:The_Well_at_night,_Toronto_2026.jpg
- "The Well in Toronto, July 7 2025 (02)" by Dillan Payne, CC BY-SA 4.0, https://commons.wikimedia.org/wiki/File:The_Well_in_Toronto,_July_7_2025_(02).jpg
- "The Well in Toronto, May 13 2026 (01)" by Dillan Payne, CC BY-SA 4.0, https://commons.wikimedia.org/wiki/File:The_Well_in_Toronto,_May_13_2026_(01).jpg
- "The Well logo, Toronto, Ontario, 2025-08-25" by Chris Woodrich, CC BY-SA 4.0, https://commons.wikimedia.org/wiki/File:The_Well_logo,_Toronto,_Ontario,_2025-08-25.jpg
- "The Well neighbourhood - 20230801" by Sikander Iqbal, CC BY-SA 4.0, https://commons.wikimedia.org/wiki/File:The_Well_neighbourhood_-_20230801.jpg
- "The Well with GO Train in foreground, Toronto, Ontario, 2025-08-25" by Chris Woodrich, CC BY-SA 4.0, https://commons.wikimedia.org/wiki/File:The_Well_with_GO_Train_in_foreground,_Toronto,_Ontario,_2025-08-25.jpg
- "Toronto at dusk from The Well, 2026" by Chicken4War, CC BY-SA 4.0, https://commons.wikimedia.org/wiki/File:Toronto_at_dusk_from_The_Well,_2026.jpg
- "View of The Well Redevelopment Project in Toronto" by Iamnoone069, CC BY-SA 4.0, https://commons.wikimedia.org/wiki/File:View_of_The_Well_Redevelopment_Project_in_Toronto.jpg

## Canadian Broadcasting Centre

Model in `src/models/landmarks/cbc-centre.ts`, `cbc-plan.ts`, `cbc-parts.ts`, `cbc-roof.ts`, `cbc-hall.ts` and `cbc-street.ts`.

- Outline on the ground and tenants: OpenStreetMap, © OpenStreetMap contributors, ODbL 1.0, https://www.openstreetmap.org/copyright
- Heights, the grid of the frame, roof and atrium were measured on the photographs below, colours judged by eye. No picture is part of the project. The emblem is a plain rosette of our own, not the broadcaster's mark; names are plain lettering.
- Nobody's picture shows Wellington Street: that side follows the grid of the others.

Photographs on Wikimedia Commons, looked at only:

- "Canadian Broadcasting Centre August 2017 01" by Arild Vågen, CC BY-SA 4.0, https://commons.wikimedia.org/wiki/File:Canadian_Broadcasting_Centre_August_2017_01.jpg
- "Canadian Broadcasting Centre View from CN Tower 1" by Balcer~commonswiki, Public domain, https://commons.wikimedia.org/wiki/File:Canadian_Broadcasting_Centre_View_from_CN_Tower_1.jpg
- "Canadian Broadcasting Centre 2025-04-23" by JK Liu, CC BY-SA 4.0, https://commons.wikimedia.org/wiki/File:Canadian_Broadcasting_Centre_2025-04-23.jpg
- "Canadian Broadcasting Centre 2023" by Canmenwalker, CC BY 4.0, https://commons.wikimedia.org/wiki/File:Canadian_Broadcasting_Centre_2023.jpg
- "Looking Down Wellington Street West from John Street Between the Canadian Broadcasting Centre and Metro Hall, Toronto, Ontario (29376642083)", CC BY-SA 2.0, https://commons.wikimedia.org/wiki/File:Looking_Down_Wellington_Street_West_from_John_Street_Between_the_Canadian_Broadcasting_Centre_and_Metro_Hall,_Toronto,_Ontario_(29376642083).jpg (the side on Wellington Street)
- "Barbara Frum Atrium 1" by Ibagli, Public domain, https://commons.wikimedia.org/wiki/File:Barbara_Frum_Atrium_1.JPG
- "Toronto (5106568262)" by Guilhem Vellut from Annecy, France, CC BY 2.0, https://commons.wikimedia.org/wiki/File:Toronto_(5106568262).jpg
- "Barbara Frum Atrium 2" by Ibagli, Public domain, https://commons.wikimedia.org/wiki/File:Barbara_Frum_Atrium_2.JPG
- "Glenn Gould Studio Toronto" by Joseph Brent from New York, USA, CC BY-SA 2.0, https://commons.wikimedia.org/wiki/File:Glenn_Gould_Studio_Toronto.jpg
- "Barbara Frum Atrium 2024" by Canmenwalker, CC BY 4.0, https://commons.wikimedia.org/wiki/File:Barbara_Frum_Atrium_2024.JPG

# Businesses

Who does business where in downtown Toronto, as of December 2026. `tools/data/shops-merge.ts` makes two small tables out of the lists below, and `tools/data/shops-real.ts` puts them on the walls of the city:

- `tools/data/shops-lists.tsv`: 3,600 businesses with street, number, trade and position. The column "lists" says who knows them: m = map, f = food inspection, c = hair and body care inspection, l = business licence, p = Overture.
- `tools/data/shops-doors.tsv`: where the house numbers are.
- West of x = -1380 (Queen and King West, Ossington, Liberty Village) the lists are the City's and the map's only: the cut of Overture Places on disk covers downtown; further cuts named places/overture-*.json are read too once they are there (their licences are the ones below).
- `tools/data/shops-known.ts`: streets checked by hand, with what the lists get wrong. Facts from the businesses' own pages and the local press; no text or pictures were taken over. The Chinese names of Chinatown are the ones its business association (Chinatown BIA, https://www.chinatownbia.com) prints in its list of members; only the names were noted.

| What | Source | Licence |
| --- | --- | --- |
| Food inspections (DineSafe) | City of Toronto, https://open.toronto.ca/dataset/dinesafe/ | Open Government Licence – Toronto |
| Hair, nails, tattoos, spas (BodySafe) | City of Toronto, https://open.toronto.ca/dataset/bodysafe/ | Open Government Licence – Toronto |
| Business licences | City of Toronto, https://open.toronto.ca/dataset/municipal-licensing-and-standards-business-licences-and-permits/ | Open Government Licence – Toronto |
| House numbers | City of Toronto, https://open.toronto.ca/dataset/address-points-municipal-toronto-one-address-repository/ | Open Government Licence – Toronto |
| Shops, restaurants and offices on the map | © OpenStreetMap contributors, https://www.openstreetmap.org/copyright | Open Database License (ODbL) 1.0 |
| Places, release 2026-12-16 | Overture Maps Foundation, https://overturemaps.org: data from Meta, Microsoft, Uberall and others | Community Data License Agreement – Permissive 2.0, https://cdla.dev/permissive-2-0/ |
| – those from Foursquare | Copyright 2024 Foursquare Labs, Inc. All rights reserved. | Apache License 2.0, https://www.apache.org/licenses/LICENSE-2.0; here joined with the other lists and shortened to name, place and trade |
| – those from AllThePlaces | https://www.alltheplaces.xyz | CC0 1.0 |

Contains information licensed under the Open Government Licence – Toronto (https://open.toronto.ca/open-data-license/).

`shops-lists.tsv` is derived from OpenStreetMap data and is itself available under the ODbL.

Names of licence holders, telephone numbers and names of private persons are not copied; only the name on the door is. The names belong to their owners. Signs show them in open typefaces; no logo artwork is used.

# Chinatown

The signs on the upper floors and over the pavement of Spadina Avenue and Dundas Street West, the size of the trees, the green lamp poles, the narrow houses and the red columns.

- Names of the businesses: © OpenStreetMap contributors, Open Database Licence (ODbL) 1.0, https://www.openstreetmap.org/copyright, and the lists named in `businesses.md`. Chinese names are only used where one of these sources or a photograph below gives them.
- Trees: positions from the City of Toronto's street tree list, contains information licensed under the Open Government Licence – Toronto, see `streets.md`. The list says how thick a trunk is, not how tall the tree; heights and crowns were set by eye after the photographs below.
- Houses: outlines, shops and largest heights are those of `buildings.md`. The corner of Dundas and the houses 257 to 273 Spadina follow the photographs below; for the other rows that are divided into houses, colours and small differences in height are assumed.
- The two red columns on the streetcar platform north of Dundas are a simplified stand-in of our own for the artwork that stands there (Gateway by Millie Chen), not a copy of it.
- All lettering is set in the open typefaces listed in `signs.md`. No logo, emblem or drawn wordmark is reproduced.

## Photographs looked at

For reference only: no part of them is in the project.

| Photograph | Author | Licence | Page |
| --- | --- | --- | --- |
| 2010-05 Dundas Street West Sign | Hinto | CC BY-SA 3.0 | https://commons.wikimedia.org/wiki/File:2010-05_Dundas_Street_West_Sign.jpg |
| 283 Spadina Avenue in Toronto, December 5 2026 | Dillan Payne | CC BY-SA 4.0 | https://commons.wikimedia.org/wiki/File:283_Spadina_Avenue_in_Toronto,_December_5_2026.jpg |
| 393 Dundas Street West in Toronto, September 2 2026 | Dillan Payne | CC BY-SA 4.0 | https://commons.wikimedia.org/wiki/File:393_Dundas_Street_West_in_Toronto,_September_2_2026.jpg |
| 525 Dundas Street West in Toronto, December 5 2026 | Dillan Payne | CC BY-SA 4.0 | https://commons.wikimedia.org/wiki/File:525_Dundas_Street_West_in_Toronto,_December_5_2026.jpg |
| Cecil Street Sign in Toronto, September 2 2026 | Dillan Payne | CC BY-SA 4.0 | https://commons.wikimedia.org/wiki/File:Cecil_Street_Sign_in_Toronto,_September_2_2026.jpg |
| Chinatown Rain (3564288434) | Bryce Edwards from San Jose, CA, USA | CC BY 2.0 | https://commons.wikimedia.org/wiki/File:Chinatown_Rain_%283564288434%29.jpg |
| Chinatown Shops Along Dundas Street W (9159990815) | Richie Diesterheft from Santa Barbara, CA, USA | CC BY 2.0 | https://commons.wikimedia.org/wiki/File:Chinatown_Shops_Along_Dundas_Street_W_%289159990815%29.jpg |
| Chinatown Signage (9162214726) | Richie Diesterheft from Santa Barbara, CA, USA | CC BY 2.0 | https://commons.wikimedia.org/wiki/File:Chinatown_Signage_%289162214726%29.jpg |
| Chinatown Toronto August 2017 01 | Arild Vågen | CC BY-SA 4.0 | https://commons.wikimedia.org/wiki/File:Chinatown_Toronto_August_2017_01.jpg |
| Chinatown Toronto August 2017 02 | Arild Vågen | CC BY-SA 4.0 | https://commons.wikimedia.org/wiki/File:Chinatown_Toronto_August_2017_02.jpg |
| Chinatown Toronto August 2017 03 | Arild Vågen | CC BY-SA 4.0 | https://commons.wikimedia.org/wiki/File:Chinatown_Toronto_August_2017_03.jpg |
| Chinatown Toronto August 2017 04 | Arild Vågen | CC BY-SA 4.0 | https://commons.wikimedia.org/wiki/File:Chinatown_Toronto_August_2017_04.jpg |
| Chinatown Toronto August 2017 05 | Arild Vågen | CC BY-SA 4.0 | https://commons.wikimedia.org/wiki/File:Chinatown_Toronto_August_2017_05.jpg |
| Chinatown in Toronto, October 11 2025 (01) | Dillan Payne | CC BY-SA 4.0 | https://commons.wikimedia.org/wiki/File:Chinatown_in_Toronto,_October_11_2025_%2801%29.jpg |
| Chinatown in Toronto, October 11 2025 (02) | Dillan Payne | CC BY-SA 4.0 | https://commons.wikimedia.org/wiki/File:Chinatown_in_Toronto,_October_11_2025_%2802%29.jpg |
| Chinatown public art | The City of Toronto from Toronto, Canada | CC BY 2.0 | https://commons.wikimedia.org/wiki/File:Chinatown_public_art.jpg |
| Chinese Signs | John Vetterli | CC BY-SA 2.0 | https://commons.wikimedia.org/wiki/File:Chinese_Signs.jpg |
| Downpour in Chinatown | ?? ? from Toronto, Canada | CC BY 2.0 | https://commons.wikimedia.org/wiki/File:Downpour_in_Chinatown.jpg |
| Dundas St W in Chinatown 2023 | Canmenwalker | CC BY 4.0 | https://commons.wikimedia.org/wiki/File:Dundas_St_W_in_Chinatown_2023.jpg |
| Dundas Street W at Huron Street | O | CC BY 3.0 | https://commons.wikimedia.org/wiki/File:Dundas_Street_W_at_Huron_Street.jpg |
| Dundas Street West in Chinatown, Toronto, December 5 2026 (06) | Dillan Payne | CC BY-SA 4.0 | https://commons.wikimedia.org/wiki/File:Dundas_Street_West_in_Chinatown,_Toronto,_December_5_2026_%2806%29.jpg |
| Dundas Street West in Chinatown, Toronto, September 2 2026 (05) | Dillan Payne | CC BY-SA 4.0 | https://commons.wikimedia.org/wiki/File:Dundas_Street_West_in_Chinatown,_Toronto,_September_2_2026_%2805%29.jpg |
| Dundas and Spadina | unknown | CC BY-SA 2.5 | https://commons.wikimedia.org/wiki/File:Dundas_and_Spadina.jpg |
| Gateway by Millie Chen | Ellkies 088 | CC BY-SA 4.0 | https://commons.wikimedia.org/wiki/File:Gateway_by_Millie_Chen.jpg |
| House of Gourmet Seafood, BBQ, Noodle Restaurant in Toronto Chinatown | atallasianguy | CC BY-SA 4.0 | https://commons.wikimedia.org/wiki/File:House_of_Gourmet_Seafood,_BBQ,_Noodle_Restaurant_in_Toronto_Chinatown.jpg |
| Hua-Sheng Supermarket Toronto, September 2 2026 (01) | Dillan Payne | CC BY-SA 4.0 | https://commons.wikimedia.org/wiki/File:Hua-Sheng_Supermarket_Toronto,_September_2_2026_%2801%29.jpg |
| Huron Street in Toronto, September 2 2026 | Dillan Payne | CC BY-SA 4.0 | https://commons.wikimedia.org/wiki/File:Huron_Street_in_Toronto,_September_2_2026.jpg |
| Juicy Dumpling on Dundas in Toronto, October 11 2025 | Dillan Payne | CC BY-SA 4.0 | https://commons.wikimedia.org/wiki/File:Juicy_Dumpling_on_Dundas_in_Toronto,_October_11_2025.jpg |
| King's Noodle Restaurant - 20200726 | Sikander Iqbal | CC BY-SA 4.0 | https://commons.wikimedia.org/wiki/File:King%27s_Noodle_Restaurant_-_20200726.jpg |
| Lanterns (Huron Street Public Square) | Ellkies 088 | CC BY-SA 4.0 | https://commons.wikimedia.org/wiki/File:Lanterns_%28Huron_Street_Public_Square%29.jpg |
| NE corner of Spadina and Dundas -- formerly the old Victory Burlesque, 2013 10 09 | booledozer | CC BY-SA 2.0 | https://commons.wikimedia.org/wiki/File:NE_corner_of_Spadina_and_Dundas_--_formerly_the_old_Victory_Burlesque,_2013_10_09.jpg |
| National Bank of Canada, Dundas and Spadina, Toronto Chinatown | Al12si | CC BY-SA 4.0 | https://commons.wikimedia.org/wiki/File:National_Bank_of_Canada,_Dundas_and_Spadina,_Toronto_Chinatown.jpg |
| NewCenturyPlaza | Raysonho @ Open Grid Scheduler / Grid Engine | CC0 | https://commons.wikimedia.org/wiki/File:NewCenturyPlaza.JPG |
| On Spadina Avenue looking south, Toronto 2026 | Chicken4War | CC BY-SA 4.0 | https://commons.wikimedia.org/wiki/File:On_Spadina_Avenue_looking_south,_Toronto_2026.jpg |
| Scotiabank branch at Spadina and Dundas, Toronto Chinatown | Al12si | CC BY-SA 4.0 | https://commons.wikimedia.org/wiki/File:Scotiabank_branch_at_Spadina_and_Dundas,_Toronto_Chinatown.jpg |
| Shops on Spadina, Toronto 2026 | Chicken4War | CC BY-SA 4.0 | https://commons.wikimedia.org/wiki/File:Shops_on_Spadina,_Toronto_2026.jpg |
| Sidewalk of Dundas Street West near Kensington Avenue, Toronto 2026 | Chicken4War | CC BY-SA 4.0 | https://commons.wikimedia.org/wiki/File:Sidewalk_of_Dundas_Street_West_near_Kensington_Avenue,_Toronto_2026.jpg |
| Social Theatre II by Randy & Berenicci | Ellkies 088 | CC BY-SA 4.0 | https://commons.wikimedia.org/wiki/File:Social_Theatre_II_by_Randy_%26_Berenicci.jpg |
| Social Theatre III by Randy & Berenicci | Ellkies 088 | CC BY-SA 4.0 | https://commons.wikimedia.org/wiki/File:Social_Theatre_III_by_Randy_%26_Berenicci.jpg |
| Spadina & Dundas (15710046126) | Mike from Vancouver, Canada | CC BY-SA 2.0 | https://commons.wikimedia.org/wiki/File:Spadina_%26_Dundas_%2815710046126%29.jpg |
| Spadina Avenue at Dundas Street in Toronto, December 5 2026 (08) | Dillan Payne | CC BY-SA 4.0 | https://commons.wikimedia.org/wiki/File:Spadina_Avenue_at_Dundas_Street_in_Toronto,_December_5_2026_%2808%29.jpg |
| Spadina Avenue at night | ?? ? from Toronto, Canada | CC BY 2.0 | https://commons.wikimedia.org/wiki/File:Spadina_Avenue_at_night.jpg |
| Spadina Avenue north of Dundas Street, September 2 2026 (01) | Dillan Payne | CC BY-SA 4.0 | https://commons.wikimedia.org/wiki/File:Spadina_Avenue_north_of_Dundas_Street,_September_2_2026_%2801%29.jpg |
| Spadina Avenue, October 10 2025 (06) | Dillan Payne | CC BY-SA 4.0 | https://commons.wikimedia.org/wiki/File:Spadina_Avenue,_October_10_2025_%2806%29.jpg |
| Spadina Streetcar Stop at Dundas Street, September 2 2026 (01) | Dillan Payne | CC BY-SA 4.0 | https://commons.wikimedia.org/wiki/File:Spadina_Streetcar_Stop_at_Dundas_Street,_September_2_2026_%2801%29.jpg |
| Spadina streetcar heads south to the Sullivan street stop | Steve Harris from Toronto, Canada | CC BY 2.0 | https://commons.wikimedia.org/wiki/File:Spadina_streetcar_heads_south_to_the_Sullivan_street_stop.png |
| TTC Flexity 4456 on route 510 Spadina NB at Dundas St | TheTrolleyPole | CC BY-SA 4.0 | https://commons.wikimedia.org/wiki/File:TTC_Flexity_4456_on_route_510_Spadina_NB_at_Dundas_St.jpg |
| The streets of Toronto (54585412877) | Daniel from Glasgow, United Kingdom | CC BY 2.0 | https://commons.wikimedia.org/wiki/File:The_streets_of_Toronto_%2854585412877%29.jpg |

# Churches west of University Avenue

The models in `src/models/landmarks/` were written by hand. The photographs named here were only looked at, to learn shapes, heights and colours; nothing was copied from them. Outlines come from OpenStreetMap (ODbL), heights from the City of Toronto's *3D Massing* (Open Government Licence - Toronto), read in December 2026. What no photograph shows is a guess and named as one.

## St. Andrew's, King Street West at Simcoe Street

Romanesque Revival by William Storm, 1876: grey-brown rock-faced sandstone from Georgetown, red granite shafts, dark red arch stones.

- "St Andrew's Church, Toronto" by Maksim Sokolov (maxergon.com), CC BY-SA 4.0, https://commons.wikimedia.org/wiki/File:St_Andrew%27s_Church,_Toronto.jpg
- "St. Andrews Toronto" by Steve Harris, CC BY 2.0, https://commons.wikimedia.org/wiki/File:St._Andrews_Toronto.jpg
- "St. Andrew's Church, Toronto, Ontario, 2025-08-25" by Chris Woodrich, CC BY-SA 4.0, https://commons.wikimedia.org/wiki/File:St._Andrew%27s_Church,_Toronto,_Ontario,_2025-08-25.jpg
- "St Andrew's Presbytarian Church as seen from Lone Star Texas Grill - Toronto 2017-05-18 7596" by Kim Hansen, CC BY-SA 4.0, https://commons.wikimedia.org/wiki/File:St_Andrew%27s_Presbytarian_Church_as_seen_from_Lone_Star_Texas_Grill_-_Toronto_2017-05-18_7596.jpg
- "Portal of St. Andrew's Church" by Maksim Sokolov (maxergon.com), CC BY-SA 4.0, https://commons.wikimedia.org/wiki/File:Portal_of_St._Andrew%27s_Church.jpg
- "St. Andrews Church, Toronto, Ontario (21850007711)" by Ken Lund, CC BY-SA 2.0, https://commons.wikimedia.org/wiki/File:St._Andrews_Church,_Toronto,_Ontario_(21850007711).jpg
- "St. Andrew's Presbyterian Church (32652118074)" by Jeff Hitchcock, CC BY 2.0, https://commons.wikimedia.org/wiki/File:St._Andrew%27s_Presbyterian_Church_(32652118074).jpg
- "Old and new" by Andrew Rivett, CC BY 2.0, https://commons.wikimedia.org/wiki/File:Old_and_new.jpg
- "Toronto, Canada (21267548715)" by Rick Ligthelm, CC BY 2.0, https://commons.wikimedia.org/wiki/File:Toronto,_Canada_(21267548715).jpg

Guesses: the tip of the north-west spire (29.1 m; the survey has 27.2), the spacing of the windows in the long walls, the chimneys beside the crossing, the east side and the garden.

## St. Patrick's, McCaul and St. Patrick Streets

Romanesque Revival by Arthur Holmes, 1908.

- "St. Patrick Church - Toronto, ON" by JFVoll, CC BY-SA 4.0, https://commons.wikimedia.org/wiki/File:St._Patrick_Church_-_Toronto,_ON.jpg
- "St. Patrick's Church - Toronto (from St. Patrick St.)" by Lacessori, CC BY-SA 4.0, https://commons.wikimedia.org/wiki/File:St._Patrick%27s_Church_-_Toronto_(from_St._Patrick_St.).jpg
- "St Patrick, Toronto" by SimonP, CC BY-SA 3.0, https://commons.wikimedia.org/wiki/File:St_Patrick,_Toronto.jpg

Guesses: the south side, the windows of the aisles, the place of the chimney, the passage to the priests' house.

## Our Lady of Mount Carmel, St. Patrick Street

Gothic brick church of 1869-70 with one tall spire.

- "Our Lady of Mount Carmel, Toronto (church building)" by Al12si, CC BY-SA 4.0, https://commons.wikimedia.org/wiki/File:Our_Lady_of_Mount_Carmel,_Toronto_(church_building).jpg
- "Our Lady of Mount Carmel, Toronto (parish centre and church building)" by Al12si, CC BY-SA 4.0, https://commons.wikimedia.org/wiki/File:Our_Lady_of_Mount_Carmel,_Toronto_(parish_centre_and_church_building).jpg
- "Our Lady of Mount Carmel, Toronto" by SimonP, CC BY-SA 3.0, https://commons.wikimedia.org/wiki/File:Our_Lady_of_Mount_Carmel,_Toronto.JPG

Guesses: the top of the tower's wall (33 m; the survey's edge lies at 39) and the tip (57.5 m and a cross; survey 59), the west end, the north side.

## St. George the Martyr, John and Stephanie Streets

Only the tower of 1844-45 is left of the church that burned on 13 February 1955; rectory, school house, cloister and the small church after the fire.

- Three photographs in the waymark WMHFWT (only looked at), https://www.waymarking.com/waymarks/WMHFWT

Guesses: the heights of the storeys, on which side of the tower the shield with the date hangs, the windows of rectory and school house.

## St. Stanislaus Kostka, Denison Avenue

Built 1879-80 as West Presbyterian Church by Gordon and Helliwell, Polish parish since 1911.

- One photograph and the history in "Toronto's architectural gems" by Doug Taylor, 5 March 2013 (only looked at), https://tayloronhistory.com/2013/03/05/

Guesses: both sides, the back, the length of the needle (tip about 29.3 m).

## St. Mary's, Bathurst Street at the end of Adelaide Street West

Gothic by Joseph Connolly, 1885-89, spire 1905.

- "TorontoStMarys" by JosephIWMolto, public domain, https://commons.wikimedia.org/wiki/File:TorontoStMarys.JPG
- "St Marys, Toronto" by SimonP, CC BY-SA 3.0, https://commons.wikimedia.org/wiki/File:St_Marys,_Toronto.jpg
- "Saint Mary's Church Toronto exterior" by Lacessori, CC BY-SA 4.0, https://commons.wikimedia.org/wiki/File:Saint_Mary%27s_Church_Toronto_exterior.jpg

Guesses: the north side (taken to be like the south side), transept windows, choir and the low buildings behind it; the garden is left out. Ridge of the nave 17.9 m after the photograph, the survey smooths it to 15.1.

## Toronto Chinese Baptist Church, Beverley Street

Date stone 1886.

- "Toronto Chinese Baptist Church Front 2025-05-19" by JK Liu, CC BY-SA 4.0, https://commons.wikimedia.org/wiki/File:Toronto_Chinese_Baptist_Church_Front_2025-05-19.jpg
- "Toronto Chinese Baptist Church Side 2025-05-19" by JK Liu, CC BY-SA 4.0, https://commons.wikimedia.org/wiki/File:Toronto_Chinese_Baptist_Church_Side_2025-05-19.jpg
- "Toronto Chinese Baptist Church, Toronto, Ontario, Canada" by Hilman Fathoni, CC BY 4.0, https://commons.wikimedia.org/wiki/File:Toronto_Chinese_Baptist_Church,_Toronto,_Ontario,_Canada.jpg

Guesses: the walls towards the neighbours and the back. The lettering over the porch and on the tower is left out.

## Holy Trinity Russian Orthodox Church, Henry Street

Built in 1922 by Benjamin Brown as the Beth Jacob synagogue (https://en.wikipedia.org/wiki/Benjamin_Brown_(architect)).

- "Holy Trinity Russian Orthodox Church (35383539311)" by Jeff Hitchcock, CC BY 2.0, https://commons.wikimedia.org/wiki/File:Holy_Trinity_Russian_Orthodox_Church_(35383539311).jpg
- "Holy Trinity Russian Orthodox Church (35383542561)" by Jeff Hitchcock, CC BY 2.0, https://commons.wikimedia.org/wiki/File:Holy_Trinity_Russian_Orthodox_Church_(35383542561).jpg

Guesses: side walls and back; the height of the dome, of which the survey shows only the circle. The mosaic in the gable is three plain figures of our own.

## Former Church of the Assumption, Bathurst Street

- "Former Assumption of the Blessed Virgin Mary Ukrainian Catholic Church (Toronto) - 2026 - 1" by Amakuha, CC BY 4.0, https://commons.wikimedia.org/wiki/File:Former_Assumption_of_the_Blessed_Virgin_Mary_Ukrainian_Catholic_Church_(Toronto)_-_2026_-_1.jpg

Guesses: the windows of the long walls and the back.

## Santa Cruz, Argyle Street

- "Santa Cruz Parish Church in Toronto (2021)" by Jeff Reuben, CC BY-SA 4.0, https://commons.wikimedia.org/wiki/File:Santa_Cruz_Parish_Church_in_Toronto_(2021).jpg

Guesses: the long sides, the block at the back; heights from the photograph (the survey is flat here).

## St. Agnes (Santa Inês), Dundas Street West at Grace Street

- "St. Agnes' Parish Toronto, December 5 2026" by Dillan Payne, CC BY-SA 4.0, https://commons.wikimedia.org/wiki/File:St._Agnes%27_Parish_Toronto,_December_5_2026.jpg

Guesses: the long sides, the east wall, the back; heights from the photograph (the survey is flat here).

## St. Matthias, Bellwoods Avenue

Built 1873 by Frank Darling (https://saintmatthiasbellwoods.ca/history/).

- "St Matthias Bellwoods" by SimonP, CC BY-SA 3.0, https://commons.wikimedia.org/wiki/File:St_Matthias_Bellwoods.jpg

Guesses: both long sides, choir and north wing (openings in the manner of the front), all heights within half a metre (the survey smooths the roof).

## Chinese Gospel Church, Dundas Street West

- A small photograph of November 2013 on the church's own page (only looked at), https://chinesegospelchurch.net/

Guesses: the wall along the side street behind its first few metres, the entrance, the back.

## First Baptist Church, Huron and D'Arcy Streets

Building of 1955.

- A photograph of the south-west corner on the congregation's own page (only looked at), https://www.fbctoronto.ca/

Guesses: the west front of the rear wing, the east and north sides, the lawn's edges.

## Without a photograph

For First Portuguese Evangelical, Ukrainian Baptist, St. Nicholas Ukrainian, Divinity of the Mother of God and Slavic Evangelical Baptist no openly licensed photograph was found; they keep the general house they had.

# Doors of landmarks

Doors that had been plain dark leaves now have a frame, hinges, a handle and what else belongs to them (`src/models/landmarks/door-kit.ts`). No photograph is used in the simulation; these were only looked at:

| What | Source |
| --- | --- |
| Old City Hall, side entrance: round arch over dark red panelled doors with a glazed fanlight, narrow round-headed windows between small columns beside it | [Arched doorway of the Old City Hall, Toronto, 19 July 2012](https://commons.wikimedia.org/wiki/File:Arched_doorway_of_the_Old_City_Hall,_Toronto,_19_July_2012.jpg), Carl Vanderwouden3, CC BY-SA 3.0 |
| St. James Cathedral: dark oak in pointed stone arches | [Cathedral Church St James Toronto entry](https://commons.wikimedia.org/wiki/File:Cathedral_Church_St_James_Toronto_entry.jpg), Oaktree b, CC BY-SA 4.0, and [2018 - The Cathedral Church of St. James - 05](https://commons.wikimedia.org/wiki/File:2018_-_The_Cathedral_Church_of_St._James_-_05.jpg), Oleg Yunakov, CC BY-SA 4.0 |

Guesses: the way in on Albert Street at the back of Old City Hall (doors like those at the sides), the strap hinges and the ring on the chapel doors of St. James, the glass doors under the porch of St. George the Martyr, and all doors for staff and deliveries (Fire Station 332, 299 Queen Street West, the corner of Queen and Spadina, St. Patrick, the school at Canoe Landing, the ticket houses of the Dufferin Gate, the signal huts in the rail corridor, the sheds of the railway park): ordinary Canadian steel or timber doors of the usual size.

# Rare encounters: credits

`public/assets/encounters/` (somebody who does push-ups on the square) and the scenes in `src/world/encounter*.ts` show types, not persons. No photo of anybody was used, for a texture or for measuring.

**Microsoft Rocketbox Avatar Library**, © 2020 Microsoft, https://github.com/microsoft/Microsoft-Rocketbox, MIT License (its text: see `people.md`).

| What | From |
| --- | --- |
| Head, trunk, arms and calves | avatar Sports_Male_01, clothes painted over as skin, broader shoulders |
| Shorts and boots | avatar Delivery_Male_01, the jeans cut off above the knee |
| Hat, belt, socks | modelled and painted by script (`tools/encounters/body.ts`) |
| Standing, walking | motion capture of the library |
| Push-ups, getting down and up, showing the arms, clapping, waving, bowing | keys set by script on the bones of the library's skeleton (`tools/encounters/moves.ts`) |

Everybody else in the scenes, the star, the premier and their guards too, has a body and the movements of the crowd, see `people.md`; the handshake is set by script (`src/world/limbs.ts`). The black and white SUV is painted with colours only: no crest, no name but the word POLICE.

Made with `bun tools/encounters/build.ts` (needs the library's files in `data/raw/people`, see `tools/people`), checked with `bun tools/encounters/check.ts` (the strong man), `escort.ts` (the star and the premier get out of a house, are greeted and driven away) and `begins.ts`; `places.ts` finds where there is room for the second scene.

# Street art, posters and banners

All pictures on public/textures/art.webp are drawn by code in `tools/art/`: wall paintings, names, tags, posters, stickers, neighbourhood banners and the letters of the PATH. They are made up for this city and copy no existing work. Names, bands and events are fictional; phone numbers are from the 555-01xx range reserved for fiction. The coloured PATH letters are an own simplified version.

## Typefaces

Besides the faces listed in signs.md these were used while drawing. All are under the SIL Open Font License 1.1 (https://openfontlicense.org), fetched from https://github.com/google/fonts, and not shipped.

| Family | Designer | Copyright | Source |
| --- | --- | --- | --- |
| Modak | Ek Type | Copyright (c) 2015 Ek Type (www.ektype.in) | https://github.com/google/fonts/tree/main/ofl/modak |
| Chango | Fontstage | Copyright (c) 2011 Fontstage (info@fontstage.com), with Reserved Font Name "Chango" | https://github.com/google/fonts/tree/main/ofl/chango |
| Titan One | Rodrigo Fuenzalida | Copyright (c) 2011 Rodrigo Fuenzalida (hello@rfuenzalida.com), with Reserved Font Name "Titan One" | https://github.com/google/fonts/tree/main/ofl/titanone |
| Bowlby One SC | Vernon Adams | Copyright (c) 2011, vernon adams (vern@newtypography.co.uk), with Reserved Font Names "Bowlby" | https://github.com/google/fonts/tree/main/ofl/bowlbyonesc |
| Rubik Mono One | Hubert and Fischer | Copyright 2015 The Rubik Project Authors (mail@hubertfischer.com) | https://github.com/google/fonts/tree/main/ofl/rubikmonoone |
| Bangers | Vernon Adams | Copyright 2010 The Bangers Project Authors (https://github.com/googlefonts/bangers) | https://github.com/google/fonts/tree/main/ofl/bangers |
| Sedgwick Ave Display | Pedro Vergani, Kevin Burke | Copyright 2017 The Sedgwick Ave Project Authors (https://github.com/googlefonts/sedgwickave) | https://github.com/google/fonts/tree/main/ofl/sedgwickavedisplay |
| Knewave | Tyler Finck | Copyright (c) 2011 by Tyler Finck (tylerfinck@gmail.com). All rights reserved. | https://github.com/google/fonts/tree/main/ofl/knewave |
| Protest Revolution | Octavio Pardo | Copyright 2020 The Protest Project Authors (https://github.com/octaviopardo/Protest) | https://github.com/google/fonts/tree/main/ofl/protestrevolution |
| Covered By Your Grace | Kimberly Geswein | Copyright (c) 2010, Kimberly Geswein (kimberlygeswein.com kimberlygeswein@gmail.com) | https://github.com/google/fonts/tree/main/ofl/coveredbyyourgrace |
| Reenie Beanie | James Grieshaber | Copyright (c) 2010 Typeco (james@typeco.com). All rights reserved. | https://github.com/google/fonts/tree/main/ofl/reeniebeanie |

# Flags

`bun tools/signs/flags.ts` paints `public/textures/flags.webp`. Where which flag flies comes from OpenStreetMap (`man_made=flagpole`, `flag:name`; © OpenStreetMap contributors, ODbL 1.0), read by `tools/data/flags.ts`.

## Drawings from Wikimedia Commons

All of them are marked there as public domain. They are scaled to one shape, and their colours are toned down to those of dyed cloth.

| Flag | File | Drawn by, as named there |
| --- | --- | --- |
| Alberta | https://commons.wikimedia.org/wiki/File:Flag_of_Alberta.svg | Kooma |
| British Columbia | https://commons.wikimedia.org/wiki/File:Flag_of_British_Columbia.svg | Kooma, Sshu94 |
| Canada | https://commons.wikimedia.org/wiki/File:Flag_of_Canada.svg | George F. G. Stanley (design), E Pluribus Anthony, Mzajac |
| Haudenosaunee Confederacy | https://commons.wikimedia.org/wiki/File:Flag_of_the_Iroquois_Confederacy.svg | Rick Hill, Harold Johnson, Tim Johnson (design) |
| Italy | https://commons.wikimedia.org/wiki/File:Flag_of_Italy.svg | see there |
| Manitoba | https://commons.wikimedia.org/wiki/File:Flag_of_Manitoba.svg | Kooma, Echando una mano |
| Métis Nation, blue | https://commons.wikimedia.org/wiki/File:Metis_Blue.svg | unknown Métis fighters (design) |
| New Brunswick | https://commons.wikimedia.org/wiki/File:Flag_of_New_Brunswick.svg | Dbenbenn, E Pluribus Anthony |
| Newfoundland and Labrador | https://commons.wikimedia.org/wiki/File:Flag_of_Newfoundland_and_Labrador.svg | Robert Crosbie, Kooma |
| Northwest Territories | https://commons.wikimedia.org/wiki/File:Flag_of_the_Northwest_Territories.svg | Kooma |
| Nova Scotia | https://commons.wikimedia.org/wiki/File:Flag_of_Nova_Scotia.svg | Kooma, FJDEACKB, Zscout370, Denelson83 |
| Nunavut | https://commons.wikimedia.org/wiki/File:Flag_of_Nunavut.svg | Andrew Qappik (design), Kooma |
| Ontario | https://commons.wikimedia.org/wiki/File:Flag_of_Ontario.svg | Kooma |
| Prince Edward Island | https://commons.wikimedia.org/wiki/File:Flag_of_Prince_Edward_Island.svg | E Pluribus Anthony |
| Québec | https://commons.wikimedia.org/wiki/File:Flag_of_Quebec.svg | René Chaloult (design), Krun |
| Saskatchewan | https://commons.wikimedia.org/wiki/File:Flag_of_Saskatchewan.svg | Kooma |
| Toronto | https://commons.wikimedia.org/wiki/File:Flag_of_Toronto,_Canada.svg | Renato De Santis (design), a3r0 |
| Yukon | https://commons.wikimedia.org/wiki/File:Flag_of_Yukon.svg | Kooma |

## Drawn for this project

France, Germany, Japan, the United Kingdom and the United States follow the official measures of these flags.

The Mississaugas of the Credit, the Huron-Wendat Nation and Inuit Tapiriit Kanatami have flags in front of City Hall whose artwork is not free. They are drawn anew and much simpler, with the right field, colours and order of things, and without the lettering; nothing was copied from the originals. Please replace them if one of the nations offers a drawing for use.

# Harbour credits

`public/data/harbour.png` (land cover) and `public/data/harbour.json` (shorelines, lanes, buildings, trees, lamps, docks, runways, buoys) are made by `bun tools/data/harbour.ts`.
They describe the Toronto Islands, Billy Bishop airport, the port lands, Ontario Place and the ground of the city around the modelled square.

## OpenStreetMap

| Used for | Resource | Source | Licence |
| --- | --- | --- | --- |
| Outlines of land and ponds, land use, lanes and their surfaces, building plans, heights and storeys, trees, street lamps, piers, moorings, buoys, runways, taxiways, aircraft stands | Toronto.osm.pbf, extract by BBBike | https://download.bbbike.org/osm/bbbike/Toronto/ | Open Database License 1.0 |

Author: OpenStreetMap contributors, https://www.openstreetmap.org/copyright. Licence text: https://opendatacommons.org/licenses/odbl/1-0/

> © OpenStreetMap contributors, available under the Open Database License.

Both files contain a substantial part of the OpenStreetMap data and are therefore offered under the same licence, the ODbL 1.0.

## Changes and additions

- Shapes were simplified, buildings that the city's own skyline (`horizon.json`) already has were left out, and heights that the map does not give were estimated from the kind and size of the building.
- The coast beyond the extract (Etobicoke to Burlington, the Bluffs to Oshawa) was sketched by hand from general knowledge and only serves as a distant line.
- Trees that are not on the map are scattered by land use, with a fixed seed; lamps are added along lanes that have none.
- The Cinesphere, the Ontario Place pods, the Gibraltar Point lighthouse, the airport tower, chimneys, beacons, the wind turbine, the big wheel, aircraft and boats are simple models written for this project. They carry no logos, names or liveries of real companies.

## The town around the modelled square

`public/data/town.bin` (buildings and streets between the edge of the square and about 6.5 km) is made by `bun tools/data/town.ts`, `public/data/ways.json` (railway lines and the elevated expressway there) by `bun tools/data/ways.ts`. The first leaves out what `buildings.json`, `horizon.json` and the harbour files already show, the second goes on where the roads and rails of `streets.json` end, so run them again after those have changed.

| Used for | Resource | Source | Licence |
| --- | --- | --- | --- |
| Outlines and heights of the buildings | 3DMassingShapefile_2025_WGS84.zip | https://open.toronto.ca/dataset/3d-massing/ | Open Government Licence – Toronto |
| Streets and their widths, railway lines, the expressway and its bridges, what a building is used for, garages | Toronto.osm.pbf, extract by BBBike | https://download.bbbike.org/osm/bbbike/Toronto/ | Open Database License 1.0 |

> Contains information licensed under the Open Government Licence – Toronto.
>
> © OpenStreetMap contributors, available under the Open Database License.

Both files contain a substantial part of the OpenStreetMap data and are therefore offered under the ODbL 1.0 as well.

Changes: every outline is replaced by a few rectangles, terraces are divided into single houses, and roof shapes, materials, colours, doors, shopfronts, porches, chimneys, parked cars and garden trees are made up with a fixed seed. Buildings that the square, the skyline or the harbour already show are left out.

## Midtown, Queen's Park and Mimico

The land around the other maps comes from the same tools and the same sources; how far each layer reaches is written in `src/shared/around.ts`. Differences:

- The shoreline is that of OpenStreetMap from Oakville to Ajax; only where Mimico itself stands at the lake it is the one of its own `streets.json`. Nothing but the ends beyond Oakville and Ajax is sketched by hand.
- The city's survey of its buildings ends at the city limits. West of Etobicoke Creek, in Mississauga, the houses are building outlines of OpenStreetMap (ODbL). Many carry no height there; it is then estimated from the kind and size of the building.
- The CN Tower, seen from these maps, is a simple shape in `src/render/water/works.ts`.

## Boats

`src/render/water/courses.ts` holds the courses of everything that sails on the lake.

| Used for | Resource | Source | Licence |
| --- | --- | --- | --- |
| Lines of the three island ferries and of the airport shuttle | Toronto.osm.pbf, extract by BBBike | https://download.bbbike.org/osm/bbbike/Toronto/ | Open Database License 1.0 |

> © OpenStreetMap contributors, available under the Open Database License.

Changes: the lines were simplified and moved so that boats keep clear of each other, of buoys and of the shore, and the timetable is made up. The courses of the water taxis, the tour boat, the schooner, the motor boats and the sailing boats are invented. All boats are models written for this project (`vessels.ts`, `craft.ts`), in the manner of the boats one sees there, without names or company logos.

## Queens Quay and the Spadina WaveDeck

The deck (`src/models/landmarks/wave-deck.ts`), the water below it (`src/shared/slips.ts`) and the granite of Queens Quay (`quaySetts` in `src/render/wgsl/road.wgsl`) are drawn for this project. Photographs and drawings were only looked at; nothing is copied from them.

| Used for | Resource | Source | Licence |
| --- | --- | --- | --- |
| Where the deck lies and how large it is | OpenStreetMap, way 683024654, © OpenStreetMap contributors | https://www.openstreetmap.org/way/683024654 | Open Database License 1.0 |
| Order of its beams, heights of two cross-sections, bench, wood, steel | ASLA 2009 Professional Awards, Spadina WaveDeck (West 8 and DTAH) | https://www.asla.org/2009awards/454.html | looked at only |
| Two colours of granite, width of the promenade, kerbs, how far the new street reaches | Waterfront Toronto, Queens Quay West | https://www.waterfrontoronto.ca/our-projects/queens-quay-west | looked at only |
| Weathered wood, posts at the edge | "Harbour Terrace, Toronto 2025" by Chicken4War | https://commons.wikimedia.org/wiki/File:Harbour_Terrace,_Toronto_2025.jpg | CC BY-SA 4.0, looked at only |
| Pattern of the paving | "Looking south out the window of a Flexity, on Queen's Quay, on route 509, 2016 07 01" (10) and (12) to (25) by OldYorkGuy | https://commons.wikimedia.org/wiki/File:Looking_south_out_the_window_of_a_Flexity,_on_Queen%27s_Quay,_on_route_509,_2016_07_01_(20).JPG_-_panoramio.jpg | CC BY-SA 3.0, looked at only |

Guesses: the wave between the two published cross-sections is read from photographs, and so are the size of a stone (about 15 by 10 cm), the size of a leaf (about 5 m) and the width of its outline (about 35 cm). Where each leaf lies and which way it points is made up with a fixed seed.

## Harbour Terrace and the trail on Queens Quay

The house at 401 Queens Quay West (`src/models/landmarks/harbour-terrace.ts`), the bench `quay_bench` (`src/models/props/waterfront.ts`), the two lines in the middle of the trail and the round beds of its trees (`src/world/ground.ts`, `src/render/wgsl/marks.wgsl`) are drawn for this project. Photographs were only looked at; nothing is copied from them.

| Used for | Resource | Source | Licence |
| --- | --- | --- | --- |
| Outline of the house, where the trail runs | OpenStreetMap, way 35980714, © OpenStreetMap contributors | https://www.openstreetmap.org/way/35980714 | Open Database License 1.0 |
| Heights of its two parts (18.75 and 24.86 m) | 3D Massing | https://open.toronto.ca/dataset/3d-massing/ | Open Government Licence – Toronto |
| Architect and year | Toronto Society of Architects, Harbour Terrace | https://torontosocietyofarchitects.ca/buildings/harbour-terrace/ | looked at only |
| Order of windows and balconies of the west front, saw teeth of the roof | "Harbour Terrace, Toronto 2025" by Chicken4War | https://commons.wikimedia.org/wiki/File:Harbour_Terrace,_Toronto_2025.jpg | CC BY-SA 4.0, looked at only |
| The same front from the south-west | "Toronto, November 13, 2023 - 025" by Another Believer | https://commons.wikimedia.org/wiki/File:Toronto,_November_13,_2023_-_025.jpg | CC BY-SA 4.0, looked at only |
| Green and blue line, bench, round beds of the trees | "Exploring Queen's Quay, 2016 07 03 (5)" by OldYorkGuy | https://commons.wikimedia.org/wiki/File:Exploring_Queen%27s_Quay,_2016_07_03_(5).JPG_-_panoramio.jpg | CC BY-SA 3.0, looked at only |

Guesses: the south and east fronts of the house follow the order of the west front, the windows of its street front are known only from the pavement, and which rooms are lit and what stands in them, on the ground floor too, is made up with a fixed seed. The lines (11 cm, 6 cm apart) and the beds (1.8 m) are estimated against a bicycle wheel in the photograph. Trees which the City's list puts on the asphalt or on the kerb of the tracks were moved into the paved strip between them, by 2.5 m at most.

# Credits: interface and sound

## Typefaces

Both are licensed under the SIL Open Font License 1.1 (https://openfontlicense.org) and inlined in `src/ui/fonts.ts`.

| Used for | Typeface | Copyright | Source |
| --- | --- | --- | --- |
| Street names, text and figures (`TO Sign`) | Overpass, variable weight 400-800 | 2021 The Overpass Project Authors | https://github.com/RedHatOfficial/Overpass |
| Capitals on strips and headings (`TO Wall`) | Jost, weight 600 | 2020 The Jost Project Authors | https://github.com/indestructible-type |

Changes: subset to Latin (Jost to capitals, figures and punctuation), overlapping outlines merged, vertical metrics rewritten so that capitals sit in the middle of the line, families renamed.

## Map

Drawn at run time from `public/data/streets.json`, `buildings.json` and `parks.json` (names and coarse outlines of parks and squares, `tools/data/parks.ts`). The interface shows their attribution on the start screen, on the map (M), in the list of controls (?) and under the text of the page that appears when the city cannot be shown, whenever that page has the map beside it:

- Map data © OpenStreetMap contributors, Open Database License (https://www.openstreetmap.org/copyright).
- Contains information licensed under the Open Government Licence - Toronto (https://open.toronto.ca/open-data-license/).

## Made for this project

- Icons, dial, street blade, sun strip, map drawing, the paper view in the window of the start screen and the word TORONTO on it: original vector work in `src/ui/`. The letters of the word are outlines of Jost (see above). No logos and no third-party icon set.
- Sound: every sound is computed in `src/audio/bake.ts` and mixed with Web Audio. No recordings or samples are used or downloaded.

# Kensington Market

Colours, heights and roofs of the houses, what the shops put out on the pavement, awnings, painted posts, blue blocks and the labyrinth follow photographs, looked at one by one. None of them is part of this project, nothing was measured or copied from them.

The wall paintings on public/textures/market.webp are drawn by tools/art/market.ts. They are made up for this city, show no real person and copy no existing work; real paintings in the market are the work of their artists and are not shown.

| Photograph (Wikimedia Commons) | By | Licence |
| --- | --- | --- |
| [Augusta Avenue at Nassau Street in Kensington Market, September 2 2026 (01).jpg](https://commons.wikimedia.org/wiki/File:Augusta_Avenue_at_Nassau_Street_in_Kensington_Market%2C_September_2_2026_%2801%29.jpg) | Dillan Payne | CC BY-SA 4.0 |
| [Augusta Avenue at Nassau Street in Kensington Market, September 2 2026 (02).jpg](https://commons.wikimedia.org/wiki/File:Augusta_Avenue_at_Nassau_Street_in_Kensington_Market%2C_September_2_2026_%2802%29.jpg) | Dillan Payne | CC BY-SA 4.0 |
| [Augusta Avenue in Kensington Market, October 12 2026 (03).jpg](https://commons.wikimedia.org/wiki/File:Augusta_Avenue_in_Kensington_Market%2C_October_12_2026_%2803%29.jpg) | Dillan Payne | CC BY-SA 4.0 |
| [Augusta Avenue, Toronto 2026.jpg](https://commons.wikimedia.org/wiki/File:Augusta_Avenue%2C_Toronto_2026.jpg) | Chicken4War | CC BY-SA 4.0 |
| [Augusta Avenue looking southwest, Toronto 2026.jpg](https://commons.wikimedia.org/wiki/File:Augusta_Avenue_looking_southwest%2C_Toronto_2026.jpg) | Chicken4War | CC BY-SA 4.0 |
| [Cars on Augusta Avenue, Toronto 2026.jpg](https://commons.wikimedia.org/wiki/File:Cars_on_Augusta_Avenue%2C_Toronto_2026.jpg) | Chicken4War | CC BY-SA 4.0 |
| [On Augusta Avenue looking southeast, Toronto 2026.jpg](https://commons.wikimedia.org/wiki/File:On_Augusta_Avenue_looking_southeast%2C_Toronto_2026.jpg) | Chicken4War | CC BY-SA 4.0 |
| [Augusta Avenue in Kensington Market, October 11 2025.jpg](https://commons.wikimedia.org/wiki/File:Augusta_Avenue_in_Kensington_Market%2C_October_11_2025.jpg) | Dillan Payne | CC BY-SA 4.0 |
| [Kensington Market in Toronto, June 24 2026 (17).jpg](https://commons.wikimedia.org/wiki/File:Kensington_Market_in_Toronto%2C_June_24_2026_%2817%29.jpg) | Dillan Payne | CC BY-SA 4.0 |
| [Baldwin Street in Kensington Market, October 12 2026 (04).jpg](https://commons.wikimedia.org/wiki/File:Baldwin_Street_in_Kensington_Market%2C_October_12_2026_%2804%29.jpg) | Dillan Payne | CC BY-SA 4.0 |
| [Baldwin Street in Kensington Market, October 12 2026 (05).jpg](https://commons.wikimedia.org/wiki/File:Baldwin_Street_in_Kensington_Market%2C_October_12_2026_%2805%29.jpg) | Dillan Payne | CC BY-SA 4.0 |
| [Baldwin Street in Kensington Market, September 2 2026 (06).jpg](https://commons.wikimedia.org/wiki/File:Baldwin_Street_in_Kensington_Market%2C_September_2_2026_%2806%29.jpg) | Dillan Payne | CC BY-SA 4.0 |
| [Baldwin Street at Kensington Avenue in Kensington Market, September 2 2026.jpg](https://commons.wikimedia.org/wiki/File:Baldwin_Street_at_Kensington_Avenue_in_Kensington_Market%2C_September_2_2026.jpg) | Dillan Payne | CC BY-SA 4.0 |
| [Baldwin Street looking west, Toronto 2026.jpg](https://commons.wikimedia.org/wiki/File:Baldwin_Street_looking_west%2C_Toronto_2026.jpg) | Chicken4War | CC BY-SA 4.0 |
| [Baldwin Street looking east, Toronto 2026.jpg](https://commons.wikimedia.org/wiki/File:Baldwin_Street_looking_east%2C_Toronto_2026.jpg) | Chicken4War | CC BY-SA 4.0 |
| [House of Moses in Kensington Market, October 12 2026.jpg](https://commons.wikimedia.org/wiki/File:House_of_Moses_in_Kensington_Market%2C_October_12_2026.jpg) | Dillan Payne | CC BY-SA 4.0 |
| [Kensington Market in Toronto, June 24 2026 (09).jpg](https://commons.wikimedia.org/wiki/File:Kensington_Market_in_Toronto%2C_June_24_2026_%2809%29.jpg) | Dillan Payne | CC BY-SA 4.0 |
| [Kensington Avenue in Toronto, October 12 2026 (02).jpg](https://commons.wikimedia.org/wiki/File:Kensington_Avenue_in_Toronto%2C_October_12_2026_%2802%29.jpg) | Dillan Payne | CC BY-SA 4.0 |
| [Kensington Avenue in Toronto, September 2 2026 (04).jpg](https://commons.wikimedia.org/wiki/File:Kensington_Avenue_in_Toronto%2C_September_2_2026_%2804%29.jpg) | Dillan Payne | CC BY-SA 4.0 |
| [Kensington Avenue looking northwest, Toronto 2026.jpg](https://commons.wikimedia.org/wiki/File:Kensington_Avenue_looking_northwest%2C_Toronto_2026.jpg) | Chicken4War | CC BY-SA 4.0 |
| [Kensington Avenue and St. Andrew Street, Toronto 2026.jpg](https://commons.wikimedia.org/wiki/File:Kensington_Avenue_and_St._Andrew_Street%2C_Toronto_2026.jpg) | Chicken4War | CC BY-SA 4.0 |
| [Kensington Market in Toronto, June 24 2026 (05).jpg](https://commons.wikimedia.org/wiki/File:Kensington_Market_in_Toronto%2C_June_24_2026_%2805%29.jpg) | Dillan Payne | CC BY-SA 4.0 |
| [Carlos' House of Spice, Kensington Market 2026.jpg](https://commons.wikimedia.org/wiki/File:Carlos%27_House_of_Spice%2C_Kensington_Market_2026.jpg) | Chicken4War | CC BY-SA 4.0 |
| [Buildings in Kensington Market, Toronto 2026.jpg](https://commons.wikimedia.org/wiki/File:Buildings_in_Kensington_Market%2C_Toronto_2026.jpg) | Chicken4War | CC BY-SA 4.0 |
| ["Kensington" sign in Kensington Market, Toronto.jpg](https://commons.wikimedia.org/wiki/File:%22Kensington%22_sign_in_Kensington_Market%2C_Toronto.jpg) | Subhashish Panigrahi | CC BY-SA 2.0 |
| [Kensington Market ramble 2023-11-09 - 01.jpg](https://commons.wikimedia.org/wiki/File:Kensington_Market_ramble_2023-11-09_-_01.jpg) | Joe Mabel | CC BY-SA 4.0 |
| [Kensington Market ramble 2023-11-09 - 02.jpg](https://commons.wikimedia.org/wiki/File:Kensington_Market_ramble_2023-11-09_-_02.jpg) | Joe Mabel | CC BY-SA 4.0 |
| [Kensington Market ramble 2023-11-09 - 07.jpg](https://commons.wikimedia.org/wiki/File:Kensington_Market_ramble_2023-11-09_-_07.jpg) | Joe Mabel | CC BY-SA 4.0 |
| [Kensington Market ramble 2023-11-09 - 08.jpg](https://commons.wikimedia.org/wiki/File:Kensington_Market_ramble_2023-11-09_-_08.jpg) | Joe Mabel | CC BY-SA 4.0 |
| [Kensington Market ramble 2023-11-09 - 09.jpg](https://commons.wikimedia.org/wiki/File:Kensington_Market_ramble_2023-11-09_-_09.jpg) | Joe Mabel | CC BY-SA 4.0 |
| [Kensington Market ramble 2023-11-09 - 10.jpg](https://commons.wikimedia.org/wiki/File:Kensington_Market_ramble_2023-11-09_-_10.jpg) | Joe Mabel | CC BY-SA 4.0 |
| [Kensington Market ramble 2023-11-09 - 11.jpg](https://commons.wikimedia.org/wiki/File:Kensington_Market_ramble_2023-11-09_-_11.jpg) | Joe Mabel | CC BY-SA 4.0 |
| [Kensington Market ramble 2023-11-09 - 12.jpg](https://commons.wikimedia.org/wiki/File:Kensington_Market_ramble_2023-11-09_-_12.jpg) | Joe Mabel | CC BY-SA 4.0 |
| [Kensington Market ramble 2023-11-09 - 13.jpg](https://commons.wikimedia.org/wiki/File:Kensington_Market_ramble_2023-11-09_-_13.jpg) | Joe Mabel | CC BY-SA 4.0 |
| [Kensington Market ramble 2023-11-09 - 16.jpg](https://commons.wikimedia.org/wiki/File:Kensington_Market_ramble_2023-11-09_-_16.jpg) | Joe Mabel | CC BY-SA 4.0 |
| [Kensington Market ramble 2023-11-09 - 17.jpg](https://commons.wikimedia.org/wiki/File:Kensington_Market_ramble_2023-11-09_-_17.jpg) | Joe Mabel | CC BY-SA 4.0 |
| [Kensington Market ramble 2023-11-09 - 18.jpg](https://commons.wikimedia.org/wiki/File:Kensington_Market_ramble_2023-11-09_-_18.jpg) | Joe Mabel | CC BY-SA 4.0 |
| [Kensington Market ramble 2023-11-09 - 32.jpg](https://commons.wikimedia.org/wiki/File:Kensington_Market_ramble_2023-11-09_-_32.jpg) | Joe Mabel | CC BY-SA 4.0 |
| [Kensington Market ramble 2023-11-09 - 35.jpg](https://commons.wikimedia.org/wiki/File:Kensington_Market_ramble_2023-11-09_-_35.jpg) | Joe Mabel | CC BY-SA 4.0 |
| [Kensington Market ramble 2023-11-09 - 40.jpg](https://commons.wikimedia.org/wiki/File:Kensington_Market_ramble_2023-11-09_-_40.jpg) | Joe Mabel | CC BY-SA 4.0 |
| [Kensington Market ramble 2023-11-09 - 42.jpg](https://commons.wikimedia.org/wiki/File:Kensington_Market_ramble_2023-11-09_-_42.jpg) | Joe Mabel | CC BY-SA 4.0 |
| [Anshei Minsk Synagogue, Toronto 01.jpg](https://commons.wikimedia.org/wiki/File:Anshei_Minsk_Synagogue%2C_Toronto_01.jpg) | Joe Mabel | CC BY-SA 4.0 |
| [Kiever Synagogue, Toronto 01.jpg](https://commons.wikimedia.org/wiki/File:Kiever_Synagogue%2C_Toronto_01.jpg) | Joe Mabel | CC BY-SA 4.0 |
| [Augusta Avenue in Toronto, December 5 2026.jpg](https://commons.wikimedia.org/wiki/File:Augusta_Avenue_in_Toronto%2C_December_5_2026.jpg) | Dillan Payne | CC BY-SA 4.0 |
| [Kensington Market Toronto August 2017 02.jpg](https://commons.wikimedia.org/wiki/File:Kensington_Market_Toronto_August_2017_02.jpg) | Arild Vågen | CC BY-SA 4.0 |
| [Kensington Market Toronto August 2017 01.jpg](https://commons.wikimedia.org/wiki/File:Kensington_Market_Toronto_August_2017_01.jpg) | Arild Vågen | CC BY-SA 4.0 |
| [Belleview Denison Sq 2023 jeh.jpg](https://commons.wikimedia.org/wiki/File:Belleview_Denison_Sq_2023_jeh.jpg) | Jim.henderson | CC BY 4.0 |
| [Brewery.jpg](https://commons.wikimedia.org/wiki/File:Brewery.jpg) | LingLass | CC0 |
| [Cheese store in Toronto.jpg](https://commons.wikimedia.org/wiki/File:Cheese_store_in_Toronto.jpg) | LingLass | CC0 |
| [The streets of Toronto (54585413047).jpg](https://commons.wikimedia.org/wiki/File:The_streets_of_Toronto_%2854585413047%29.jpg) | Daniel from Glasgow, United Kingdom | CC BY 2.0 |
| [Kiever Synagogue, Toronto.JPG](https://commons.wikimedia.org/wiki/File:Kiever_Synagogue%2C_Toronto.JPG) | SimonP | CC BY-SA 3.0 |
| [KensingtonMarket MinskCongregation.jpg](https://commons.wikimedia.org/wiki/File:KensingtonMarket_MinskCongregation.jpg) | Zlerman | CC BY-SA 3.0 |
| [Al Waxman bronze in Kensington.jpg](https://commons.wikimedia.org/wiki/File:Al_Waxman_bronze_in_Kensington.jpg) | Dhodges (English Wikipedia) | CC BY-SA 3.0 |

# Credits for the lie of the land

`public/data/rise.json` (and the same file in the folder of every other map) holds the height of the ground, one number every 160 m. It is made by `bun tools/data/rise.ts`. `public/data/land.json` holds the same ground in more detail for downtown, one number every 20 m (`tools/data/land.ts`), `public/data/landphone.json` the same in larger squares for phones, and `src/shared/rail-heights.ts` the height of the railway (`tools/data/rail-heights.ts`); both are used only when the new land is switched on.

| Used for | Resource | Source | Licence |
| --- | --- | --- | --- |
| Height of the bare ground | High Resolution Digital Elevation Model Mosaic (HRDEM Mosaic), terrain model from laser scans of 2023 and 2024 | Natural Resources Canada, https://open.canada.ca/data/dataset/0fe65119-e96e-4a57-8bfe-9d9245fba06b | Open Government Licence – Canada |

> Contains information licensed under the Open Government Licence – Canada, https://open.canada.ca/en/open-government-licence-canada.

## Changes

- Every number is the height of a plane laid through the ground within 130 m; building pits, cuttings and embankments are left out of it, because the city has models of its own for them.
- The zero is the promenade along the harbour, 76.6 m above the sea. The lake lies level, and so does whatever stands within 160 m of it.
- Slopes are limited to 3 in 100. In a few places, such as the bluff of Fort York and the ravines of Midtown, the real ground is steeper.

In `land.json`:

- The heights are fitted to the streets. What lies on railways, below bridges and below houses is left out, and the ground below smaller churches and halls is as level as the streets beside it allow. Large buildings stand level above their doors: `level` holds their outlines (from the map data) and one height for each, the middle between the highest and the lowest ground along their walls.
- Where the survey shows the railway instead of the street below it (King, Queen and Dufferin Street), the street runs straight from one mouth of the underpass to the other, low enough for a streetcar. The ends of the Bathurst Street bridge and of Garrison Crossing lie high enough for a train to pass. These heights are assumed, not measured.
- The zero is 76.1 m above the sea.
- Canoe Landing Park and the campus beside it stand on terraces of their own (`src/shared/canoe-ground.ts`), read off the same survey at 1 m. The heights of the parapets are guesses.
- The railway follows the tracks as measured, smoothed. Below the bridges of Strachan Avenue and Dufferin Street its southern line lies a little lower than measured, 6 m below the street.

# Landmark credits

The models in `src/models/landmarks/` are built by code written for this project. They contain no downloaded meshes, pictures, logos or typefaces; the lettering is drawn by the code. The surface textures are credited in `textures.md`.

## Shapes, sizes and positions

| Used for | Resource | Source | Licence |
| --- | --- | --- | --- |
| Heights, roof shapes and plan sections that the models were measured from | City of Toronto, 3D Massing | https://open.toronto.ca/dataset/3d-massing/ | Open Government Licence – Toronto |
| Outlines, positions and names | OpenStreetMap, extract by BBBike | https://download.bbbike.org/osm/bbbike/Toronto/ | Open Database License 1.0 |

> Contains information licensed under the Open Government Licence – Toronto.

> © OpenStreetMap contributors, available under the Open Database License.

Licence texts: https://open.toronto.ca/open-data-license/ and https://opendatacommons.org/licenses/odbl/1-0/

## Looked at, not included

These were used only to check proportions, colours and dates. Nothing from them is part of the project.

- City of Toronto aerial photographs, for roofs and paving
- Photographs of the buildings on Wikimedia Commons, https://commons.wikimedia.org
- https://en.wikipedia.org/wiki/CN_Tower
- https://structurae.net/fr/ouvrages/rogers-centre
- https://www.mlb.com/bluejays/ballpark/information/history
- https://www.canadianconsultingengineer.com/features/the-skydomes-birth
- https://en.wikipedia.org/wiki/Puente_de_Luz and https://urbantoronto.ca/database/projects/cityplace-puente-de-luz-bridge (length of the span and of the ramps)
- City of Toronto, University Avenue Cultural Heritage Landscape Study, by Common Bond Collective, 2025, [volume A](https://www.toronto.ca/wp-content/uploads/2025/12/8bde-planning-study-university-avenue-cultural-heritage-landscape-study-volume-a.pdf) and [volume B](https://www.toronto.ca/wp-content/uploads/2025/12/9329-planning-study-university-avenue-cultural-heritage-landscape-study-volume-b.pdf) (which planters stand on the islands of the avenue and how high their walls are; their outlines come from OpenStreetMap)

Petrol stations (shape, colours, arrangement of the pumps):

- PascalHD, "Shell Gas Station at Spadina and Wellington in Toronto, June 24 2026", CC BY-SA 4.0, https://commons.wikimedia.org/wiki/File:Shell_Gas_Station_at_Spadina_and_Wellington_in_Toronto,_June_24_2026.jpg
- PascalHD, "Petro-Canada Gas Station at Queen and Walnut in Toronto, August 26 2026", CC BY-SA 4.0, https://commons.wikimedia.org/wiki/File:Petro-Canada_Gas_Station_at_Queen_and_Walnut_in_Toronto,_August_26_2026.jpg
- GTD Aquitaine, "Petro-Canada Station Toronto", public domain, https://commons.wikimedia.org/wiki/File:Petro-Canada_Station_Toronto.jpg
- Dillan Payne (PascalHD), CC BY-SA 4.0: "7-Eleven - 883 Dundas Street West in Toronto, December 5 2026", https://commons.wikimedia.org/wiki/File:7-Eleven_-_883_Dundas_Street_West_in_Toronto,_December_5_2026.jpg, and "Dundas Street West at Claremont Street in Toronto, December 5 2026 (02)", https://commons.wikimedia.org/wiki/File:Dundas_Street_West_at_Claremont_Street_in_Toronto,_December_5_2026_(02).jpg (island, beam, price sign and shop of the Esso station there)
- Dillan Payne (PascalHD), "ESSO Gas Station at Victoria Park and Danforth, August 6 2026", CC BY-SA 4.0, https://commons.wikimedia.org/wiki/File:ESSO_Gas_Station_at_Victoria_Park_and_Danforth,_August_6_2026.jpg (how Esso stations look today: edge of the roof, pumps, columns; the one at Lake Shore Boulevard has no free photograph and follows it)
- Street photographs of KartaView contributors, CC BY-SA 4.0, https://kartaview.org, numbers 111438541, 75897873, 170071965, 136774603, 173963053, 187513021, 35620209, 4905733, 88084277, 130092339, 4529386
- Princes' Gates, on Wikimedia Commons; only looked at, for shapes, proportions and colours:
  - Thomas1313, CC BY-SA 4.0: ["2020-09-12 Princes Gates 001"](https://commons.wikimedia.org/wiki/File:2020-09-12_Princes_Gates_001.jpg), ["2020-09-12 Princes Gates 003"](https://commons.wikimedia.org/wiki/File:2020-09-12_Princes_Gates_003.jpg), ["2020-09-12 Princes Gates 004"](https://commons.wikimedia.org/wiki/File:2020-09-12_Princes_Gates_004.jpg), ["2020-09-12 Princes Gates 005"](https://commons.wikimedia.org/wiki/File:2020-09-12_Princes_Gates_005.jpg), ["2020-09-12 Princes Gates 006"](https://commons.wikimedia.org/wiki/File:2020-09-12_Princes_Gates_006.jpg), ["2020-09-12 Princes Gates 007"](https://commons.wikimedia.org/wiki/File:2020-09-12_Princes_Gates_007.jpg), ["2020-09-12 Princes Gates 008"](https://commons.wikimedia.org/wiki/File:2020-09-12_Princes_Gates_008.jpg), ["2020-09-12 Princes Gates 009"](https://commons.wikimedia.org/wiki/File:2020-09-12_Princes_Gates_009.jpg), ["2020-09-12 Princes Gates 002"](https://commons.wikimedia.org/wiki/File:2020-09-12_Princes_Gates_002.jpg), ["2020-09-12 Princes Gates 010"](https://commons.wikimedia.org/wiki/File:2020-09-12_Princes_Gates_010.jpg)
  - Mikerussell at English Wikipedia, CC BY-SA 3.0: ["CNEPrincessGatesnight"](https://commons.wikimedia.org/wiki/File:CNEPrincessGatesnight.jpg)
  - Raysonho @ Open Grid Scheduler / Grid Engine, CC0: ["ExhibitionPlacePrincesGates10"](https://commons.wikimedia.org/wiki/File:ExhibitionPlacePrincesGates10.jpg), ["ExhibitionPlacePrincesGates13"](https://commons.wikimedia.org/wiki/File:ExhibitionPlacePrincesGates13.jpg), ["ExhibitionPlacePrincesGates3"](https://commons.wikimedia.org/wiki/File:ExhibitionPlacePrincesGates3.jpg), ["ExhibitionPlacePrincesGates6"](https://commons.wikimedia.org/wiki/File:ExhibitionPlacePrincesGates6.jpg), ["ExhibitionPlacePrincesGates7"](https://commons.wikimedia.org/wiki/File:ExhibitionPlacePrincesGates7.jpg), ["ExhibitionPlacePrincesGates17"](https://commons.wikimedia.org/wiki/File:ExhibitionPlacePrincesGates17.jpg), ["ExhibitionPlacePrincesGates4"](https://commons.wikimedia.org/wiki/File:ExhibitionPlacePrincesGates4.jpg), ["ExhibitionPlacePrincesGates5"](https://commons.wikimedia.org/wiki/File:ExhibitionPlacePrincesGates5.jpg), ["ExhibitionPlacePrincesGates8"](https://commons.wikimedia.org/wiki/File:ExhibitionPlacePrincesGates8.jpg), ["ExhibitionPlacePrincesGates9"](https://commons.wikimedia.org/wiki/File:ExhibitionPlacePrincesGates9.jpg), ["ExhibitionPlacePrincesGates2"](https://commons.wikimedia.org/wiki/File:ExhibitionPlacePrincesGates2.jpg), ["ExhibitionPlacePrincesGates16"](https://commons.wikimedia.org/wiki/File:ExhibitionPlacePrincesGates16.jpg)
  - Chicken4War, CC BY-SA 4.0: ["Exhibition Place gates from the CNE, 2026"](https://commons.wikimedia.org/wiki/File:Exhibition_Place_gates_from_the_CNE,_2026.jpg)
  - Grishaplantman, CC BY-SA 4.0: ["Prince's Gates triumphal arch morning"](https://commons.wikimedia.org/wiki/File:Prince%27s_Gates_triumphal_arch_morning.jpg), ["Princes Gates in morning light Toronto Ontario- August 2026"](https://commons.wikimedia.org/wiki/File:Princes_Gates_in_morning_light_Toronto_Ontario-_August_2026.jpg)
  - paul bica from toronto, canada, CC BY 2.0: ["Princes Gate at night"](https://commons.wikimedia.org/wiki/File:Princes_Gate_at_night.jpg)
  - Pringle &amp; Booth, Public domain: ["Princes gates model 1926"](https://commons.wikimedia.org/wiki/File:Princes_gates_model_1926.jpg)
  - Anthony Easton from Montreal, canada, CC BY 2.0: ["Angel, Prince's Gates (2775056825)"](https://commons.wikimedia.org/wiki/File:Angel,_Prince%27s_Gates_%282775056825%29.jpg)
  - Dennis G. Jarvis, CC BY-SA 2.0: ["DSC00448 - Princes' Gate to the CNE (7614902370)"](https://commons.wikimedia.org/wiki/File:DSC00448_-_Princes%27_Gate_to_the_CNE_%287614902370%29.jpg)
  - Fabian Roudra Baroi, CC BY-SA 4.0: ["Gate of Exhibition place from back side 01"](https://commons.wikimedia.org/wiki/File:Gate_of_Exhibition_place_from_back_side_01.jpg), ["Gate of Exhibition place from back side 05"](https://commons.wikimedia.org/wiki/File:Gate_of_Exhibition_place_from_back_side_05.jpg), ["Gate of Exhibition place from back side 06"](https://commons.wikimedia.org/wiki/File:Gate_of_Exhibition_place_from_back_side_06.jpg), ["Gate of Exhibition place from back side 04"](https://commons.wikimedia.org/wiki/File:Gate_of_Exhibition_place_from_back_side_04.jpg)
  - hobvias sudoneighm, CC BY-SA 2.0: ["Leering"](https://commons.wikimedia.org/wiki/File:Leering.jpg)
  - Steve Harris from Toronto, Canada, CC BY 2.0: ["Toronto Princes Gate 2010"](https://commons.wikimedia.org/wiki/File:Toronto_Princes_Gate_2010.jpg)
  - aka Tman from Guelph.........Ontario, CANADA, CC BY 2.0: ["Winged (3553296604)"](https://commons.wikimedia.org/wiki/File:Winged_%283553296604%29.jpg)
  - Laslovarga, CC BY-SA 4.0: ["Exhibition Centre, Toronto-Laslovarga (8)"](https://commons.wikimedia.org/wiki/File:Exhibition_Centre,_Toronto-Laslovarga_%288%29.JPG), ["Exhibition Centre, Toronto-Laslovarga (10)"](https://commons.wikimedia.org/wiki/File:Exhibition_Centre,_Toronto-Laslovarga_%2810%29.JPG), ["Exhibition Centre, Toronto-Laslovarga"](https://commons.wikimedia.org/wiki/File:Exhibition_Centre,_Toronto-Laslovarga.JPG)
  - 松林 Ｌ, CC BY 2.0: ["Princes' Gates decorated for 2008 CNE"](https://commons.wikimedia.org/wiki/File:Princes%27_Gates_decorated_for_2008_CNE.jpg)
  - Steve Harris from Toronto, Canada, CC BY-SA 2.0: ["CNE Gateway (2491361738)"](https://commons.wikimedia.org/wiki/File:CNE_Gateway_%282491361738%29.jpg)
  - Grishaplantman, CC0: ["Triumphal Arch before opening of Canadian National Exhibition 2026"](https://commons.wikimedia.org/wiki/File:Triumphal_Arch_before_opening_of_Canadian_National_Exhibition_2026.jpg)
  - Captmondo, CC BY-SA 3.0: ["PrincesGates CNE-Grounds Aug20-03"](https://commons.wikimedia.org/wiki/File:PrincesGates_CNE-Grounds_Aug20-03.jpg)
  - Reading Tom from Reading, UK, CC BY 2.0: ["Canadian National Exhibition Grounds (2935996400)"](https://commons.wikimedia.org/wiki/File:Canadian_National_Exhibition_Grounds_%282935996400%29.jpg)
  - , CC BY-SA 3.0: ["Winged Victory Princes' Gates - CNE Grounds, Toronto (September 1 2005)"](https://commons.wikimedia.org/wiki/File:Winged_Victory_Princes%27_Gates_-_CNE_Grounds,_Toronto_%28September_1_2005%29.jpg)
- Shrine Peace Memorial and Princess Margaret Fountain, on Wikimedia Commons; only looked at, for shapes, proportions and colours:
  - Nadiatalent, CC BY-SA 4.0: ["Peace Memorial and turbine"](https://commons.wikimedia.org/wiki/File:Peace_Memorial_and_turbine.jpg)
  - author named on the page, CC BY-SA 3.0: ["Shrine Peace Memorial - CNE Grounds, Toronto (September 1 2005)"](https://commons.wikimedia.org/wiki/File:Shrine_Peace_Memorial_-_CNE_Grounds,_Toronto_%28September_1_2005%29.jpg)
  - Toronto Star photographer, Public domain: ["Shriners Peace Memorial Unveiling"](https://commons.wikimedia.org/wiki/File:Shriners_Peace_Memorial_Unveiling.jpg)
  - Another Believer, CC BY-SA 4.0: ["Toronto, November 13, 2023 - 078"](https://commons.wikimedia.org/wiki/File:Toronto,_November_13,_2023_-_078.jpg), ["Toronto, November 13, 2023 - 080"](https://commons.wikimedia.org/wiki/File:Toronto,_November_13,_2023_-_080.jpg), ["Toronto, November 13, 2023 - 081"](https://commons.wikimedia.org/wiki/File:Toronto,_November_13,_2023_-_081.jpg)
  - Hayden Petrie, CC BY 2.0: ["Shrine Peace Memorial April 2012"](https://commons.wikimedia.org/wiki/File:Shrine_Peace_Memorial_April_2012.jpg)
  - Loozrboy from Toronto, Canada, CC BY-SA 2.0: ["Toronto CNE fountain August 2010"](https://commons.wikimedia.org/wiki/File:Toronto_CNE_fountain_August_2010.jpg)
- Princes' Gates, on Wikimedia Commons; only looked at, for shapes, proportions and colours:
  - Thomas1313, CC BY-SA 4.0: ["2020-09-12 Princes Gates 001"](https://commons.wikimedia.org/wiki/File:2020-09-12_Princes_Gates_001.jpg), ["2020-09-12 Princes Gates 003"](https://commons.wikimedia.org/wiki/File:2020-09-12_Princes_Gates_003.jpg), ["2020-09-12 Princes Gates 004"](https://commons.wikimedia.org/wiki/File:2020-09-12_Princes_Gates_004.jpg), ["2020-09-12 Princes Gates 005"](https://commons.wikimedia.org/wiki/File:2020-09-12_Princes_Gates_005.jpg), ["2020-09-12 Princes Gates 006"](https://commons.wikimedia.org/wiki/File:2020-09-12_Princes_Gates_006.jpg), ["2020-09-12 Princes Gates 007"](https://commons.wikimedia.org/wiki/File:2020-09-12_Princes_Gates_007.jpg), ["2020-09-12 Princes Gates 008"](https://commons.wikimedia.org/wiki/File:2020-09-12_Princes_Gates_008.jpg), ["2020-09-12 Princes Gates 009"](https://commons.wikimedia.org/wiki/File:2020-09-12_Princes_Gates_009.jpg), ["2020-09-12 Princes Gates 002"](https://commons.wikimedia.org/wiki/File:2020-09-12_Princes_Gates_002.jpg), ["2020-09-12 Princes Gates 010"](https://commons.wikimedia.org/wiki/File:2020-09-12_Princes_Gates_010.jpg)
  - Mikerussell at English Wikipedia, CC BY-SA 3.0: ["CNEPrincessGatesnight"](https://commons.wikimedia.org/wiki/File:CNEPrincessGatesnight.jpg)
  - Raysonho @ Open Grid Scheduler / Grid Engine, CC0: ["ExhibitionPlacePrincesGates10"](https://commons.wikimedia.org/wiki/File:ExhibitionPlacePrincesGates10.jpg), ["ExhibitionPlacePrincesGates13"](https://commons.wikimedia.org/wiki/File:ExhibitionPlacePrincesGates13.jpg), ["ExhibitionPlacePrincesGates3"](https://commons.wikimedia.org/wiki/File:ExhibitionPlacePrincesGates3.jpg), ["ExhibitionPlacePrincesGates6"](https://commons.wikimedia.org/wiki/File:ExhibitionPlacePrincesGates6.jpg), ["ExhibitionPlacePrincesGates7"](https://commons.wikimedia.org/wiki/File:ExhibitionPlacePrincesGates7.jpg), ["ExhibitionPlacePrincesGates17"](https://commons.wikimedia.org/wiki/File:ExhibitionPlacePrincesGates17.jpg), ["ExhibitionPlacePrincesGates4"](https://commons.wikimedia.org/wiki/File:ExhibitionPlacePrincesGates4.jpg), ["ExhibitionPlacePrincesGates5"](https://commons.wikimedia.org/wiki/File:ExhibitionPlacePrincesGates5.jpg), ["ExhibitionPlacePrincesGates8"](https://commons.wikimedia.org/wiki/File:ExhibitionPlacePrincesGates8.jpg), ["ExhibitionPlacePrincesGates9"](https://commons.wikimedia.org/wiki/File:ExhibitionPlacePrincesGates9.jpg), ["ExhibitionPlacePrincesGates2"](https://commons.wikimedia.org/wiki/File:ExhibitionPlacePrincesGates2.jpg), ["ExhibitionPlacePrincesGates16"](https://commons.wikimedia.org/wiki/File:ExhibitionPlacePrincesGates16.jpg)
  - Chicken4War, CC BY-SA 4.0: ["Exhibition Place gates from the CNE, 2026"](https://commons.wikimedia.org/wiki/File:Exhibition_Place_gates_from_the_CNE,_2026.jpg)
  - Grishaplantman, CC BY-SA 4.0: ["Prince's Gates triumphal arch morning"](https://commons.wikimedia.org/wiki/File:Prince%27s_Gates_triumphal_arch_morning.jpg), ["Princes Gates in morning light Toronto Ontario- August 2026"](https://commons.wikimedia.org/wiki/File:Princes_Gates_in_morning_light_Toronto_Ontario-_August_2026.jpg)
  - paul bica from toronto, canada, CC BY 2.0: ["Princes Gate at night"](https://commons.wikimedia.org/wiki/File:Princes_Gate_at_night.jpg)
  - Pringle &amp; Booth, Public domain: ["Princes gates model 1926"](https://commons.wikimedia.org/wiki/File:Princes_gates_model_1926.jpg)
  - Anthony Easton from Montreal, canada, CC BY 2.0: ["Angel, Prince's Gates (2775056825)"](https://commons.wikimedia.org/wiki/File:Angel,_Prince%27s_Gates_%282775056825%29.jpg)
  - Dennis G. Jarvis, CC BY-SA 2.0: ["DSC00448 - Princes' Gate to the CNE (7614902370)"](https://commons.wikimedia.org/wiki/File:DSC00448_-_Princes%27_Gate_to_the_CNE_%287614902370%29.jpg)
  - Fabian Roudra Baroi, CC BY-SA 4.0: ["Gate of Exhibition place from back side 01"](https://commons.wikimedia.org/wiki/File:Gate_of_Exhibition_place_from_back_side_01.jpg), ["Gate of Exhibition place from back side 05"](https://commons.wikimedia.org/wiki/File:Gate_of_Exhibition_place_from_back_side_05.jpg), ["Gate of Exhibition place from back side 06"](https://commons.wikimedia.org/wiki/File:Gate_of_Exhibition_place_from_back_side_06.jpg), ["Gate of Exhibition place from back side 04"](https://commons.wikimedia.org/wiki/File:Gate_of_Exhibition_place_from_back_side_04.jpg)
  - hobvias sudoneighm, CC BY-SA 2.0: ["Leering"](https://commons.wikimedia.org/wiki/File:Leering.jpg)
  - Steve Harris from Toronto, Canada, CC BY 2.0: ["Toronto Princes Gate 2010"](https://commons.wikimedia.org/wiki/File:Toronto_Princes_Gate_2010.jpg)
  - aka Tman from Guelph.........Ontario, CANADA, CC BY 2.0: ["Winged (3553296604)"](https://commons.wikimedia.org/wiki/File:Winged_%283553296604%29.jpg)
  - Laslovarga, CC BY-SA 4.0: ["Exhibition Centre, Toronto-Laslovarga (8)"](https://commons.wikimedia.org/wiki/File:Exhibition_Centre,_Toronto-Laslovarga_%288%29.JPG), ["Exhibition Centre, Toronto-Laslovarga (10)"](https://commons.wikimedia.org/wiki/File:Exhibition_Centre,_Toronto-Laslovarga_%2810%29.JPG), ["Exhibition Centre, Toronto-Laslovarga"](https://commons.wikimedia.org/wiki/File:Exhibition_Centre,_Toronto-Laslovarga.JPG)
  - 松林 Ｌ, CC BY 2.0: ["Princes' Gates decorated for 2008 CNE"](https://commons.wikimedia.org/wiki/File:Princes%27_Gates_decorated_for_2008_CNE.jpg)
  - Steve Harris from Toronto, Canada, CC BY-SA 2.0: ["CNE Gateway (2491361738)"](https://commons.wikimedia.org/wiki/File:CNE_Gateway_%282491361738%29.jpg)
  - Grishaplantman, CC0: ["Triumphal Arch before opening of Canadian National Exhibition 2026"](https://commons.wikimedia.org/wiki/File:Triumphal_Arch_before_opening_of_Canadian_National_Exhibition_2026.jpg)
  - Captmondo, CC BY-SA 3.0: ["PrincesGates CNE-Grounds Aug20-03"](https://commons.wikimedia.org/wiki/File:PrincesGates_CNE-Grounds_Aug20-03.jpg)
  - Reading Tom from Reading, UK, CC BY 2.0: ["Canadian National Exhibition Grounds (2935996400)"](https://commons.wikimedia.org/wiki/File:Canadian_National_Exhibition_Grounds_%282935996400%29.jpg)
  - , CC BY-SA 3.0: ["Winged Victory Princes' Gates - CNE Grounds, Toronto (September 1 2005)"](https://commons.wikimedia.org/wiki/File:Winged_Victory_Princes%27_Gates_-_CNE_Grounds,_Toronto_%28September_1_2005%29.jpg)
- Buildings of Exhibition Place (Enercare Centre, Automotive Building, Dufferin Gate, Bandshell and the facades of their neighbours), on Wikimedia Commons; only looked at, for shapes, proportions and colours:
  - Fabian Roudra Baroi, CC BY-SA 4.0: ["Beanfield Centre 01"](https://commons.wikimedia.org/wiki/File:Beanfield_Centre_01.jpg), ["Beanfield Centre 03"](https://commons.wikimedia.org/wiki/File:Beanfield_Centre_03.jpg), ["Beanfield Centre 05"](https://commons.wikimedia.org/wiki/File:Beanfield_Centre_05.jpg), ["Beanfield Centre 06"](https://commons.wikimedia.org/wiki/File:Beanfield_Centre_06.jpg), ["Enercare Centre 01"](https://commons.wikimedia.org/wiki/File:Enercare_Centre_01.jpg), ["Enercare Centre 02"](https://commons.wikimedia.org/wiki/File:Enercare_Centre_02.jpg), ["View of Toronto City from BMO field 01"](https://commons.wikimedia.org/wiki/File:View_of_Toronto_City_from_BMO_field_01.jpg)
  - Raysonho @ Open Grid Scheduler / Grid Engine, CC0: ["DirectEnergyCentre"](https://commons.wikimedia.org/wiki/File:DirectEnergyCentre.jpg), ["DirectEnergyCentre3"](https://commons.wikimedia.org/wiki/File:DirectEnergyCentre3.jpg), ["DirectEnergyCentre5"](https://commons.wikimedia.org/wiki/File:DirectEnergyCentre5.jpg), ["EnercareCentre"](https://commons.wikimedia.org/wiki/File:EnercareCentre.jpg), ["EnercareCentre2"](https://commons.wikimedia.org/wiki/File:EnercareCentre2.jpg)
  - Richard apple, CC BY-SA 3.0: ["Direct Energy Centre"](https://commons.wikimedia.org/wiki/File:Direct_Energy_Centre.jpg)
  - Ian Muttoo, CC BY-SA 2.0: ["Direct Energy Centre at night, CNE 2007"](https://commons.wikimedia.org/wiki/File:Direct_Energy_Centre_at_night,_CNE_2007.jpg)
  - Pjposullivan, CC BY-SA 4.0: ["Direct Energy Centre exterior in July 2015, Toronto"](https://commons.wikimedia.org/wiki/File:Direct_Energy_Centre_exterior_in_July_2015,_Toronto.JPG), ["Ricoh Coliseum, Toronto"](https://commons.wikimedia.org/wiki/File:Ricoh_Coliseum,_Toronto.JPG), ["Ricoh Coliseum entrance, Toronto"](https://commons.wikimedia.org/wiki/File:Ricoh_Coliseum_entrance,_Toronto.JPG)
  - marc falardeau from toronto, CC BY 2.0: ["Dufferin Gate August 2011"](https://commons.wikimedia.org/wiki/File:Dufferin_Gate_August_2011.jpg)
  - author named on the page, CC BY-SA 3.0: ["Dufferin Gates - CNE Grounds, Toronto (September 1 2005)"](https://commons.wikimedia.org/wiki/File:Dufferin_Gates_-_CNE_Grounds,_Toronto_%28September_1_2005%29.jpg), ["Bandshell - CNE Grounds, Toronto (September 1 2005)"](https://commons.wikimedia.org/wiki/File:Bandshell_-_CNE_Grounds,_Toronto_%28September_1_2005%29.jpg), ["Horse Palace - CNE Grounds, Toronto (September 1 2005)"](https://commons.wikimedia.org/wiki/File:Horse_Palace_-_CNE_Grounds,_Toronto_%28September_1_2005%29.jpg)
  - GTD Aquitaine at English Wikipedia, Public domain: ["Dufferin Gates - South"](https://commons.wikimedia.org/wiki/File:Dufferin_Gates_-_South.jpg)
  - Nadiatalent, CC BY-SA 4.0: ["Dufferin Gates and turbine"](https://commons.wikimedia.org/wiki/File:Dufferin_Gates_and_turbine.jpg)
  - Magnolia677, CC BY 4.0: ["Enercare Centre, Toronto"](https://commons.wikimedia.org/wiki/File:Enercare_Centre,_Toronto.jpg)
  - Dillan Payne, CC BY-SA 4.0: ["Enercare Centre Toronto, May 30 2026"](https://commons.wikimedia.org/wiki/File:Enercare_Centre_Toronto,_May_30_2026.jpg)
  - Thomas1313, CC BY-SA 4.0: ["2020-09-12 Automotive Building 001"](https://commons.wikimedia.org/wiki/File:2020-09-12_Automotive_Building_001.jpg), ["2020-09-12 Automotive Building 004"](https://commons.wikimedia.org/wiki/File:2020-09-12_Automotive_Building_004.jpg), ["2020-09-12 Automotive Building 007"](https://commons.wikimedia.org/wiki/File:2020-09-12_Automotive_Building_007.jpg)
  - Nicholas Moreau, CC BY-SA 3.0: ["Automotive Building iron work"](https://commons.wikimedia.org/wiki/File:Automotive_Building_iron_work.jpg)
  - No machine-readable author provided. ExPlaceLover~commonswiki assumed (based on, Public domain: ["BetterLivingCentre"](https://commons.wikimedia.org/wiki/File:BetterLivingCentre.jpg)
  - Captmondo, CC BY-SA 3.0: ["BetterLivingCentre CNE-Grounds Aug25-05"](https://commons.wikimedia.org/wiki/File:BetterLivingCentre_CNE-Grounds_Aug25-05.jpg)
  - Alex Laney, CC BY-SA 4.0: ["CNE Queen Elizabeth Theatre"](https://commons.wikimedia.org/wiki/File:CNE_Queen_Elizabeth_Theatre.jpg), ["CNE Press Building"](https://commons.wikimedia.org/wiki/File:CNE_Press_Building.jpg)
  - Ken Lund from Reno, Nevada, USA, CC BY-SA 2.0: ["Coca-Cola Coliseum, Exhibition Place, Toronto, Ontario (29901775271)"](https://commons.wikimedia.org/wiki/File:Coca-Cola_Coliseum,_Exhibition_Place,_Toronto,_Ontario_%2829901775271%29.jpg)
  - Ryan from Toronto, Canada, CC BY 2.0: ["FOOD building sign"](https://commons.wikimedia.org/wiki/File:FOOD_building_sign.jpg)
  - Steve Harris from Toronto, Canada, CC BY 2.0: ["Guess What Is In There (Food Building Toronto 2010)"](https://commons.wikimedia.org/wiki/File:Guess_What_Is_In_There_%28Food_Building_Toronto_2010%29.jpg)
  - Loozrboy from Toronto, Canada, CC BY-SA 2.0: ["Queen Elizabeth Building and fountain"](https://commons.wikimedia.org/wiki/File:Queen_Elizabeth_Building_and_fountain.jpg)
  - Chicken4War, CC BY-SA 4.0: ["CNE Bandshell with audience, 2026"](https://commons.wikimedia.org/wiki/File:CNE_Bandshell_with_audience,_2026.jpg)
  - Neal Jennings, CC BY-SA 2.0: ["Press Building, CNE 2008"](https://commons.wikimedia.org/wiki/File:Press_Building,_CNE_2008.jpg)
  - Tubadad54, CC BY 3.0: ["Stanley Barracks"](https://commons.wikimedia.org/wiki/File:Stanley_Barracks.jpg)
- BMO Field, on Wikimedia Commons; only looked at, for shapes, proportions and colours:
  - Ken Lund from Reno, Nevada, USA, CC BY-SA 2.0: ["BMO Field, Toronto, Ontario (29358641183)"](https://commons.wikimedia.org/wiki/File:BMO_Field,_Toronto,_Ontario_%2829358641183%29.jpg), ["BMO Field, Toronto, Ontario (29901777851)"](https://commons.wikimedia.org/wiki/File:BMO_Field,_Toronto,_Ontario_%2829901777851%29.jpg), ["BMO Field, Toronto, Ontario (29969149766)"](https://commons.wikimedia.org/wiki/File:BMO_Field,_Toronto,_Ontario_%2829969149766%29.jpg)
  - Leafsfan67, CC BY-SA 3.0: ["BMO Field East Stands"](https://commons.wikimedia.org/wiki/File:BMO_Field_East_Stands.jpg)
  - Pablopicassotoronto, CC BY-SA 4.0: ["BMO Field in 2016"](https://commons.wikimedia.org/wiki/File:BMO_Field_in_2016.png)
  - Abazz, CC BY-SA 4.0: ["Bmo Field 2016 East Stand"](https://commons.wikimedia.org/wiki/File:Bmo_Field_2016_East_Stand.jpg)
  - Djuradj Vujcic, CC BY 2.0: ["Canada vs. USA 2019 Nations League match in Toronto (photo by Djuradj Vujcic)"](https://commons.wikimedia.org/wiki/File:Canada_vs._USA_2019_Nations_League_match_in_Toronto_%28photo_by_Djuradj_Vujcic%29.jpg)
  - Qmanwiki, CC BY-SA 4.0: ["Panoramic view of BMO Field in 2016"](https://commons.wikimedia.org/wiki/File:Panoramic_view_of_BMO_Field_in_2016.png)
- Canadian National Exhibition: midway, rides, booths and food stands, on Wikimedia Commons; only looked at, for shapes, proportions and colours:
  - Loozrboy from Toronto, Canada, CC BY-SA 2.0: ["Bustling midway at the CNE"](https://commons.wikimedia.org/wiki/File:Bustling_midway_at_the_CNE.jpg), ["CNE midway 2009"](https://commons.wikimedia.org/wiki/File:CNE_midway_2009.jpg), ["CNE midway at night"](https://commons.wikimedia.org/wiki/File:CNE_midway_at_night.jpg), ["Whee"](https://commons.wikimedia.org/wiki/File:Whee.jpg)
  - Loozrboy, CC BY-SA 2.0: ["CNE and Toronto skyline"](https://commons.wikimedia.org/wiki/File:CNE_and_Toronto_skyline.jpg), ["Carnival booths at the CNE, 2008"](https://commons.wikimedia.org/wiki/File:Carnival_booths_at_the_CNE,_2008.jpg), ["Drop tower at the CNE, September 2009"](https://commons.wikimedia.org/wiki/File:Drop_tower_at_the_CNE,_September_2009.jpg), ["Swing tower at the CNE in 2009"](https://commons.wikimedia.org/wiki/File:Swing_tower_at_the_CNE_in_2009.jpg), ["Candy retailer at the CNE"](https://commons.wikimedia.org/wiki/File:Candy_retailer_at_the_CNE.jpg)
  - Neal Jennings, CC BY-SA 2.0: ["CNE fairground at night, 2009"](https://commons.wikimedia.org/wiki/File:CNE_fairground_at_night,_2009.jpg), ["Colourful ferris wheel at night at the CNE in Toronto"](https://commons.wikimedia.org/wiki/File:Colourful_ferris_wheel_at_night_at_the_CNE_in_Toronto.jpg), ["Ferris wheel closeup, CNE 2009"](https://commons.wikimedia.org/wiki/File:Ferris_wheel_closeup,_CNE_2009.jpg), ["Pharaoh's Fury"](https://commons.wikimedia.org/wiki/File:Pharaoh%27s_Fury.jpg), ["CNE gaming booth, 2009"](https://commons.wikimedia.org/wiki/File:CNE_gaming_booth,_2009.jpg)
  - Chicken4War, CC BY-SA 4.0: ["Centre of the CNE, 2026"](https://commons.wikimedia.org/wiki/File:Centre_of_the_CNE,_2026.jpg), ["Princes' Boulevard during the CNE, 2026"](https://commons.wikimedia.org/wiki/File:Princes%27_Boulevard_during_the_CNE,_2026.jpg)
  - Derrick Mealiffe, CC BY-SA 2.0: ["Ferris wheel at the CNE"](https://commons.wikimedia.org/wiki/File:Ferris_wheel_at_the_CNE.jpg)
  - Danielle Scott, CC BY-SA 2.0: ["Ferris wheel at the CNE in 2008"](https://commons.wikimedia.org/wiki/File:Ferris_wheel_at_the_CNE_in_2008.jpg)
  - author named on the page, CC BY-SA 3.0: ["Giant Wheel - CNE Grounds, Toronto (September 1 2005)"](https://commons.wikimedia.org/wiki/File:Giant_Wheel_-_CNE_Grounds,_Toronto_%28September_1_2005%29.jpg)
  - Ian Muttoo, CC BY-SA 2.0: ["Mega Drop tower ride at the CNE in 2008"](https://commons.wikimedia.org/wiki/File:Mega_Drop_tower_ride_at_the_CNE_in_2008.jpg)
  - basic_sounds, CC BY-SA 2.0: ["Tilt-a-Whirl at the CNE in 2008"](https://commons.wikimedia.org/wiki/File:Tilt-a-Whirl_at_the_CNE_in_2008.jpg), ["Wave swinger at the CNE (1)"](https://commons.wikimedia.org/wiki/File:Wave_swinger_at_the_CNE_%281%29.jpg), ["Wave swinger at the CNE (2)"](https://commons.wikimedia.org/wiki/File:Wave_swinger_at_the_CNE_%282%29.jpg)
  - Damien D. from Toronto, Canada, CC BY-SA 2.0: ["CNE 2010 -5 (4945403734)"](https://commons.wikimedia.org/wiki/File:CNE_2010_-5_%284945403734%29.jpg)
  - Ryan from Toronto, Canada, CC BY 2.0: ["Food signage at the Canadian National Exhibition, Toronto"](https://commons.wikimedia.org/wiki/File:Food_signage_at_the_Canadian_National_Exhibition,_Toronto.jpg)
  - rdoroshenko, CC BY 2.0: ["TheEx13 (2411447067)"](https://commons.wikimedia.org/wiki/File:TheEx13_%282411447067%29.jpg)
  - Anthony Easton from Montreal, canada, CC BY 2.0: ["Tiny Tom Donuts (2775064977)"](https://commons.wikimedia.org/wiki/File:Tiny_Tom_Donuts_%282775064977%29.jpg), ["Ziggys (2775063411)"](https://commons.wikimedia.org/wiki/File:Ziggys_%282775063411%29.jpg)
- Scadding Cabin, on Wikimedia Commons; only looked at, for shapes, proportions and colours: ["Scadding Cabin - CNE Grounds, Toronto (September 1 2005)"](https://commons.wikimedia.org/wiki/File:Scadding_Cabin_-_CNE_Grounds,_Toronto_%28September_1_2005%29.jpg) by the author named on the page, CC BY-SA 3.0, ["Scadding Cabin 01"](https://commons.wikimedia.org/wiki/File:Scadding_Cabin_01.JPG) by Halava, CC BY-SA 3.0
- Fort Rouillé Monument, on Wikimedia Commons; only looked at, for shapes, proportions and colours: ["Fort Rouille 2008"](https://commons.wikimedia.org/wiki/File:Fort_Rouille_2008.jpg) by GTD Aquitaine, Public domain, ["Fort Rouille Monument - CNE Grounds, Toronto (September 1 2005)"](https://commons.wikimedia.org/wiki/File:Fort_Rouille_Monument_-_CNE_Grounds,_Toronto_%28September_1_2005%29.jpg) by the author named on the page, CC BY-SA 3.0, ["Fort Rouillé Monument and turbine"](https://commons.wikimedia.org/wiki/File:Fort_Rouill%C3%A9_Monument_and_turbine.jpg) by Nadiatalent, CC BY-SA 4.0
- Shrine Peace Memorial and Princess Margaret Fountain, on Wikimedia Commons; only looked at, for shapes, proportions and colours:
  - Nadiatalent, CC BY-SA 4.0: ["Peace Memorial and turbine"](https://commons.wikimedia.org/wiki/File:Peace_Memorial_and_turbine.jpg)
  - author named on the page, CC BY-SA 3.0: ["Shrine Peace Memorial - CNE Grounds, Toronto (September 1 2005)"](https://commons.wikimedia.org/wiki/File:Shrine_Peace_Memorial_-_CNE_Grounds,_Toronto_%28September_1_2005%29.jpg)
  - Toronto Star photographer, Public domain: ["Shriners Peace Memorial Unveiling"](https://commons.wikimedia.org/wiki/File:Shriners_Peace_Memorial_Unveiling.jpg)
  - Another Believer, CC BY-SA 4.0: ["Toronto, November 13, 2023 - 078"](https://commons.wikimedia.org/wiki/File:Toronto,_November_13,_2023_-_078.jpg), ["Toronto, November 13, 2023 - 080"](https://commons.wikimedia.org/wiki/File:Toronto,_November_13,_2023_-_080.jpg), ["Toronto, November 13, 2023 - 081"](https://commons.wikimedia.org/wiki/File:Toronto,_November_13,_2023_-_081.jpg)
  - Hayden Petrie, CC BY 2.0: ["Shrine Peace Memorial April 2012"](https://commons.wikimedia.org/wiki/File:Shrine_Peace_Memorial_April_2012.jpg)
  - Loozrboy from Toronto, Canada, CC BY-SA 2.0: ["Toronto CNE fountain August 2010"](https://commons.wikimedia.org/wiki/File:Toronto_CNE_fountain_August_2010.jpg)

Parade at Concord CityPlace and its SkyBridge (looked at only: the balcony columns, the count of storeys, the frame, the trusses, the openings in the floor, the blue lines after dark):

- Chris Woodrich, "Parade Towers, Concord CityPlace, Toronto, Ontario, 2025-08-25", CC BY-SA 4.0, https://commons.wikimedia.org/wiki/File:Parade_Towers,_Concord_CityPlace,_Toronto,_Ontario,_2025-08-25.jpg
- Raysonho, "CityPlaceSkyBridge", "CityPlaceSkyBridge2" and "CityPlaceSkyBridge3", CC0, https://commons.wikimedia.org/wiki/File:CityPlaceSkyBridge.JPG, https://commons.wikimedia.org/wiki/File:CityPlaceSkyBridge2.JPG, https://commons.wikimedia.org/wiki/File:CityPlaceSkyBridge3.JPG
- Canmenwalker, "Concord Cityplace 2022", CC BY 4.0, https://commons.wikimedia.org/wiki/File:Concord_Cityplace_2022.jpg
- Dillan Payne, "Cityplace from Snake Island, September 11 2026", CC BY-SA 4.0, https://commons.wikimedia.org/wiki/File:Cityplace_from_Snake_Island,_September_11_2026.jpg
- Chicken4War, "Toronto at dusk from The Well, 2026", CC BY-SA 4.0, https://commons.wikimedia.org/wiki/File:Toronto_at_dusk_from_The_Well,_2026.jpg
- UrbanToronto on the lift of June 2012 (weight, builders, what is on the two floors), https://urbantoronto.ca/news/2012/06/concord-s-skybridge-parade-raised-overnight, on the preparations, https://urbantoronto.ca/news/2011/07/concord-adexs-parade-prepares-bridge.1884, and on the lounge (23 feet high, 130 feet long, about 30 storeys up, five glass openings in the floor, pool tables, bar), https://urbantoronto.ca/news/2013/09/skylounge-opens-residents-parade-concord-cityplace.8898
- Azure Magazine, https://www.azuremagazine.com/elevated-living-in-torontos-skybridge/ (40 metres long; the suites), Walters Group, https://www.waltersgroupinc.com (the steel trusses), Western Mechanical, https://westernmechanical.net/projects/super-page.php?id=73 (the lift)

The sources do not agree about the storey (28th to 36th) and the weight. The height in the model comes from the photographs: the roof of the bridge is level with the 13th balcony from the top of the round tower and its underside with the 16th, 73 to 83 m above the street if the towers are as high as the City's massing has them; five photographs agree on that to about 2 m, less than one storey. The frame is 43.8 m long on the south side, 26 m of it free between the towers, by the outline in OpenStreetMap; the rooms inside, the furniture and the west side of the round tower are guessed.

The Audience by Michael Snow, on the Rogers Centre (posture, gesture and size of the figures):

- Chris Woodrich, CC BY-SA 4.0, https://commons.wikimedia.org/wiki/File:%22The_Audience%22_by_Michael_Snow,_Rogers_Centre,_Toronto,_Ontario,_2025-08-25.jpg
- Mike from Vancouver, Canada, CC BY-SA 2.0, https://commons.wikimedia.org/wiki/File:Rogers_Centre_(15548899420).jpg
- Tony Hisgett from Birmingham, UK, CC BY 2.0, https://commons.wikimedia.org/wiki/File:Rogers_Centre_2a_(8030200349).jpg
- Raysonho, CC0, https://commons.wikimedia.org/wiki/File:RogersCentreTheAudience3.jpg
- Sergiy Galyonkin, CC BY-SA 2.0, https://commons.wikimedia.org/wiki/File:The_Audience_(Rogers_Stadium,_Toronto)_(52198918983).jpg
- Kim Hansen, CC BY-SA 4.0, https://commons.wikimedia.org/wiki/File:The_Audience_-_Toronto_-_2017-02-27_-_7124.jpg
- Kim Hansen, CC BY-SA 4.0, https://commons.wikimedia.org/wiki/File:The_Audience_Rogers_Centre_2017-02-27_7121.jpg
- Chris Woodrich, CC BY-SA 4.0, https://commons.wikimedia.org/wiki/File:The_Audience_by_Michael_Snow_from_below,_Rogers_Centre,_Toronto,_Ontario,_2026-06-28.jpg
- Dennis G. Jarvis, CC BY-SA 2.0: DSC08786 and DSC08790 (The Audience), Wikimedia Commons

### Union Station

Stone, columns, ramps, gates, windows, carving and the words on the attic follow these photographs, seen on Wikimedia Commons:

- "Front of Union Station in Toronto, April 3 2026" by Dillan Payne, CC BY-SA 4.0, https://commons.wikimedia.org/wiki/File:Front_of_Union_Station_in_Toronto,_April_3_2026.jpg
- "Front facade of Union Station in Toronto Canada" by Matt MacGillivray, CC BY 2.0, https://commons.wikimedia.org/wiki/File:Front_facade_of_Union_Station_in_Toronto_Canada.jpg
- "Columns of Union Station" by indieyuppie, CC BY-SA 2.0, https://commons.wikimedia.org/wiki/File:Columns_of_Union_Station.jpg
- "Toronto union station outside columns", CC BY-SA 3.0, https://commons.wikimedia.org/wiki/File:Toronto_union_station_outside_columns.jpg
- "Door to Union Station -a" by Geo Swan, Public domain, https://commons.wikimedia.org/wiki/File:Door_to_Union_Station_-a.jpg
- "Entrance to Union Station 2018 01" by Oaktree b, CC BY-SA 4.0, https://commons.wikimedia.org/wiki/File:Entrance_to_Union_Station_2018_01.jpg
- "Entrance to Union Station 2018 street level" by Oaktree b, CC BY-SA 4.0, https://commons.wikimedia.org/wiki/File:Entrance_to_Union_Station_2018_street_level.jpg
- "North entrance to Toronto's Union Station, 2023 12 15 (53400301951)" by Geo Swan, CC0, https://commons.wikimedia.org/wiki/File:North_entrance_to_Toronto%27s_Union_Station,_2023_12_15_(53400301951).jpg
- "North entrance to Toronto's Union Station, 2023 12 15 (53400495938)" by Geo Swan, CC0, https://commons.wikimedia.org/wiki/File:North_entrance_to_Toronto%27s_Union_Station,_2023_12_15_(53400495938).jpg
- "North entrance to Toronto's Union Station, 2023 12 15 (53400628279)" by Geo Swan, CC0, https://commons.wikimedia.org/wiki/File:North_entrance_to_Toronto%27s_Union_Station,_2023_12_15_(53400628279).jpg
- "Union Station Toronto August 2017 01" by Arild Vågen, CC BY-SA 4.0, https://commons.wikimedia.org/wiki/File:Union_Station_Toronto_August_2017_01.jpg
- "Union Station Toronto August 2017 02" by Arild Vågen, CC BY-SA 4.0, https://commons.wikimedia.org/wiki/File:Union_Station_Toronto_August_2017_02.jpg
- "Toronto - Union Station (6265004760)" by IngolfBLN, CC BY-SA 2.0, https://commons.wikimedia.org/wiki/File:Toronto_-_Union_Station_(6265004760).jpg

The Great Hall follows two more, and the length, width and height given for it in descriptions of the building (250 by 84 by 88 feet). Trains, times and shops on the signs are invented:

- "Toronto Station 2 (8028076791)" by Tony Hisgett, CC BY 2.0, https://commons.wikimedia.org/wiki/File:Toronto_Station_2_(8028076791).jpg
- "Union Station Toronto Great Hall clock" by Oaktree b, CC BY-SA 4.0, https://commons.wikimedia.org/wiki/File:Union_Station_Toronto_Great_Hall_clock.jpg

### Canoe Landing in CityPlace: campus, park and the pillars at Dan Leckie Way

Outlines, storeys and heights, paths, steps, fences and the ball courts are from OpenStreetMap. Roofs, yards, beds and the places of the floats were read off the Province's air photo: South Central Ontario Orthophotography Project (SCOOP) 2023, Ontario Ministry of Natural Resources, https://geohub.lio.gov.on.ca/maps/5ce3ba3176564c46969f064453742f1a/about.

> Contains information licensed under the Open Government Licence – Ontario.

Facts about the Canoe Landing Campus (45 Fort York Boulevard and 20 Brunel Court, ZAS Architects, 2020; a community centre of two storeys with a running track and a ball court on its roof, two schools and a child care centre of three storeys, a bridge between them):

- https://www.doorsopenontario.on.ca/toronto/canoe-landing-community-recreation-centre
- https://www.toronto.ca/news/city-of-toronto-officially-opens-canoe-landing-community-recreation-centre/
- https://urbantoronto.ca/database/projects/cityplace-canoe-landing-community-centre-schools
- https://archinect.com/news/article/150248370, whose photographs by Michael Muraz were looked at for colours and materials and are not included

Facts about the park (2009, ideas by Douglas Coupland; the canoe burned down on 2 April 2025, nothing is decided about a new one; the dog run gets a new fence and floor in 2027):

- https://en.wikipedia.org/wiki/Canoe_Landing_Park
- https://www.toronto.ca/city-government/planning-development/construction-new-facilities/park-facility-projects/canoe-landing-park-off-leash-area-improvements/

Looked at on Wikimedia Commons, not included:

- "Edge of the wilderness - Toronto May 2012" and "Hell of a portage - Toronto May 2012" by Loozrboy, CC BY-SA 2.0, https://commons.wikimedia.org/wiki/File:Edge_of_the_wilderness_-_Toronto_May_2012.jpg and https://commons.wikimedia.org/wiki/File:Hell_of_a_portage_-_Toronto_May_2012.jpg (canoe, railing, stone wall)
- "Gardiner Expressway October 2011" by Chris Tyler, CC BY-SA 2.0, https://commons.wikimedia.org/wiki/File:Gardiner_Expressway_October_2011.jpg (view from the hill)
- "Dan Leckie Way at Lakeshore Blvd in Toronto, July 15 2026" by Dillan Payne, CC BY-SA 4.0, https://commons.wikimedia.org/wiki/File:Dan_Leckie_Way_at_Lakeshore_Blvd_in_Toronto,_July_15_2026.jpg (paint and letters on the pillars)

Guessed: the height of the hill at the canoe (beside the plaza it follows from the 22 steps), which float stands where, how things are arranged behind the glass of the campus, what stands on the back of the pillars.

### The Bentway: walk, skate trail and Staging Grounds below the Gardiner

The models are written for this project (`src/models/landmarks/bentway.ts`), the plan in `src/shared/bentway-ground.ts`. Nothing of the photographs is in them; they were looked at, and places, widths and heights were measured in them beside the pillars.

- Trail, squares and footpaths: © OpenStreetMap contributors, ODbL ([skate trail](https://www.openstreetmap.org/way/664532777), "alignment approximate as area is hidden by overhead viaduct"; [the square](https://www.openstreetmap.org/way/664532805); [the painted one west of Dan Leckie Way](https://www.openstreetmap.org/way/689550286)). The trail lies about 5 m further north than on the map, where the photograph shows it between the pillars. Its northern bulge and the pale slabs of the square were read off the Province's air photo SCOOP 2023 (Open Government Licence – Ontario).

Looked at on Wikimedia Commons, not included:

- "The Bentway ice skating trail 2024" (January 2024) by Canmenwalker, CC BY 4.0, https://commons.wikimedia.org/wiki/File:The_Bentway_ice_skating_trail_2024.jpg (ice, timber wall, chairs, hut, lamps)
- "The Bentway near Garrison Common 2023" by Canmenwalker, CC BY 4.0, https://commons.wikimedia.org/wiki/File:The_Bentway_near_Garrison_Common_2023.jpg (boards, lines of light, grasses, benches, panel)
- "The Bentway during Nuit Blanche Toronto 2019" by Jason Zhang, CC BY-SA 3.0, https://commons.wikimedia.org/wiki/File:The_Bentway_during_Nuit_Blanche_Toronto_2019.jpg (the walk towards the west)
- "Fort York visitor centre" (May 2023) by Leventio, CC BY-SA 4.0, https://commons.wikimedia.org/wiki/File:Fort_York_visitor_centre.jpg (slabs, beds behind plates of steel, pipes on the pillars)
- "The Bentway near Canoe Landing Park 2023" by Canmenwalker, CC BY 4.0, https://commons.wikimedia.org/wiki/File:The_Bentway_near_Canoe_Landing_Park_2023.jpg (Staging Grounds)
- "The Bentway XO blue light 2023" by Canmenwalker, CC BY 4.0, https://commons.wikimedia.org/wiki/File:The_Bentway_XO_blue_light_2023.jpg (painted asphalt and pillars)

Left out: works of art that were there for a season (the rings and crosses of light, the threads between the pillars), names of sponsors, the retaining wall north of the trail. The panels between the grasses show drawings of our own. Guessed: how the trail runs east of x = -2160, what grows on its long island, the exact places of the tubs and the depth of the platform on the Staging Grounds, where the curves and discs of paint lie. The deck is about half as high here as the real one, because the whole expressway of the model is.

### Toronto Metropolitan University round Gould Street

Volumes, folds and levels: City of Toronto, 3D Massing 2026 (Open Government Licence – Toronto); outlines, paths and names: © OpenStreetMap contributors (ODbL). Everything else was drawn for this project after photographs that were only looked at; nothing of them is in the city.

- Student Learning Centre (2015): facts from https://www.archdaily.com/771491/ and https://www.architecturalrecord.com/articles/7683 ; photographs on https://www.snohetta.com and on Wikimedia Commons, "Student Learning Centre at TMU, May 22 2026", "TMU SLC Yonge street entrance populated", "TMU SLC Main entrance green wall" (23 March 2023), "Ceiling of Ryerson Student Learning Centre" and "Fragment of Ryerson Student Learning Centre" (7 May 2022). Guessed: what lies behind the glass of each floor, the shops, the bridge to the library.
- The Image Centre and the School of Image Arts (2012): https://www.architecturalrecord.com/articles/10223 ; photographs on Wikimedia Commons, "Ryerson Image Centre drizzle" (12 March 2012), "Devonian Square in Toronto 08 2025", "Heaslip House 2024". The long print over the pond is an invention of ours, the real one shows portraits. Guessed: the south side, which colours glow when.
- Lake Devo (1978) and Gould Street: the same photographs and "Gould Street in Toronto, October 26 2026 (05)", "Reflections off Lake Devo"; the street without cars after https://www.torontomu.ca (campus core revitalization, 2020). Guessed: the shape of each boulder, where benches and tables stand.
- Kerr Hall (1958-63) and the front of the Toronto Normal School (1851, Cumberland and Ridout): https://en.wikipedia.org/wiki/Kerr_Hall ; the City's 3D massing 2026; photographs on Wikimedia Commons, "Kerr Hall.JPG" (27 December 2005), "Kerr Hall Quad, October 26 2026", "Kerr Hall Lawn 2023", "Portal to street" (13 February 2018), "Rac center1", "Ryerson University" views of 2018. The statue in front came down in 2021 and is not shown. Guessed: the windows of the wings one by one, the entrances of the east, west and north wings and their lettering, what the small reliefs show, the rooms. The green glass storey and the lattice mast on the east wing after "Radio Mast - panoramio" and "Kerr Hall Lawn 2023".
- Library (1974, Webb Zerafa Menkes Housden), podium and Jorgenson Hall: the City's 3D massing 2026; photographs on Wikimedia Commons, "Ryer lib brut.jpg", "Ryerson library2008.jpg", "TMU Library Building 2025" (15 October 2025) and a winter view of Mandela Walk. Guessed: the west side towards the lane, the north side, how the windows of Jorgenson Hall are divided, the rooms.
- Oakham House (1848, William Thomas; red wing about 1900) and the Student Campus Centre: the City's 3D massing 2026; photographs on Wikimedia Commons, "Oakham House.JPG" and "Oakham House facing southwest (1956)". Guessed: the south side, the tracery in detail, the back of the campus centre, its rooms.
- Victoria Street at the pond: the back of 10 Dundas Street East with the campus store, Heaslip House (2005) and the older stone house at 297 Victoria Street: the City's 3D massing 2026; photographs on Wikimedia Commons, "Frosty urban trees 1 (40530654502)" (2 March 2018), "Reflections off Lake Devo (46314727234)", "Heaslip House 2024", "Heaslip House Entrance 2024 March", "Devonian Square in Toronto 08 2025". Guessed: the sides to Gould Street, the south and east sides of Heaslip House and all inner rooms.
- Daphne Cockwell Health Sciences Complex (Perkins&Will, 2019): the City's 3D massing 2026 with all storeys; https://www.architectmagazine.com/?p=306769 and https://perkinswill.com/?p=24297 ; the residence after photographs on Wikimedia Commons, "Kerr Hall Quad, October 26 2026 (03)" "Kerr Hall Lawn 2023" and "Devonian Square in Toronto 08 2025". The lower blocks, the orange end wall and the School of Interior Design (brick, blue north wall) after "Daphne Cockwell Health Sciences Complex 2025". Guessed: the windows of the fronts that no photograph shows and the glazed storeys behind the posts.
- George Vari Engineering and Computing Centre (Moriyama & Teshima, 2004): the City's 3D massing 2026 for the outline, the roof and the plant; https://en.wikipedia.org/wiki/George_Vari_Engineering_and_Computing_Centre ; photographs on Wikimedia Commons, "George Vari Engineering and Computing Centre 2022" and "Ryerson Centre for Computing and Engineering". Guessed: which panes are dark, how far the bays lean, the south half of the front to Church Street and the walls to the yard.
- Ted Rogers School of Management (Zeidler, 2006) at Bay and Dundas Streets, from outside: the City's 3D massing 2026; https://en.wikipedia.org/wiki/Ted_Rogers_School_of_Management ; the shops after OpenStreetMap; photographs on Wikimedia Commons, "Ted Rogers School of Management - 20250713", "Ted Rogers School of Management" (19 August 2009), "Pano of Bay and Dundas, 2017 10 07". The names of the university and of the school stand where the photograph of July 2025 shows them, in letters of our own. Guessed: the order of the windows, the walls to the lane, the wing in the south.
- Bond Street: Heidelberg Centre and O'Keefe House (1855 and after 1879): the City's 3D massing 2026; https://en.wikipedia.org/wiki/O%27Keefe_House ; photographs on Wikimedia Commons, "Heidelberg Centre", "Heidelberg Centre RU sw corner", "O'Keefe House 2024", "Gould Street on the campus of Ryerson University (6529605245)", "O'Keefe House in Toronto, October 26 2026" (scaffolding stood there then; the model shows the house without it). Heights of the old house measured from the photograph of 2024. Guessed: every side that faces away from the streets.
- East of Church Street: Rogers Communications Centre with its bridge and Pitman Hall: the City's 3D massing 2026; photographs on Wikimedia Commons, "TMU - Rogers Communication Centre & The Creative School 2022", "TMU RCC 2024Feb", "Sunny day on campus (27432415828)", "Pitman Hall Residence at Toronto Metropolitan University 2025", "Pitman Hall (38957662312)". Guessed: the fronts to the east and to the lanes, the rhythm of the windows there. The architecture building (325 Church Street) and the Victoria Building (285 Victoria Street) keep the plain form of the city data, because no free photograph shows their fronts.
- Sally Horsfall Eaton Centre with Eric Palin Hall (2002): the City's 3D massing 2026; photograph on Wikimedia Commons, "Sally Horsfall Eaton Centre 2023". Guessed: the south and west sides and how many windows stand in a row.

## Fire Station 334 and the fireboat, 339 Queens Quay West

Outline from the City's 3D massing (already credited) and [OpenStreetMap](https://www.openstreetmap.org/way/57743553) (© OpenStreetMap contributors, ODbL). Heights, doors, windows, joints and the frame of the tower were measured in four of the photographs below; none of them is included.

Facts about the boat (built 1964 by Russel Brothers in Owen Sound, 81 ft long, also an icebreaker):

- https://russelbrothers.ca/xwmlyonmackenzie.html
- https://en.wikipedia.org/wiki/William_Lyon_Mackenzie_(fireboat)

Looked at on Wikimedia Commons:

- The station: "[FireStation (10595492)](https://commons.wikimedia.org/wiki/File:FireStation_(10595492).jpg)" by Peter from Toronto, CC BY-SA 2.0; "[Toronto - ON - Fire and Marine Service](https://commons.wikimedia.org/wiki/File:Toronto_-_ON_-_Fire_and_Marine_Service.jpg)" by Taxiarchos228, FAL; "[Toronto FS 334 b](https://commons.wikimedia.org/wiki/File:Toronto_FS_334_b.JPG)" by Secondarywaltz, CC BY-SA 3.0; "[Toronto Fire Services Station 334](https://commons.wikimedia.org/wiki/File:Toronto_Fire_Services_Station_334.jpg)" by Hillelfrei, CC BY-SA 4.0; "[Toronto Fire and Marine Station 334, 2025](https://commons.wikimedia.org/wiki/File:Toronto_Fire_and_Marine_Station_334,_2025.jpg)" by Chicken4War, CC BY-SA 4.0; "[Toronto, November 12, 2023 - 180](https://commons.wikimedia.org/wiki/File:Toronto,_November_12,_2023_-_180.jpg)" by Another Believer, CC BY-SA 4.0; "[HTO Park from CN Tower](https://commons.wikimedia.org/wiki/File:HTO_Park_from_CN_Tower_5914223622.jpg)" by Lord of the Wings©, CC BY-SA 2.0 (the roofs)
- The boat: three photographs of 24 May 2022 by Geo Swan, CC0 ([1](https://commons.wikimedia.org/wiki/File:Toronto_fireboat_William_Lyon_Mackenzie,_2022_05_24_(52097802297).jpg), [2](https://commons.wikimedia.org/wiki/File:Toronto_fireboat_William_Lyon_Mackenzie,_2022_05_24_(52098829781).jpg), [3](https://commons.wikimedia.org/wiki/File:Toronto_fireboat_William_Lyon_Mackenzie,_2022_05_24_(52098829836).jpg)); "[The Fire Boat Wm Lyon McKenzie](https://commons.wikimedia.org/wiki/File:The_Fire_Boat_Wm_Lyon_McKenzie.jpg)" by Gary J. Wood, CC BY-SA 2.0; "[Fire Boat](https://commons.wikimedia.org/wiki/File:Fire_Boat_(8028264199).jpg)" by Tony Hisgett, CC BY 2.0; "[Toronto fireboats Sora and William Lyon Mackenzie](https://commons.wikimedia.org/wiki/File:Toronto_fireboats_Sora_and_William_Lyon_Mackenzie_-a.jpg)" by Robert Taylor, CC BY 2.0; "Fireboats moored at Fire Hall 324" [1](https://commons.wikimedia.org/wiki/File:Fireboats_moored_at_Fire_Hall_324,_2016_07_03_(1).JPG_-_panoramio.jpg) and [3](https://commons.wikimedia.org/wiki/File:Fireboats_moored_at_Fire_Hall_324,_2016_07_03_(3).JPG_-_panoramio.jpg) by OldYorkGuy, CC BY-SA 3.0

The boat is shown as in 2022, after her long boom had gone. The logo of the City on the wall and the crests on the funnels are left out. Guessed: the inside of the hall, the side towards the park south of the doors, the beam of the boat (6.1 m).

## Exhibition Fire Hall and Police Station (Fire Station 346), 90 Quebec Street

The model is written for this project (`src/models/landmarks/fire-346.ts`). Nothing of the photographs is in it; they were looked at and measured.

- Outline and height: City of Toronto, 3D Massing (2023, 2025), Open Government Licence – Toronto, and OpenStreetMap contributors, ODbL. Roofs: City of Toronto aerial photographs.
- "Fire Station, The EX (1223715883)" by Ian Muttoo, 2007, CC BY-SA 2.0, https://commons.wikimedia.org/wiki/File:Fire_Station,_The_EX_(1223715883).jpg
- "CNE Station" by SimonP, 2005, CC BY-SA 3.0, https://commons.wikimedia.org/wiki/File:CNE_Station.JPG
- "CNEFireTownTakenMay281918cropped", 1918, public domain, https://commons.wikimedia.org/wiki/File:CNEFireTownTakenMay281918cropped.jpg
- Archive photograph and history: Exhibition Place, Architecture Spotlight, https://www.explace.on.ca/about/story-heritage/architecture-spotlight/
- History: CNE Heritage, https://cneheritage.com/?p=1302, and Canada's Historic Places, Early Exhibition Buildings, https://historicplaces.ca/en/rep-reg/place-lieu.aspx?id=10470

## STACKT market, 28 Bathurst Street

The containers, their rooms, goods, plants and the winter pieces are written for this project (`src/models/landmarks/stackt*.ts`), the plan in `stackt-plan.ts`; `tools/data/stackt-room.ts` clears the ground. Nothing of the photographs is in them; they were looked at, and places, colours and heights were measured in them beside containers, which are 2.44 m wide and 6.06 or 12.19 m long. Shown as in summer 2026 and, from the middle of November to the beginning of March, as in the festival of the winter. The market is open; its lease was extended in June 2024 for ten years.

- Outline of the site, courts and ways: © OpenStreetMap contributors, ODbL ([around the market](https://www.openstreetmap.org/#map=19/43.64130/-79.40210)); boxes, stairs and terraces after aerial photographs that were looked at
- Rooms, opening hours, clubhouse, games and the map of the winter festival: the market's own pages, https://stacktmarket.com/visit/toronto/, https://stacktmarket.com/directory/, https://stacktmarket.com/leisure/ and https://stacktmarket.com/event/holiday-hills-stackt-rediscover-the-magic/ (looked at; no picture, sign or drawing of theirs is included)
- How it was built and by whom (LGA Architectural Partners, opened in April 2019): https://newatlas.com/architecture/stackt-lga-architectural-partners, https://urbannext.net/stackt-market/, https://ellisdon.com/projects/stackt-market
- The lease: https://www.businesswire.com/news/home/20240605215831/en/STACKT-Secures-10-Year-Lease-Extension-and-Expands-Nationally-with-New-Venture-STACKT%CB%A3, https://nowtoronto.com/culture/torontos-stackt-market-secures-decade-long-lease-extension-announces-canadian-expansion/

Looked at on Wikimedia Commons, not included:

- "Andrea Au Stackt Market" (May 2019) by Au.andrea, CC BY-SA 4.0, https://commons.wikimedia.org/wiki/File:Andrea_Au_Stackt_Market.jpg (the court: stacked and turned boxes, struts, stripes)
- "Vertical shot of Bathurst St (outside of STACKt market)" by TooMuchFrixion, CC BY-SA 4.0, https://commons.wikimedia.org/wiki/File:Vertical_shot_of_Bathurst_St_%28outside_of_STACKt_market%29.jpg (front on Bathurst Street)
- "Entrance to STACKT Market in Toronto, 2026", "Inside STACKT Market, Toronto 2026", "Inside STACKT Market looking west, Toronto 2026" (01 and 02), "Crowd of people at STACKT Market, Toronto 2026", "People at STACKT Market, Toronto 2026", "Interior of STACKT Market Clubhouse, Toronto 2026", "DJ Xavier Pineda at the STACKT Market Clubhouse, Toronto 2026", "MASA Mexico City Tacos stand, Toronto 2026", "Maison Perrier stand, STACKT Market Toronto 2026" and "Lucha libre stage and audience at STACKT Market, Toronto 2026 (01)" by Chicken4War, CC BY-SA 4.0, for example https://commons.wikimedia.org/wiki/File:Entrance_to_STACKT_Market_in_Toronto,_2026.jpg (gate, lane, sails, tables, clubhouse, stands)
- "Crokicurl ice and rocks" by Mmoreshead, CC BY-SA 4.0, https://commons.wikimedia.org/wiki/File:Crokicurl_ice_and_rocks.jpg (rings, pegs and discs of the ice game)

Left out: names, signs and goods of the tenants (they change with the season; the trades are the ones the market has), murals and works of art, for which there are patterns of our own, sponsors, the stage and ring of single events. Guessed: which trade is in which box, what stands on the shelves, the height of the lookout, the exact place of the stand and of the pieces of the winter.

## The elevators of the CN Tower

The model is written for this project (`src/models/landmarks/tower-lifts.ts`, `tower-top.ts`), and so are motor, bell and doors (`src/audio/hoist.ts`). Nothing of the photographs is in it; they were looked at.

- "Elevator Ride, CN Tower, Toronto, Ontario" ([29375405794](https://commons.wikimedia.org/wiki/File:Elevator_Ride,_CN_Tower,_Toronto,_Ontario_(29375405794).jpg), [29376507313](https://commons.wikimedia.org/wiki/File:Elevator_Ride,_CN_Tower,_Toronto,_Ontario_(29376507313).jpg), [29376508353](https://commons.wikimedia.org/wiki/File:Elevator_Ride,_CN_Tower,_Toronto,_Ontario_(29376508353).jpg), [29969154326](https://commons.wikimedia.org/wiki/File:Elevator_Ride,_CN_Tower,_Toronto,_Ontario_(29969154326).jpg)) and "[Elevator, CN Tower, Toronto, Ontario (29889589542)](https://commons.wikimedia.org/wiki/File:Elevator,_CN_Tower,_Toronto,_Ontario_(29889589542).jpg)" by Ken Lund, September 2016, CC BY-SA 2.0
- The ride as a film: "[Subindotorrecn](https://commons.wikimedia.org/wiki/File:Subindotorrecn.ogv)" by Andrevruas, 2013, CC BY-SA 3.0
- Speed, time and the glass in the floor: CN Tower, https://www.cntower.ca

Guessed: how rails and brackets are laid out, the place of the counterweights, the panels inside. The cabins run at up to 24 km/h, not at the 22 km/h that are given, so that the ride takes the 58 seconds that are given as well although it starts and stops softly.

## Drawn for this project

- The painted wall on the back of the Gooderham Building is a simplified drawing of its own, not a copy of the 1980 mural.
- The footbridge Puente de Luz is a simplified model of the bridge by Francisco Gazitúa. Gantries, masts and huts in the rail yard stand roughly where aerial photographs show them; nothing is copied from the photographs.
- The steel columns beside Scotiabank Arena are a simplified stand-in for the sculpture on the square.
- The golden spectators on the north corners of the Rogers Centre are simplified models of our own after The Audience (1989) by Michael Snow. The badge on the ball cap is left plain.
- The boards on the landmarks show invented brands. Real names of buildings appear as plain lettering.
- The petrol stations are simplified models. They show the colours of the companies and their names in plain type, no emblems; the small signs on them carry invented or general words, and prices are examples.
- The sculptures of the Princes' Gates (Victory by Charles D. McKechnie, 1927, shown as in the copy of 1987, and the figures, horses, arms and fountains around her) are modelled by hand in tools/landmarks/sculpt after photographs; nothing is scanned, and no picture is part of them. Place and outline come from OpenStreetMap (ODbL), the height of 27.2 m from the City's 3D massing (Open Government Licence – Toronto).
- The angel of the Shrine Peace Memorial (Charles Keck, 1930), her globe and the sphinxes are modelled by hand in tools/landmarks/sculpt/peace.ts after photographs; nothing is scanned, and no picture is part of them. The words on seat and tablet follow the photographs and the [record of Veterans Affairs Canada](https://www.veterans.gc.ca/en/node/155983). Places of island, basin and jets come from OpenStreetMap (ODbL); that there are three sphinxes is worked out from two views of them.
- BMO Field: outlines, seating blocks and heights © OpenStreetMap contributors (ODbL), `src/models/landmarks/stadium-data.ts`. The name stands in plain letters; no badge, no sponsor's artwork.
- The rides, booths and stands of the fair (`src/models/fair`) are drawn from scratch; the names on them are invented or say what is sold.
- The shields on the attic of Union Station stay blank: the railway emblems carved on them are left out. The names of the railways and of the station appear in plain lettering.
- The platforms of Union Station lie where OpenStreetMap has them. Their looks and those of the airport train's hall follow photographs on Wikimedia Commons, which were only looked at: "UP Express Station at Toronto Union Station, November 13 2026" (CC BY-SA 4.0), "UP EXPRESS Union DSC 1868" (CC BY-SA 4.0), "UPX's Union Station and train from SkyWalk" (CC BY 2.0), "Toronto Union Station train shed" (CC BY 2.0), "View from platform 3, inside Union Station" (public domain). The hall carries its name in plain letters, no emblem.
- The carving on the Legislative Building is worked out by a formula: knots and leaves instead of the coats of arms, faces and beasts of the real one. The bronzes in Queen's Park are plain figures in a similar posture, without a likeness and without names.
- The painted wall of the schools at Canoe Landing shows a pattern of our own in similar colours, not the mural that is there. The floats, the canoe and the benches in the park are simplified forms after the works by Douglas Coupland. The posters on the pillars at Dan Leckie Way are left out.
- The churches are models of our own. Their plans, eaves, ridges, towers and, at St. Michael's, the single windows follow the City of Toronto's 3D Massing 2026 (Open Government Licence – Toronto). Looks follow photographs that were only looked at; nothing of them is in the textures.
  - St. Michael's Cathedral Basilica: photographs on Wikimedia Commons, https://commons.wikimedia.org/wiki/File:Stmichaelscathedral_toronto1.jpg , https://commons.wikimedia.org/wiki/File:2018_-_St._Michael%27s_Cathedral_Basilica_-_01.jpg , https://commons.wikimedia.org/wiki/File:Cathedral_Sunset_(2764297068).jpg , https://commons.wikimedia.org/wiki/File:Church,_east_side.jpg
  - Metropolitan United Church: City of Toronto by-law 1250-2007 with the description of the building, https://www.toronto.ca/legdocs/bylaws/2007/law1250.pdf ; views in The Canadian Encyclopedia, https://thecanadianencyclopedia.ca/en/article/metropolitan-methodist-church , and on https://www.waymarking.com/waymarks/WM8YH7_Metropolitan_United_Church_Toronto_Ontario_Canada . Heights on the south front are worked out from a frontal photograph of 2019, https://commons.wikimedia.org/wiki/File:Metropolitan_United_Church_DSCF0180.jpg , with the surveyed tips of the tower as the scale.
  - Jarvis Street Baptist Church: City of Toronto by-law 281-1999 with the description of the building, https://www.toronto.ca/legdocs/bylaws/1999/law0281.htm ; view from the corner on https://tocityscapes.com/tag/jarvisstbaptistchurch . The survey has no spire: its height is scaled from that photograph.
  - St. George's Greek Orthodox Church: the City's heritage report on 115 Bond Street with its description and photographs, https://www.toronto.ca/legdocs/mmis/2017/te/bgrd/backgroundfile-99157.pdf . The mosaic over the door is a plain drawing of our own, not a copy.
  - First Evangelical Lutheran Church: outline from OpenStreetMap; photographs on https://www.waymarking.com/waymarks/wmCY71 .
  - All Saints Church-Community Centre: photographs on https://allsaintstoronto.com/who-we-are/our-history/ , https://designworkshop.ca/work/all-saints-church-community-centre and in https://www.toronto.ca/legdocs/mmis/2016/pg/bgrd/backgroundfile-94034.pdf ; designation of 1980, https://www.heritagetrust.on.ca/oha/details/file?id=2640 .
  - Church of the Holy Trinity: photographs on https://www.waymarking.com/waymarks/WM8VH0_THE_CHURCH_OF_THE_HOLY_TRINITY_1847_Toronto , https://www.doorsopenontario.on.ca/toronto/church-of-the-holy-trinity and https://tclf.org/landscapes/trinity-square ; the turrets' height and the ridge from the City's survey, the heights between them scaled from the frontal view there.
  - Cathedral Church of St. James: photographs on Wikimedia Commons, https://commons.wikimedia.org/wiki/File:NE_corner_of_Church_and_King,_2014_07_06_(2).JPG_-_panoramio.jpg , https://commons.wikimedia.org/wiki/File:Cathedral_Church_of_St._James_(54589536702).jpg , https://commons.wikimedia.org/wiki/File:Cathedral_Church_of_St._James_(54590607164).jpg , https://commons.wikimedia.org/wiki/File:2018_-_The_Cathedral_Church_of_St._James_-_03.jpg .
- Old City Hall: colours of the stone, the grey roofs, clock, belfry and the lights at night follow photographs on Wikimedia Commons that were only looked at; nothing of them is in the textures: https://commons.wikimedia.org/wiki/File:Old_city_hall_-night.jpg (CC BY-SA 3.0), https://commons.wikimedia.org/wiki/File:Gargoyle_peering_down_on_Queen_Street.jpg (Bryce Edwards, CC BY 2.0), https://commons.wikimedia.org/wiki/File:Lights_on_old_city_hall.jpg (Robert Taylor, CC BY 2.0), https://commons.wikimedia.org/wiki/File:Old_City_Hall_Toronto_(8029598479).jpg and https://commons.wikimedia.org/wiki/File:Old_City_Hall_Toronto_2_(8029601449).jpg (Tony Hisgett, CC BY 2.0), https://commons.wikimedia.org/wiki/File:Old_Toronto_City_Hall_and_York_County_Court_House.JPG (Milind Gharat, CC BY-SA 3.0).
Ontario Legislative Building and Queen's Park. The outline and the parts come from OpenStreetMap, the wings and roofs also from the 3D Massing; the heights of the south front, the four towers and the great roof were worked out from the photographs below by measuring angles in them, because the Massing has the middle of the building in a wrong place:

- A J Butler, "Ontario Legislature viewed from UC Tower, University of Toronto, 1987 - panoramio", CC BY 3.0, https://commons.wikimedia.org/wiki/File:Ontario_Legislature_viewed_from_UC_Tower,_University_of_Toronto,_1987_-_panoramio.jpg
- Daderot, "North facade, Ontario Legislative Building - Toronto, Canada - DSC00229", CC0, https://commons.wikimedia.org/wiki/File:North_facade,_Ontario_Legislative_Building_-_Toronto,_Canada_-_DSC00229.jpg
- DXR, "Ontario Legislative Building, Toronto, South view 20170417 1", CC BY-SA 4.0, https://commons.wikimedia.org/wiki/File:Ontario_Legislative_Building,_Toronto,_South_view_20170417_1.jpg
- Sarbjit Bahga, "Legislative Assembly of Ontario, Toronto. View from north-east", CC BY-SA 4.0, https://commons.wikimedia.org/wiki/File:Legislative_Assembly_of_Ontario,_Toronto._View_from_north-east.jpg
- Sarbjit Bahga, "Legislative Assembly of Ontario, Toronto. View from north-west", CC BY-SA 4.0, https://commons.wikimedia.org/wiki/File:Legislative_Assembly_of_Ontario,_Toronto._View_from_north-west.jpg
- Dillan Payne, "Ontario Legislative Building, August 26 2025 (01)", CC BY-SA 4.0, https://commons.wikimedia.org/wiki/File:Ontario_Legislative_Building,_August_26_2025_(01).jpg
- Dillan Payne, "Ontario Legislative Building, May 22 2026", CC BY-SA 4.0, https://commons.wikimedia.org/wiki/File:Ontario_Legislative_Building,_May_22_2026.jpg
- Dillan Payne, "Ontario Legislative Building - Front Entrance Arches, October 12 2026", CC BY-SA 4.0, https://commons.wikimedia.org/wiki/File:Ontario_Legislative_Building_-_Front_Entrance_Arches,_October_12_2026.jpg
- Dillan Payne, "Ontario Legislative Building - East Wing Exterior, October 12 2026", CC BY-SA 4.0, https://commons.wikimedia.org/wiki/File:Ontario_Legislative_Building_-_East_Wing_Exterior,_October_12_2026.jpg
- Dillan Payne, "Ontario Legislative Building - West Wing Exterior, October 12 2026", CC BY-SA 4.0, https://commons.wikimedia.org/wiki/File:Ontario_Legislative_Building_-_West_Wing_Exterior,_October_12_2026.jpg
- https://en.wikipedia.org/wiki/Ontario_Legislative_Building (dates, architects, fire of 1909, lease of the park)

- The carving on the Legislative Building is worked out by a formula: knots and leaves instead of the coats of arms, faces and beasts of the real one. The bronzes in Queen's Park are plain figures in a similar posture, without a likeness and without names.

Royal Ontario Museum. The leaning planes of the Crystal were worked out from the photographs below: the places of the cameras and the corners of the planes together, by measuring the same points in up to eight pictures, checked against the City's 3D Massing. The old wings take their outline from the Massing and OpenStreetMap and their heights and windows from the same pictures. Shown is the state of 2021: the entrance on Bloor Street has been under reconstruction since 2024 and is to open again in 2027 (https://www.rom.on.ca/about-rom/openrom). The carving round the entrance on Queen's Park is of our own drawing and does not copy the reliefs of 1933:

- Aptd, "Crystal.view.from.west", CC BY-SA 4.0, https://commons.wikimedia.org/wiki/File:Crystal.view.from.west.JPG
- Ian Irving from Toronto, Canada, "ROM Crystal East", CC BY 2.0, https://commons.wikimedia.org/wiki/File:ROM_Crystal_East.jpg
- Owen Byrne, "ROM view looking southeast", CC BY 2.0, https://commons.wikimedia.org/wiki/File:ROM_view_looking_southeast.jpg
- Mb1000 at English Wikipedia, "ROM Crystal", Public domain, https://commons.wikimedia.org/wiki/File:ROM_Crystal.jpg
- Pemolo, "Exterior of the Royal Ontario Museum, March 2010", CC BY-SA 3.0, https://commons.wikimedia.org/wiki/File:Exterior_of_the_Royal_Ontario_Museum,_March_2010.jpg
- Maksim Sokolov (maxergon.com), "Queen's Park Entrance of the Royal Ontario Museum", CC BY-SA 4.0, https://commons.wikimedia.org/wiki/File:Queen%27s_Park_Entrance_of_the_Royal_Ontario_Museum.jpg
- Ken Lund from Reno, Nevada, USA, "Royal Ontario Museum, Toronto, Ontario (29376605293)", CC BY-SA 2.0, https://commons.wikimedia.org/wiki/File:Royal_Ontario_Museum,_Toronto,_Ontario_(29376605293).jpg
- Jim.henderson, "Weston (east) entrance ROM 2023 jeh", CC BY 4.0, https://commons.wikimedia.org/wiki/File:Weston_(east)_entrance_ROM_2023_jeh.jpg
- Dillan Payne, "The Royal Ontario Museum, June 24 2025 (01)", CC BY-SA 4.0, https://commons.wikimedia.org/wiki/File:The_Royal_Ontario_Museum,_June_24_2025_(01).jpg
- Maksim Sokolov (Maxergon), "Royal Ontario Museum in Fall 2021", CC BY-SA 4.0, https://commons.wikimedia.org/wiki/File:Royal_Ontario_Museum_in_Fall_2021.jpg
- Wladyslaw, "Exterior of the Michael Lee-Chin Crystal, September 2008", CC BY-SA 3.0, https://commons.wikimedia.org/wiki/File:Exterior_of_the_Michael_Lee-Chin_Crystal,_September_2008.jpg
- Maksim Sokolov (Maxergon), "Staircase of the Michael Lee-Chin Crystal", CC BY-SA 4.0, https://commons.wikimedia.org/wiki/File:Staircase_of_the_Michael_Lee-Chin_Crystal.jpg
- JasonParis from Toronto, Canada, "Nuit Blanche Toronto (5048324555)", CC BY 2.0, https://commons.wikimedia.org/wiki/File:Nuit_Blanche_Toronto_(5048324555).jpg
- Tony Hisgett from Birmingham, UK, "Royal Ontario Museum 2 (8032232645)", CC BY 2.0, https://commons.wikimedia.org/wiki/File:Royal_Ontario_Museum_2_(8032232645).jpg
- John, "ROM interior", CC BY-SA 2.0, https://commons.wikimedia.org/wiki/File:ROM_interior.jpg
- Raysonho, "MichaelLee-ChinCrystalEntrance", CC0, https://commons.wikimedia.org/wiki/File:MichaelLee-ChinCrystalEntrance.jpg

University of Toronto, the north, west and east of the St. George campus. All of it is drawn from scratch: outlines come from OpenStreetMap, heights and roofs from the City's 3D Massing 2026, looks from the photographs named below, which were only looked at; nothing of them is in the textures. No crests, no inscriptions; carving is left as plain blocks. Sides that no photograph shows are built in the manner of the others.

Robarts Library with the Fisher library and Robarts Common:

- squirrel brand from toronto, Kanada, "End of the day in Toronto", CC BY 2.0, https://commons.wikimedia.org/wiki/File:End_of_the_day_in_Toronto.jpg
- Maksim Sokolov (maxergon.com), "John P. Robarts Research Library", CC BY-SA 4.0, https://commons.wikimedia.org/wiki/File:John_P._Robarts_Research_Library.jpg
- Maksim Sokolov (maxergon.com), "Looking up at John P. Robarts Research Library building", CC BY-SA 4.0, https://commons.wikimedia.org/wiki/File:Looking_up_at_John_P._Robarts_Research_Library_building.jpg
- Jean.paul.xiao, "Robarts summer", CC BY-SA 3.0, https://commons.wikimedia.org/wiki/File:Robarts_summer.jpg
- Maksim Sokolov (Maxergon), "Robarts Research Library, Toronto", CC BY-SA 4.0, https://commons.wikimedia.org/wiki/File:Robarts_Research_Library,_Toronto.jpg
- Daamoy, "Robarts Library viewed from 13th floor", CC BY-SA 4.0, https://commons.wikimedia.org/wiki/File:Robarts_Library_viewed_from_13th_floor.JPG
- Maksim Sokolov (maxergon.com), "Fragment of Robarts Research Library in early May", CC BY-SA 4.0, https://commons.wikimedia.org/wiki/File:Fragment_of_Robarts_Research_Library_in_early_May.jpg
- 松林 Ｌ, "Another image of St. George Street", CC BY 2.0, https://commons.wikimedia.org/wiki/File:Another_image_of_St._George_Street.jpg
- A J Butler, "Robart's Library - panoramio", CC BY 3.0, https://commons.wikimedia.org/wiki/File:Robart%27s_Library_-_panoramio.jpg
- https://en.wikipedia.org/wiki/Robarts_Library , https://www.archdaily.com/605338 and https://www.acotoronto.ca (building 1604) for dates, plan and materials

Soldiers' Tower and Hart House:

- JustSomePics, "U of T Soldiers Tower mem1418 2", CC BY-SA 3.0, https://commons.wikimedia.org/wiki/File:U_of_T_Soldiers_Tower_mem1418_2.jpg
- Ken Lund, "Soldiers' Tower, University of Toronto, Toronto, Ontario (30003263655)", CC BY-SA 2.0, https://commons.wikimedia.org/wiki/File:Soldiers%27_Tower,_University_of_Toronto,_Toronto,_Ontario_(30003263655).jpg
- Ken Eckert, "Soldier's Tower Ceiling, University of Toronto, Canada", CC BY-SA 4.0, https://commons.wikimedia.org/wiki/File:Soldier%27s_Tower_Ceiling,_University_of_Toronto,_Canada.jpg
- Ivan Hernández, "Harthouse toronto", CC BY 2.0, https://commons.wikimedia.org/wiki/File:Harthouse_toronto.jpg
- marc falardeau, "Hart House, University of Toronto - April 2011", CC BY 2.0, https://commons.wikimedia.org/wiki/File:Hart_House,_University_of_Toronto_-_April_2011.jpg
- A J Butler, "Hart House viewed from UC Tower, University of Toronto, 1987 - panoramio", CC BY 3.0, https://commons.wikimedia.org/wiki/File:Hart_House_viewed_from_UC_Tower,_University_of_Toronto,_1987_-_panoramio.jpg
- Blok 70, "Hart House (University of Toronto) - south entrance and facade view (23430892043)", CC BY 2.0, https://commons.wikimedia.org/wiki/File:Hart_House_(University_of_Toronto)_-_south_entrance_and_facade_view_(23430892043).jpg
- Ken Lund, "Hart House, University of Toronto, Toronto, Ontario (29375659014)", CC BY-SA 2.0, https://commons.wikimedia.org/wiki/File:Hart_House,_University_of_Toronto,_Toronto,_Ontario_(29375659014).jpg
- Ken Lund, "Hart House, University of Toronto, Toronto, Ontario (29375659434)", CC BY-SA 2.0, https://commons.wikimedia.org/wiki/File:Hart_House,_University_of_Toronto,_Toronto,_Ontario_(29375659434).jpg
- Ken Lund, "Hart House, University of Toronto, Toronto, Ontario (30003264235)", CC BY-SA 2.0, https://commons.wikimedia.org/wiki/File:Hart_House,_University_of_Toronto,_Toronto,_Ontario_(30003264235).jpg
- Maksim Sokolov, "A view from the Back Campus of the University of Toronto", CC BY-SA 4.0, https://commons.wikimedia.org/wiki/File:A_view_from_the_Back_Campus_of_the_University_of_Toronto.jpg

Daniels Building, 1 Spadina Crescent:

- GTD Aquitaine, "CLRVs on Spadina", public domain, https://commons.wikimedia.org/wiki/File:CLRVs_on_Spadina.jpg
- James Esson, "Knox College, Toronto (I0021642)", public domain, https://commons.wikimedia.org/wiki/File:Knox_College,_Toronto_(I0021642).jpeg
- SchwerinG, "1spadinacres", CC BY-SA 3.0, https://commons.wikimedia.org/wiki/File:1spadinacres.jpg
- unnamed photographer, "Knox College, Toronto (I0021691)", public domain, https://commons.wikimedia.org/wiki/File:Knox_College,_Toronto_(I0021691).jpeg
- Danielle Scott, "The Spadina street car line has a separate right of way", CC BY-SA 2.0, https://commons.wikimedia.org/wiki/File:The_Spadina_street_car_line_has_a_separate_right_of_way.jpg
- Vladislav Litvinov, "View to Daniels Building from the Department of Physics building of University of Toronto", CC0, https://commons.wikimedia.org/wiki/File:View_to_Daniels_Building_from_the_Department_of_Physics_building_of_University_of_Toronto.jpg
- https://www.e-architect.com, page on the Daniels Building, for the new northern part

Trinity College:

- Maksim Sokolov (maxergon.com), "Trinity College, Toronto", CC BY-SA 4.0, https://commons.wikimedia.org/wiki/File:Trinity_College,_Toronto.jpg
- Wachowich (assumed), "Doorstostrachaninwinter", public domain, https://commons.wikimedia.org/wiki/File:Doorstostrachaninwinter.jpg
- Maksim Sokolov (maxergon.com), "Trinity College Window", CC BY-SA 4.0, https://commons.wikimedia.org/wiki/File:Trinity_College_Window.jpg
- Wachowich (assumed), "Fatherstoweronwintersnight", public domain, https://commons.wikimedia.org/wiki/File:Fatherstoweronwintersnight.jpg
- Robert Taylor, "Trinity College Quadrangle Toronto", CC BY 2.0, https://commons.wikimedia.org/wiki/File:Trinity_College_Quadrangle_Toronto.jpg

Victoria College (Old Vic) and Emmanuel College with the Birge-Carnegie library:

- Maksim Sokolov (Maxergon), "The Old Vic, Toronto", CC BY-SA 4.0, https://commons.wikimedia.org/wiki/File:The_Old_Vic,_Toronto.jpg
- Ivan Hernández, "Vic uoft", CC BY 2.0, https://commons.wikimedia.org/wiki/File:Vic_uoft.jpg
- Maksim Sokolov (maxergon.com), "The Old Vic through an arch", CC BY-SA 4.0, https://commons.wikimedia.org/wiki/File:The_Old_Vic_through_an_arch.jpg
- SimonP, "Emmanuel College, University of Toronto", CC BY-SA 3.0, https://commons.wikimedia.org/wiki/File:Emmanuel_College,_University_of_Toronto.jpg
- Jeff Hitchcock, "Emmanuel College (37284563590)", CC BY 2.0, https://commons.wikimedia.org/wiki/File:Emmanuel_College_(37284563590).jpg

St. Basil's Church and Odette Hall:

- VV Nincic, "Bay Street at Irwin Avenue west view looking from 1033 Bay St building (33516547021)", CC BY 2.0, https://commons.wikimedia.org/wiki/File:Bay_Street_at_Irwin_Avenue_west_view_looking_from_1033_Bay_St_building_(33516547021).jpg
- Pjposullivan, "St. Basil's Church, Toronto, southeastern side", CC BY-SA 3.0, https://commons.wikimedia.org/wiki/File:St._Basil%27s_Church,_Toronto,_southeastern_side.JPG
- Pjposullivan, "St. Basil's Church, Toronto, west side", CC BY-SA 3.0, https://commons.wikimedia.org/wiki/File:St._Basil%27s_Church,_Toronto,_west_side.JPG
- Kenn Chaplin, "StBasilsChurch toronto", CC BY-SA 2.0, https://commons.wikimedia.org/wiki/File:StBasilsChurch_toronto.jpg
- MarcusObal, "St. Basil's Church at the University of Toronto", CC BY-SA 3.0, https://commons.wikimedia.org/wiki/File:St._Basil%27s_Church_at_the_University_of_Toronto.JPG
- Jason F. Voll, "St. Basil's Catholic Church, Toronto - panoramio", CC BY-SA 3.0, https://commons.wikimedia.org/wiki/File:St._Basil%27s_Catholic_Church,_Toronto_-_panoramio.jpg

Leslie Dan Pharmacy Building:

- Taxiarchos228, "Toronto - ON - Leslie L. Dan Pharmacy Building", CC BY 3.0, https://commons.wikimedia.org/wiki/File:Toronto_-_ON_-_Leslie_L._Dan_Pharmacy_Building.jpg

Varsity Stadium and Varsity Arena:

- Maksim Sokolov (maxergon.com), "Varsity Stadium, Toronto", CC BY-SA 4.0, https://commons.wikimedia.org/wiki/File:Varsity_Stadium,_Toronto.jpg
- Cmm3, "2021 Red and Blue Bowl (03)", CC BY-SA 4.0, https://commons.wikimedia.org/wiki/File:2021_Red_and_Blue_Bowl_(03).jpg
- DoubleBlue, "Lions at Varsity Blues 2008", CC BY-SA 3.0, https://commons.wikimedia.org/wiki/File:Lions_at_Varsity_Blues_2008.jpg
- Can Pac Swire, "Varsity Stadium, U of T St. George (4448136129)", CC BY-SA 2.0, https://commons.wikimedia.org/wiki/File:Varsity_Stadium,_U_of_T_St._George_(4448136129).jpg
- SimonP, "Varsity Centre", CC BY-SA 3.0, https://commons.wikimedia.org/wiki/File:Varsity_Centre.JPG
- Cmm3, "2021 Red and Blue Bowl (06)", CC BY-SA 4.0, https://commons.wikimedia.org/wiki/File:2021_Red_and_Blue_Bowl_(06).jpg
- Ibagli, "Presentation of Colours consecration", public domain, https://commons.wikimedia.org/wiki/File:Presentation_of_Colours_consecration.JPG
- GTD Aquitaine, "Varsity Centre Toronto", public domain, https://commons.wikimedia.org/wiki/File:Varsity_Centre_Toronto.jpg
- Fiona C, "Varsity running track Toronto 2010", CC BY 2.0, https://commons.wikimedia.org/wiki/File:Varsity_running_track_Toronto_2010.jpg
- B Sutherland, "Varsity Stadium, University of Toronto (5769852483)", CC0, https://commons.wikimedia.org/wiki/File:Varsity_Stadium,_University_of_Toronto_(5769852483).jpg

Massey College:

- Maksim Sokolov (maxergon.com), "Massey College, University of Toronto", CC BY-SA 4.0, https://commons.wikimedia.org/wiki/File:Massey_College,_University_of_Toronto.jpg
- Ilnyckyj, "Free-Massey-quad-at-night", CC0, https://commons.wikimedia.org/wiki/File:Free-Massey-quad-at-night.jpg
- Joey Coleman, "Massey College in the University of Toronto - 51288423406", CC BY-SA 2.0, https://commons.wikimedia.org/wiki/File:Massey_College_in_the_University_of_Toronto_-_51288423406.jpg
- Joey Coleman, "Massey College in the University of Toronto", CC BY-SA 2.0, https://commons.wikimedia.org/wiki/File:Massey_College_in_the_University_of_Toronto.jpg

Exam Centre, McCaul Street:

- SimonP, "Exam Centre", CC BY-SA 3.0, https://commons.wikimedia.org/wiki/File:Exam_Centre.JPG
- Loozrboy, "Exam Centre (3558082299)", CC BY-SA 2.0, https://commons.wikimedia.org/wiki/File:Exam_Centre_(3558082299).jpg

Sidney Smith Hall, Bahen Centre, Myhal Centre and Rotman School of Management:

- SimonP, "Sidney Smith Hall", CC BY-SA 3.0, https://commons.wikimedia.org/wiki/File:Sidney_Smith_Hall.JPG
- Robert B. Moffatt, "Sidney Smith Hall, University of Toronto, John B. Parkin Associates", CC BY-SA 2.0, https://commons.wikimedia.org/wiki/File:Sidney_Smith_Hall,_University_of_Toronto,_John_B._Parkin_Associates.jpg
- stu_spivack, "University of Toronto (3153159899)", CC BY-SA 2.0, https://commons.wikimedia.org/wiki/File:University_of_Toronto_(3153159899).jpg
- Nat, "Sid Smith Building, University of Toronto", CC BY-SA 3.0, https://commons.wikimedia.org/wiki/File:Sid_Smith_Building,_University_of_Toronto.jpg
- Sabrerider, "Bahen Front View", CC BY-SA 3.0, https://commons.wikimedia.org/wiki/File:Bahen_Front_View.jpg
- Raysonho, "EngineeringScienceBahenBuilding", CC0, https://commons.wikimedia.org/wiki/File:EngineeringScienceBahenBuilding.jpg
- 松林 Ｌ, "Bahen centre (1776417440)", CC BY 2.0, https://commons.wikimedia.org/wiki/File:Bahen_centre_(1776417440).jpg
- Maksim Sokolov, "A view at the University of Toronto (at the Myhal Centre)", CC BY-SA 4.0, https://commons.wikimedia.org/wiki/File:A_view_at_the_University_of_Toronto_(at_the_Myhal_Centre).jpg
- Jason Zhang, "Myhal Centre south facade, October 2023", CC BY 4.0, https://commons.wikimedia.org/wiki/File:Myhal_Centre_south_facade,_October_2023.jpg
- SimonP, "Rotman School", CC BY-SA 3.0, https://commons.wikimedia.org/wiki/File:Rotman_School.JPG
- B Sutherland, "Rotman School of Management building", CC0, https://commons.wikimedia.org/wiki/File:Rotman_School_of_Management_building.jpg
- Sergei Mutovkin, "Rotman building, UofT (2001) (50944910028)", CC BY 2.0, https://commons.wikimedia.org/wiki/File:Rotman_building,_UofT_(2001)_(50944910028).jpg
- https://urbantoronto.ca/news/2012/05/photo-day-kpmbs-expansion-rotman-school.5625 (street front of the addition of 2012)

University of Toronto, St. George campus. Outlines, parts and heights from OpenStreetMap and the City's 3D Massing; the fronts were measured in the photographs below, which were only looked at: nothing of them is in the models or textures.

- GoginkLobabi, "Toronto University College 1", CC BY-SA 4.0, https://commons.wikimedia.org/wiki/File:Toronto_University_College_1.jpg
- Maksim Sokolov (maxergon.com), "University College Portal (University of Toronto)", CC BY-SA 4.0, https://commons.wikimedia.org/wiki/File:University_College_Portal_(University_of_Toronto).jpg
- Ken Eckert, "University College Lawn, University of Toronto, Canada", CC BY-SA 4.0, https://commons.wikimedia.org/wiki/File:University_College_Lawn,_University_of_Toronto,_Canada.jpg
- Rémi Carreiro from Toronto, Canada, "University college toronto quad", CC BY-SA 2.0, https://commons.wikimedia.org/wiki/File:University_college_toronto_quad.jpg
- Richard Ha, "Pride at University College, Toronto", CC BY 2.0, https://commons.wikimedia.org/wiki/File:Pride_at_University_College,_Toronto.jpg
- Nat, "University College, University of Toronto", CC BY-SA 3.0, https://commons.wikimedia.org/wiki/File:University_College,_University_of_Toronto.jpg
- Benson Kua from Toronto, Canada, "Spectators - Toronto 2010", CC BY-SA 2.0, https://commons.wikimedia.org/wiki/File:Spectators_-_Toronto_2010.jpg
- Jiaqian AirplaneFan, "The University of Toronto - panoramio", CC BY 3.0, https://commons.wikimedia.org/wiki/File:The_University_of_Toronto_-_panoramio.jpg
- Sarbjit Bahga, "St. George College. View from east", CC BY-SA 4.0, https://commons.wikimedia.org/wiki/File:St._George_College._View_from_east.jpg (creeper on the buttresses)
- https://en.wikipedia.org/wiki/University_College,_Toronto (dates, architects, fire of 1890)
- The carving of the portal of University College is worked out by formulas: beads, scallops, zigzags and plain bosses instead of the real scrolls and arms. The rooms behind the west range, the library wing of 1964 and the sides nobody photographed are simplified.

Convocation Hall, Simcoe Hall and King's College Circle:

- ?? ? from Toronto, Canada, "Convocation Hall in Toronto", CC BY 2.0, https://commons.wikimedia.org/wiki/File:Convocation_Hall_in_Toronto.jpg
- Nat, "Simcoehall", CC BY-SA 3.0, https://commons.wikimedia.org/wiki/File:Simcoehall.JPG
- Ryan Tir from Vaughan, ON, Canada, "Toronto Time", CC BY 2.0, https://commons.wikimedia.org/wiki/File:Toronto_Time.jpg
- 天王星, "多伦多大学广场 - panoramio", CC BY-SA 3.0, https://commons.wikimedia.org/wiki/File:%E5%A4%9A%E4%BC%A6%E5%A4%9A%E5%A4%A7%E5%AD%A6%E5%B9%BF%E5%9C%BA_-_panoramio.jpg
- 天王星, "多伦多大学花坛 - panoramio", CC BY-SA 3.0, https://commons.wikimedia.org/wiki/File:%E5%A4%9A%E4%BC%A6%E5%A4%9A%E5%A4%A7%E5%AD%A6%E8%8A%B1%E5%9D%9B_-_panoramio.jpg
- Reading Tom from Reading, UK, "University of Toronto (2936331784)", CC BY 2.0, https://commons.wikimedia.org/wiki/File:University_of_Toronto_(2936331784).jpg
- Jeff Hitchcock, "Simcoe Hall (University of Toronto) (1)", CC BY 2.0, https://commons.wikimedia.org/wiki/File:Simcoe_Hall_(University_of_Toronto)_(1).jpg
- City of Toronto, notice of intention to designate Simcoe Hall and Convocation Hall, 2026, with photographs of 2025 (state and colour of the brick, west side, roofs): https://www.toronto.ca/legdocs/mmis/2026/pb/bgrd/backgroundfile-289429.pdf
- The circle as it is since 2024: https://updc.utoronto.ca/project/the-landmark-project/ , https://www.mvvainc.com/projects/university-of-toronto , https://www.kpmb.com/project/landscape-of-landmark-quality-university-of-toronto/ , https://www.azuremagazine.com/article/university-of-toronto-landscape-kpmb-mvva/ and https://president.utoronto.ca/the-landmark-project-realizes-a-bold-new-vision-for-one-of-u-of-ts-most-iconic-spaces/
- No free photograph shows the finished circle as a whole: the places of beds, seats, lamps and trees follow the map and the descriptions, their exact form is a guess.

Knox College and the Prichard Alumni House:

- Maksim Sokolov (maxergon.com), "Window of Knox College, Toronto (monochrome version)", CC BY-SA 4.0, https://commons.wikimedia.org/wiki/File:Window_of_Knox_College,_Toronto_(monochrome_version).jpg
- Maksim Sokolov (maxergon.com), "Window of Knox College, Toronto", CC BY-SA 4.0, https://commons.wikimedia.org/wiki/File:Window_of_Knox_College,_Toronto.jpg
- Glogger, "Knox College", CC BY-SA 3.0, https://commons.wikimedia.org/wiki/File:Knox_College.jpg
- R Prazeres, "Knox College DSCF0687", CC BY-SA 4.0, https://commons.wikimedia.org/wiki/File:Knox_College_DSCF0687.jpg
- The original uploader was Nephron at English Wikipedia ., "Knox College 5218", CC BY-SA 3.0, https://commons.wikimedia.org/wiki/File:Knox_College_5218.jpg
- Ivan Hernández from Toronto, Canada, "Knoxcollege toronto2", CC BY 2.0, https://commons.wikimedia.org/wiki/File:Knoxcollege_toronto2.jpg
- 松林 Ｌ, "A view from UofT", CC BY 2.0, https://commons.wikimedia.org/wiki/File:A_view_from_UofT.jpg
- Raysonho @ Open Grid Scheduler / Grid Engine, "RobertPrichardAlumniHouse", CC0, https://commons.wikimedia.org/wiki/File:RobertPrichardAlumniHouse.jpg
- The sides of Knox College towards its courts and the sides and back of the Alumni House are guessed.

Medical Sciences Building:

- David Van Horn from Boston, MA, USA, "University Sculpture Toronto 2010", CC BY 2.0, https://commons.wikimedia.org/wiki/File:University_Sculpture_Toronto_2010.jpg
- bobistraveling, "2 Towers at 5 Kings College Cir Toronto CA 2036 (4025447349)", CC BY 2.0, https://commons.wikimedia.org/wiki/File:2_Towers_at_5_Kings_College_Cir_Toronto_CA_2036_(4025447349).jpg
- City of Toronto, notice of intention to designate 1 King's College Circle, 2025, with photographs of 2023 and 2025: https://www.toronto.ca/legdocs/mmis/2025/pb/bgrd/backgroundfile-259202.pdf
- City of Toronto, report on alterations, 2026 (aerial view, west wing): https://www.toronto.ca/legdocs/mmis/2026/pb/bgrd/backgroundfile-286558.pdf
- The relief on the concrete panels is a pattern of our own in the same spirit; the sculpture of concrete before it, "Helix of Life" by Ted Bieler, stands there in a simplified form of its own.

Gerstein library:

- author named on the page, "GersteinScienceLibraryUniversityOfTorontoCanada", CC BY-SA 3.0, https://commons.wikimedia.org/wiki/File:GersteinScienceLibraryUniversityOfTorontoCanada.JPG
- Sarbjit Bahga, "Entrance to Sigmund Samuel Library", CC BY-SA 4.0, https://commons.wikimedia.org/wiki/File:Entrance_to_Sigmund_Samuel_Library.jpg
- SimonP, "Sig Sam", CC BY-SA 3.0, https://commons.wikimedia.org/wiki/File:Sig_Sam.JPG
- Raysonho @ Open Grid Scheduler / Grid Engine, "GersteinScienceInformationCentre4", CC0, https://commons.wikimedia.org/wiki/File:GersteinScienceInformationCentre4.jpg
- Raysonho @ Open Grid Scheduler / Grid Engine, "GersteinScienceInformationCentre5", CC0, https://commons.wikimedia.org/wiki/File:GersteinScienceInformationCentre5.jpg
- https://exhibits.library.utoronto.ca/exhibits/show/utl125/library-buildings/sigmund-samuel-gerstein , https://en.wikipedia.org/wiki/Gerstein_Science_Information_Centre and https://magazine.utoronto.ca/campus/places/u-of-t-gerstein-library-addition-morrison-pavilion/ (dates, architects, wings)
- The tower stands after the older photograph, its roof grey as in the City's pictures of 2025. The sides towards the ravine and the Canadiana house are simplified.

Sandford Fleming Building and Pratt Building:

- Sarbjit Bahga, "King's College Road. View from north", CC BY-SA 4.0, https://commons.wikimedia.org/wiki/File:King%27s_College_Road._View_from_north.jpg
- alexander.s.farley, "Sandford Fleming Building 2011 Toronto", CC BY 2.0, https://commons.wikimedia.org/wiki/File:Sandford_Fleming_Building_2011_Toronto.jpg
- 松林 Ｌ from Toronto, Canada, "Toronto IMG 3832 (2269663811)", CC BY 2.0, https://commons.wikimedia.org/wiki/File:Toronto_IMG_3832_(2269663811).jpg
- South and west side of both are guessed.

Gateway at College Street:

- 松林 Ｌ from Toronto, Canada, "Toronto IMG 3821 (2270452404)", CC BY 2.0, https://commons.wikimedia.org/wiki/File:Toronto_IMG_3821_(2270452404).jpg
- 松林 Ｌ from Toronto, Canada, "Toronto IMG 4125 (2346339032)", CC BY 2.0, https://commons.wikimedia.org/wiki/File:Toronto_IMG_4125_(2346339032).jpg
- The crest and the inscription cut into the tall posts are left out.

- The fair at Exhibition Place (the Canadian National Exhibition): what stands where follows the organisers' public handout maps of 2023 and 2026, the accessibility guide of 2025 and the map on https://www.theex.com/map/ , which were only looked at; the list with every address is in src/models/fair/plan.ts. Rides, stands and their lights follow photographs on Wikimedia Commons, also only looked at: "CNE 2026 midway from Skyride 02" (Qviri, CC BY-SA 4.0, https://commons.wikimedia.org/wiki/File:CNE_2026_midway_from_Skyride_02.jpg ), "Canadian National Exhibition at dusk, August 2014" (Vbmyco, CC BY-SA 4.0, https://commons.wikimedia.org/wiki/File:Canadian_National_Exhibition_at_dusk,_August_2014.jpg ), "CNE fairgrounds at night, 2008" (Neal Jennings, CC BY-SA 2.0, https://commons.wikimedia.org/wiki/File:CNE_fairgrounds_at_night,_2008.jpg ), "Candy retailer at the CNE" (Loozrboy, CC BY-SA 2.0, https://commons.wikimedia.org/wiki/File:Candy_retailer_at_the_CNE.jpg ). Names of rides and stands, their pictures and the music are our own.

- 212 King Street West, the Union Building with the pub Elephant & Castle: see `places-king-212.md`.
- 831 Dundas Street West, the bar Dundas Video as it was until December 2024: see `places-dundas-831.md`.

# Animals and plants

No third-party material. Everything here is made by code in this repository.

| What | Made by |
| --- | --- |
| Shapes, skeletons and movements of the animals | `src/models/animals/` |
| Coats, `public/textures/nature/coat_*.webp` | `bun tools/nature/coats.ts`, from the same models |
| Plants in four seasons | `src/models/plants/` |
| Butterflies and standing grass | `src/world/flutter.ts`, `src/world/turf.ts` |

Where animals live and plants grow is worked out from `public/data/streets.json` and `public/data/buildings.json`; their sources are named in
`streets.md` and `buildings.md`. The 100 or so trees that `src/world/lawntrees.ts` adds on large empty lawns are not part of the city's inventory.

# People credits

All pedestrians (`public/assets/people/`) are made from one source:

**Microsoft Rocketbox Avatar Library**, © 2020 Microsoft, https://github.com/microsoft/Microsoft-Rocketbox, MIT License.
Reference: M. Gonzalez-Franco et al., "The Rocketbox library and the utility of freely available rigged avatars", Frontiers in Virtual Reality, 2020, https://doi.org/10.3389/frvir.2020.561558

## Used

Avatars (mesh, skeleton and colour textures, `Assets/Avatars/`):

| Id | Avatar | Id | Avatar | Id | Avatar |
| --- | --- | --- | --- | --- | --- |
| `f01` | Business_Female_01 | `f02` | Business_Female_02 | `f03` | Business_Female_04 |
| `f04` | Female_Adult_03 | `f05` | Female_Adult_04 | `f06` | Female_Adult_05 |
| `f07` | Female_Adult_06 | `f08` | Female_Adult_11 | `f09` | Female_Adult_12 |
| `f10` | Female_Adult_14 | `f11` | Female_Party_02 | `m01` | Business_Male_02 |
| `m02` | Business_Male_03 | `m03` | Business_Male_05 | `m04` | Delivery_Male_01 |
| `m05` | Male_Adult_03 | `m06` | Male_Adult_04 | `m07` | Male_Adult_07 |
| `m08` | Male_Adult_10 | `m09` | Male_Adult_12 | `m10` | Male_Adult_17 |
| `m11` | Male_Adult_18 | `c01` | Female_Child_01 | `c02` | Male_Child_01 |
| `f12` | Chef_Female_01 | `f13` | Medical_Female_01 | `m12` | Medical_Male_01 |
| `m13` | Security_Male_01 | `f14` | Female_Party_01 | `m14` | Construction_Male_08 |
| `m15` | Male_Adult_15 | `f15` | Female_Adult_09 | `m16` | Delivery_Male_01 |
| `m17` | Male_Adult_12 | `m18` | Male_Adult_03 | `f17` | Female_Adult_09 |
| `f16` | Female_Adult_14 | `f18` | Business_Female_01 | `w01` | Business_Female_03 |
| `w04` | Female_Adult_07 | `w07` | Female_Adult_13 | `w08` | Female_Adult_15 |
| `w10` | Sports_Female_02 | `g01` | Business_Male_01 | `g06` | Male_Adult_02 |
| `g07` | Male_Adult_05 | `g17` | Sports_Male_04 | `g18` | Wood_Male_01 |
| `w21` | Business_Female_04 | `w22` | Female_Adult_03 | `w23` | Female_Adult_05 |
| `w24` | Female_Adult_11 | `w25` | Female_Party_02 | `w26` | Business_Female_01 |
| `w27` | Female_Adult_04 | `w28` | Female_Adult_13 | `w29` | Female_Adult_07 |
| `w30` | Business_Female_02 | `w31` | Female_Adult_13 | `w32` | Female_Party_01 |
| `g21` | Business_Male_03 | `g25` | Male_Adult_04 |

Motion capture (`Assets/Animations/`): `f_walk_neutral_01`, `f_walk_self-assured`, `f_walk_neutral`, `m_walk_neutral_02`, `m_walk_cool_01`, `m_walk_neutral_01`, `f_walk_fast_01`, `f_walk_neutral_02`, `f_walk_fast_03`, `m_walk_fast_01`, `m_walk_neutral`, `m_walk_fast_02`, `m_walk_cool_02`, `f_walk_stroll_01`, `f_walk_slow_02`, `f_walk_neutral_03`, `m_walk_slow_01`, `f_run_slow_01`, `f_run_neutral_01`, `m_run_slow_01`, `m_run_slow_02`, `f_idle_breathe_01`, `f_idle_breathe_02`, `f_idle_breathe_03`, `m_idle_breathe_01`, `m_idle_breathe_02`, `m_idle_breathe_03`, `f_idle_neutral_01`, `f_idle_neutral_02`, `f_idle_neutral_03`, `f_idle_neutral_08`, `m_idle_neutral_01`, `m_idle_neutral_02`, `m_idle_neutral_05`, `m_idle_neutral_09`, `f_idle_neutral_04`, `f_idle_neutral_05`, `f_idle_neutral_09`, `m_idle_neutral_03`, `m_idle_neutral_04`, `m_idle_neutral_07`, `f_idle_look_around_01`, `f_idle_look_around_02`, `f_idle_look_around_03`, `f_idle_waiting_01`, `m_idle_look_around_01`, `m_idle_look_around_03`, `m_idle_waiting_01`, `m_idle_waiting_02`, `f_gestic_talk_neutral_01`, `f_gestic_talk_neutral_02`, `f_gestic_talk_relaxed_01`, `m_gestic_talk_neutral_01`, `m_gestic_talk_neutral_02`, `m_gestic_talk_neutral_03`, `f_gestic_talk_excited_01`, `f_gestic_talk_excited_02`, `f_gestic_talk_self-assured_01`, `f_gestic_talk_relaxed_02`, `m_gestic_talk_excited_01`, `m_gestic_talk_relaxed_01`, `m_gestic_talk_relaxed_02`, `f_cell_phone_textmessage`, `m_cell_phone_textmessage`, `f_cell_phone_talk_01`, `m_cell_phone_talk_01`, `m_cell_phone_listen_01`, `f_sit_chair_breathe_01`, `f_sit_chair_idle_neutral_01`, `f_sit_chair_idle_waiting_01`, `m_sit_chair_breathe_01`, `m_sit_chair_idle_waiting_01`, `m_sit_chair_idle_look_around`, `m_sit_chair_idle_waiting_02`, `f_umbrella_idle_01`, `f_umbrella_idle_02`, `m_umbrella_idle_01`, `m_umbrella_idle_02`, `f_idle_nervous_01`, `m_idle_nervous_01`, `f_gestic_listen_relaxed_01`, `m_gestic_listen_relaxed_01`, `f_gestic_thoughtful_01`, `m_gestic_thoughtful_01`, `f_drink_drinking`, `m_drink_drinking`, `f_gestic_laugh_loud`, `f_gestic_laugh_low`, `m_gestic_laugh_loud`, `m_gestic_laugh_low`, `f_dancing_neutral`, `m_dancing_neutral`, `f_dancing_affective`, `m_dancing_cool`, `m_dancing_aggressive`, `f_sit_table_idle_neutral_01`, `f_sit_table_idle_neutral_02`, `f_sit_table_idle_waiting_01`, `f_sit_table_breathe_01`, `m_sit_table_idle_neutral_01`, `m_sit_table_idle_neutral_02`, `m_sit_table_idle_waiting_01`, `m_sit_table_breathe_01`, `f_gestic_talk_neutral_03`, `m_gestic_talk_neutral_05`, `m_gestic_talk_excited_02`, `f_work_table`, `m_work_table`, `f_walk_drunk`, `m_walk_drunk`.

## Changes

`tools/people/` scales the avatars to everyday heights, reduces the skeleton to 36 bones, builds three levels of detail, packs
body, head and hair textures into one image each, corrects skin and fabric colours, washes the soot off one face, paints over
printed words and labels on clothing, and re-times the recordings into seamless loops with feet that stay on the ground. For
venues and bicycles it bends arms, hands and legs on top of the recordings, so that they meet the glass, the table, the bar, the
wall, the handlebar and the pedals. Where two ids name the same avatar, the second one is another figure of the first: heavier,
slimmer, curvier, taller or shorter, with the same picture. `r1` to `r5` are `Sports_Male_04` running without his shirt: `tools/people/bare.ts` paints chest and back from the skin of his arms, gives two of them darker skin, other hair and a beard, and `extras.ts` adds cap, sports glasses and watch, which are original to this project.
Three Sikh men, two Middle Eastern men and one from Eastern Europe are made by `tools/people/cab.ts` of figures from the same library: `s1` (body of Wood_Male_01, head of
Male_Adult_15), `s2` (Male_Adult_05), `s3` (Male_Adult_08), `e1` (Business_Male_06), `e2` (Male_Adult_13), `e3` (body of Male_Adult_04, head of Male_Adult_14), with skin, hair and beards painted anew; the dastars,
the long beards and the moustaches are geometry and pictures original to this project. `wear.webp` and `wear.json` say where in the pictures hair, upper and lower garment are and which
colour they have there; the program gives them other colours by that (`src/world/looks.ts`). Getting into a taxi, the phone in people's hands and the bicycle helmet are original to this project.
Four police officers are made by `tools/people/police.ts` of figures from the same library: `p1` (body of Security_Male_01, head of Male_Adult_11), `p2` (body of Security_Male_01, head of Business_Male_05),
`p3` (body of Female_Adult_01, head of Medical_Female_01) and `p4` (body of Female_Adult_01, head of Business_Female_01 with her hair pinned up and a deeper tone of skin). Their clothes are dyed; vest, lettering, radio, pouches and round patches are original to this project and show no crest, badge or name of a real force.
Three people in quilted winter jackets are made by `tools/people/coat.ts` in the same way: `k1` (body of Male_Adult_10, head of Male_Adult_16), `k2` (body of Male_Adult_17, head of Delivery_Male_01) and `k3` (body of Female_Adult_04, head of
Female_Adult_17); the quilting, zips and scarves are original to this project.

## Licence text

MIT License

Copyright (c) 2020 Microsoft

Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.

# Adelaide Street West and Richmond Street West: sources

The houses were compared with photographs; nothing in them was copied into the project. Colours were judged from pictures taken under a grey sky and made a little brighter.

- City of Toronto, "Inclusion on the City of Toronto's Heritage Register, King-Spadina Properties", 25 October 2017, attachment 2, [Adelaide Street West](https://www.toronto.ca/legdocs/mmis/2017/te/bgrd/backgroundfile-108564.pdf), and attachment 4, [Richmond Street West](https://www.toronto.ca/legdocs/mmis/2017/te/bgrd/backgroundfile-108566.pdf): one page with a photograph and a description for each house. Pages that show a picture of a map service were not used (212 Adelaide, 205, 600 and 602 Richmond)
- Outlines, heights and house numbers: City of Toronto and OpenStreetMap contributors, as in the rest of the city

Taken from them (tools/data/adelaide.ts, tools/data/adelaide-street.ts, src/models/props/adelaide.ts):

- Adelaide Street West 208, 244, 257, 312, 355, 380, 383, 487: colour of the brick, stone and window bays; 380 is about 8.5 m high, not 14
- 506: white boards, three storeys, the cafe below; 508 and 510 beside it: low, in brick (one outline on the map)
- 490: a house of three storeys of its own, not part of the tall warehouse behind it
- 302 to 310: a row of five with pointed gables and bays over two storeys, two painted red, three cream; 445, 447 to 453, 512 and 514: red brick
- Richmond Street West 221, 240, 250, 372, 457, 460, 579, 620: colour of the brick or paint, window bays
- 269 to 277: a row of five in red brick with gables and bays, 304, 474 to 478, 530 to 538: narrow houses with gables, 530 and 532 painted pale grey

Not known: which of these houses have changed since 2017. Shops and names come from the lists in businesses.md, not from these photographs. Looked at and left as they were: 224 Adelaide (a low shop house, as here), 241, 296, 364 and 544 Richmond (colour and kind agree; the map gives 296 more storeys than the photograph of 2017 shows), 340 Richmond (not on the map).

## Fire Station 332, 257 Adelaide Street West and the block round number 420

Photographs were only looked at; no picture, crest or wordmark of theirs is in the project. Letters are plain ones of our own.

- Fire Station 332, 260 Adelaide Street West (src/models/landmarks/fire-332.ts): the air view on [CreateTO's page about the site](https://www.createto.ca/projects/260-adelaide-street-west) and a street photograph of June 2010 in [a forum thread of old and new pictures](https://toronto.skyrisecities.com/forum/threads/miscellany-toronto-photographs-then-and-now.6947/page-232). From them: concrete, copings, six doors on each side, row of windows, west wing without windows, low annex, letters, flags, yellow lines on the road. Heights (9.7 m, 13.3 m, 7.9 m) are worked out from the bays and hydrants in the photograph, not measured. Ours: which door is open, the engines and what hangs inside. The City means to replace the building; it was to be built from 2027
- 257 Adelaide Street West (src/models/landmarks/adelaide-257.ts): photograph and description on pages 21 and 22 of the City's heritage report above. Its flower tubs and the sign of a tenant are left out. The dark brown brick of its neighbour, 263 to 267, is from the same picture
- 410 and Brant Park (438): three photographs of 2015 with [an article about Brant Park](https://urbantoronto.ca/news/2015/11/architectsalliance-reinterprets-mid-century-modernism-lamb-dev-corps-brant-park.18243). 410 is grey with thin orange joints and ribbon windows. The small brick house at 422 is brown in them; it stays black, as OpenStreetMap has it
- 399 (Lofts 399), 425 and the tiled front of 391: the photograph on [the page of the condominium](https://condos.ca/lofts-399-399-adelaide-st-w)
- 266 Adelaide Street West: red brick, in the photograph of the fire station

Not known: whether 391, 410 and 422 look today as they did ten years ago.

# CityPlace: Tim Hortons at 150 Dan Leckie Way

No photograph with a free licence shows this corner. What the front looks like rests on words, records and a picture from above; nothing of it is shipped.

| What | Source |
| --- | --- |
| Open, address, inspected 6 July 2026; more than 30 seats, patio on private ground at the side | City of Toronto, DineSafe and Municipal Licensing (Open Government Licence – Toronto) |
| Low building with a paved terrace and a round lawn on its roof, lighter than the brick we had | Air photo SCOOP 2023, Ontario Ministry of Natural Resources (Open Government Licence – Ontario) |
| One large shop at the corner of Fort York Boulevard and Dan Leckie Way, high ground floor; opened April 2014, varied seating, fireplace, patio, open day and night | Descriptions by the architects KPMB and in published forum posts and reviews, in words only |

Guessed: colour of the panels, division of the glass, the red board with the name, which door is used.

# Duncan Street: Pai at number 18 and the house at the corner of Adelaide Street

Looked at for shape, material, colour and place of the signs; nothing of it is shipped.

| What | Source |
| --- | --- |
| Three separate houses instead of one; yellow brick, three bays, arched windows under stepped pale stones, dark cornice over the ground floor with small lamps; the arrow with the black board "PAI", the white board with arrow, name and Thai letters; dark gable over the door at the north end; tables behind a wooden front; the red corner house and the glazed stairs | Wikimedia Commons: *Adelaide Street West & Duncan Street (37601077655)*, 31 August 2017, author and licence on its page |
| The black board "PAI" and the dark gable still hang there; view up the street | Wikimedia Commons: *Grace O'Malleys Irish Pub Toronto, August 15 2026*, author and licence on its page |
| White sign in English and Thai like a road sign, on a brick front | Description of a picture on the restaurant's own page, in words only |
| Tables outside beside the door, exposed brick and wood inside | Toronto Life and OpenTable as quoted by a search engine, in words only |
| Open, licence at 20 Duncan Street with the address 18 | City of Toronto, DineSafe and Municipal Licensing (Open Government Licence – Toronto) |

Measured from the first photograph with the known corners of the block: where the houses meet. Guessed: heights of the floors, the walls that no photograph shows, all of the room behind the glass (one of the
rooms of the city), and that the dining room lies at the level of the street.

# 831 Dundas Street West: Dundas Video

The bar as it was while it was open. Looked at for shape, material, colour and lettering; nothing of it is shipped.

| What | Source |
| --- | --- |
| Address, a bar with old consoles, video tapes and film evenings; closed in December 2024 | blogTO, March 2025, as quoted by search results; NOW Toronto and Restaurant Guru for the address and the hours |
| Open in the evening from 19 to 2 | NOW Toronto (daily), Restaurant Guru (Tuesday to Sunday) |
| Black front, long dark board with thin white letters over a triangle of copper lines, door with the number written by hand, recessed way in with brass edges, two windows in white frames, red curtains, worn red steps, bench, ribbed beige metal with three deep windows, cream brick beside it | Visitors' pictures on the pages of Restaurant Guru, looked at only |
| Room: black bar on the right, steel stools, white shelves in blue light, wheel of candles, masks, silver duct, dark blue walls, old televisions with grey controllers, arcade games, projection screen, low stage, wall of tapes in red and green light | The same pages, looked at only |
| Outline and position | OpenStreetMap (ODbL) |

Guessed: all sizes (the front is taken as 7 m wide, which agrees with the floor space named in offers of the premises), the height of the house (7 m by the photographs; the City's 3D massing says 8.7 m), the wall to the
alley, the back, the brick house beside it except its colour and its row of windows, what is behind its windows, and how the things in the room lie to each other. The covers of the tapes, the games on the screens and the
triangle are our own drawings.

# Well-known places to eat: sources

Houses, fronts and rooms were compared with photographs and street pictures; nothing of them is in the project. Names of the places stand in plain letters of our own, without logos, artwork or portraits; lists of dishes are generic. That each place is open today at its address was checked on its public map entry on 24 December 2026.

## Pizzeria Badiali, 181 Dovercourt Road (src/models/landmarks/badiali.ts, src/shared/eateries.ts)

- Street pictures of May 2019, June 2021 and May 2026 on Google Maps: brick house of three floors with a cut-off corner, arched windows with hoods, black timber front, gold name on the panes, 181 over the door, dark scalloped awning, tables behind an iron rail on Dovercourt, black lean-to with a sliding window on Argyle, posts with belts for the line
- Pictures of the room on [tastet.ca](https://tastet.ca) (July 2026) and [tastetoronto.com](https://www.tastetoronto.com) (2021): cream plaster with bare brick, counter of dark green boards with a pale top, glass case with whole pies on two levels, ovens in two decks, green tiles, letter board, piles of white boxes, ledges with stools, leaded light over the door
- Opening hours: half past eleven to ten, from its map entry; other pages differ on single days

Guessed: the roofs, some rear windows, how deep the room is and where exactly things stand in it, the upper windows of the neighbour (179). The yard with tables is a little narrower than the real one, so that the sidewalk stays free. The sign in the window says other words than the real one. How long the line is at which hour follows what articles say about it (lunch and evening), not a count.

## The other places (src/models/landmarks/food-chinatown.ts, food-west.ts, food-east.ts, kit: eatery-house.ts, plans: src/shared/eateries.ts)

Outlines and heights come from OpenStreetMap and the open city data, fronts from street pictures on Google Maps. The rooms are ours: what is said below was seen through the window or in a published picture, everything else (depth, number of tables, shelves, kitchens, prices on the boards) is guessed. The lines are where articles or street pictures show people waiting, their length is an estimate. Chinese characters are cut from Noto Serif TC (SIL Open Font License 1.1).

- **Rol San, 390 Spadina Avenue** (spring 2026): two houses, 388 of brown brick with four tall windows and black shop front, 390 dark with a low gable, red board with gold characters and a key pattern, yellow board for dim sum, lit outlines in the windows. Open till half past eleven at night (map entry, 24 December 2026); the opening in the morning is guessed. The room (round tables with white cloth, red carpet) follows the usual look of such halls
- **King's Noodle, 296 Spadina Avenue** (April 2026): grey stone front with a base of rough blocks, large yellow board with four red characters over a red one, sign on the corner, soup pots and roast duck in the left window. Open till half past eight in the evening (map entry). The room is guessed
- **Global Cheese, 76 Kensington Avenue** (street picture): shop front with crates outside, long counter on the left, cheese up to the ceiling. The hours (nine to seven) are guessed
- **Bang Bang, 93A Ossington Avenue** (May 2026): low house of painted brick, pale awning, double door in black frames, a window with a menu, gas meters. No seats, people eat on the sidewalk; closed on Mondays, open till ten (map entry). The room is guessed
- **Gusto 101, 101 Portland Street** (April 2026, and a picture of the room of 2016): tower of rusty steel with anchors and a white hexagon, yard with planters of cedar and long tables, glass storey with red beams under a glass roof. Hours from its map entry. The brick house beside it is only roughly like the real one
- **Terroni, 720 Queen Street West** (April 2026, partly hidden by a truck): narrow grey house with a red window, dark red front. Brick wall, long bar and shelves of bottles and tins are how articles describe it; the hours (half past eleven to ten) are guessed from [terroni.com](https://www.terroni.com/toronto/locations/queen)
- **Banh Mi Boys, 392 Queen Street West** (August 2026): one of four fronts in a row of three storeys, black shop front with the name in white. Counter at the back and ledges with stools are described on public pages; hours eleven to ten
- **The Senator, 249 Victoria Street** (August 2026): yellow stucco over a black front, red awnings, lit sign on the corner, black board. Booths and counter of the forties and the hours (brunch at the weekend, dinner from Tuesday to Saturday) are given on [thesenator.com](https://www.thesenator.com/visit); the plan of the room is guessed. The map had its sign on a house further south, there it is switched off

# 212 King Street West: Elephant & Castle in the Union Building

Looked at for shape, material, colour and lettering; nothing of it is shipped.

| What | Source |
| --- | --- |
| Heights, rhythm of the windows, cornice, roof, red door and red windows, awnings, wall lamps, letters round the arches, telephone box, stairs: measured in the picture | Wikimedia Commons: *212 King St W 2025-04-23*, JK Liu, 23 April 2025, CC BY-SA 4.0 |
| Porch with its columns, coat of arms and address, bays on Simcoe Street, tablet of Upper Canada College, the board over the pavement | Wikimedia Commons, category *212 King Street West, Toronto*: *212 King Street West, 2019 04 04* (Geo Swan, CC0), *The Union Building, 212 King Street West, Toronto, 2017 08 09*, *Union Building Toronto IMG 20170803*, *The Canadian General Electric Company Building 212 King Street West*, *Upper Canada College plaque and British type 'K6' telephone kiosk*, *Pano near the park near Roy Thompson Hall, 2015 05 05*; authors and licences on their pages |
| Bar with white tiles in riveted iron, tin ceiling, screens over the bottles, tufted benches, oak tables, bunches of white globes; terrace with black rails, tubs of flowers and red umbrellas | Pictures on the restaurant's page at OpenTable, looked at only |
| Address, about 315 seats, opening hours (opens at 11, closes between 22 and 1 depending on the day) | OpenTable; MainMenus gives slightly different closing times |
| Built 1907–08, Darling and Pearson, six storeys, copper roof storey of the 1980s | City of Toronto, by-law 1146-2011 |
| Outline, height | OpenStreetMap (ODbL), the City's 3D massing |

Guessed: the walls to the neighbour and to Pearl Street, how the rooms of the pub lie to each other, which part of the pavement the terrace takes and its number of tables, the room and the furniture west of the porch,
the lobby behind the porch, and everything on the roof but its outline. The coat of arms is much simplified. The figure on the pub's boards is left out on purpose; all lettering is our own.

# King Street West, from Spadina Avenue to Bathurst Street

Colours, heights, roofs and awnings follow photographs and the City's heritage reports, looked at one by one. None of them is part of this project, nothing was measured or copied from them. Shops are those of the lists in businesses.md; only the four signs named below were set after a photograph.

| House | What was put right | After |
| --- | --- | --- |
| 460 | white render with dark timbers, slate mansard with three dormers, a higher mansard over the brick house behind, red door front | photograph of 11 September 2026 |
| 468 to 474 | six storeys of brown brick over a pale stone ground floor | streetcar series 2014, pictures 152 and 155 |
| 500 to 522, Gurney | red brick with yellow brick piers, a stepped yellow band at the roof, stone foot | streetcar series 2014, pictures 158 to 164; photograph of number 500 |
| 544, 548 | red brick, two storeys, grey band | City report 108565, page 17; streetcar series, pictures 170 to 176 |
| 582 to 592, Canadian Kodak | orange-red brick, four storeys, pale stone | City report 146248, page 7; photograph of 13 November 2026 |
| 624, 626, 642 | red brick; round arches at 624, large windows between piers at 626, yellow brick heads, toothed corners and bands and a metal edge at 642 | City report 108565, pages 41, 44, 47 |
| 662 to 668 | white shed over the station site, yellow and black fence | photograph of 13 November 2026 |
| 431, Samuel Building | dark red brick, six storeys; 445 to 455 are lower and had shared its outline | photograph of December 2021 |
| 489, Hart Building | honey-coloured brick, four and a half storeys | City report 71652, pages 5 and 12 |
| 511, 519 to 529 | red brick with large arches; at 519 to 529 timber shop fronts in green, grey and cream, left without names because the map has no shop there now | City report 108565, page 14 |
| 557 to 577 | 557 to 563 painted pale, 565 to 577 red brick, three storeys | City report 108565, page 23; photograph of 17 December 2025 |
| 579 to 585 | three storeys, white paint worn off the brick, black and white awnings | City report 108565, page 26; photograph of 17 December 2025 |
| 587, Ruby Soho | small brown brick house with a pitched roof, red awnings, clock, banners | photographs of August and November 2026 |
| 545 | brown brick over two floors of grey stone | City report 108565, page 20 |
| 603 | orange-red brick under a dark stepped cornice | photograph of 17 December 2025 (streetcar 4616); City report 108565, page 30 (text) |
| 609 | brick painted charcoal, red neon sign of WVRST, boxes of rusted steel with shrubs | photograph of 17 December 2025 (streetcar 4616) |
| 613, 615 and 617, 619 | white house with a tiled pent roof; pair of brick houses with one large gable of cream shingles; dark red brick house | City report 108565, pages 32, 35, 38 |
| 663 (645 to 665) | the old front stands behind a green steel frame | photograph of 13 November 2026 |
| 98 to 102 Portland Street | 98 bare red and yellow brick again, 98 and 102 with a steep gable, 100 plain between them | City report 108568, page 17; the paint of 98 came off when SARA moved in, 2018 (dezeen.com) |
| 103 to 109, 122 to 132, 139 to 145 Portland Street | rows of narrow houses with one ridge, each with its own paint or brick; pairs share a wooden gable | City report 108568, pages 20, 29 and 35, lots on its maps |
| 123 Portland Street | 14 storeys of grey-brown brick piers and pale bands in place of the two-storey houses that stood there; Starbucks at its corner | photograph of 3 August 2026; storeys and height: urbantoronto.ca |
| 127 and 135 Portland Street | dark red brick of four storeys; small green house beside it | City report 108568, pages 26 and 32 |
| 504 Adelaide Street West | white ribbed boards at the corner | photograph of 3 August 2026 |
| 67 Portland Street | orange-red brick with a gable | City report 108568, page 14 |
| 46 to 56 Stewart Street | six narrow houses with a gable each, 46 white, the others brick (before: one warehouse, 14 m high) | City report 108568, page 53 |
| 374, 376 and 420 Wellington Street West | pair with gables; three storeys of red brick | City report 108568, pages 59 and 62 |
| 667, Wheat Sheaf Tavern | two storeys of red-brown brick under a dark mansard with dormers | photograph of 2024 |

Signs after photographs of 2025 and 2026, in plain lettering: The Carbon Snack Bar, Ruby Soho, WVRST, Chamberlains Pony Bar.

| Photograph (Wikimedia Commons) | By | Licence |
| --- | --- | --- |
| [King Street West at Bathurst Street in Toronto, November 13 2026.jpg](https://commons.wikimedia.org/wiki/File:King_Street_West_at_Bathurst_Street_in_Toronto%2C_November_13_2026.jpg) | Dillan Payne | CC BY-SA 4.0 |
| [Ruby Soho in Toronto, November 13 2026.jpg](https://commons.wikimedia.org/wiki/File:Ruby_Soho_in_Toronto%2C_November_13_2026.jpg) | Dillan Payne | CC BY-SA 4.0 |
| [Ruby Soho bar, Toronto 2026.jpg](https://commons.wikimedia.org/wiki/File:Ruby_Soho_bar%2C_Toronto_2026.jpg) | Chicken4War | CC BY-SA 4.0 |
| [460 King Street West in Toronto, September 11 2026.jpg](https://commons.wikimedia.org/wiki/File:460_King_Street_West_in_Toronto%2C_September_11_2026.jpg) | Dillan Payne | CC BY-SA 4.0 |
| [Bikeshare Rack at King and Brant, May 22 2026.jpg](https://commons.wikimedia.org/wiki/File:Bikeshare_Rack_at_King_and_Brant%2C_May_22_2026.jpg) | Dillan Payne | CC BY-SA 4.0 |
| [King and Portland Toronto, December 17 2025 (04).jpg](https://commons.wikimedia.org/wiki/File:King_and_Portland_Toronto%2C_December_17_2025_%2804%29.jpg) | Dillan Payne | CC BY-SA 4.0 |
| [TTC Bus 6612 at King and Portland, November 13 2026 (01).jpg](https://commons.wikimedia.org/wiki/File:TTC_Bus_6612_at_King_and_Portland%2C_November_13_2026_%2801%29.jpg) | Dillan Payne | CC BY-SA 4.0 |
| [Samuel Building.jpg](https://commons.wikimedia.org/wiki/File:Samuel_Building.jpg) | Northwest | CC BY-SA 4.0 |
| [Detail of 431 King Street West, 2014 12 20 (16067196961).jpg](https://commons.wikimedia.org/wiki/File:Detail_of_431_King_Street_West%2C_2014_12_20_%2816067196961%29.jpg) | booledozer | Public domain |
| [EBayTorontoOffice2.JPG](https://commons.wikimedia.org/wiki/File:EBayTorontoOffice2.JPG) | Raysonho @ Open Grid Scheduler / Grid Engine | CC0 |
| [Historic Wheat Sheaf, Toronto's oldest bar, SW corner of Bathurst and Kin (53869907567).jpg](https://commons.wikimedia.org/wiki/File:Historic_Wheat_Sheaf%2C_Toronto%27s_oldest_bar%2C_SW_corner_of_Bathurst_and_Kin_%2853869907567%29.jpg) | Geo Swan from Toronto, Canada | CC0 |
| [WeslodgeandPatria Dec2015.JPG](https://commons.wikimedia.org/wiki/File:WeslodgeandPatria_Dec2015.JPG) | Zvonko | CC BY-SA 4.0 |
| [TTC Streetcar 4616 on King Street West, December 17 2025.jpg](https://commons.wikimedia.org/wiki/File:TTC_Streetcar_4616_on_King_Street_West%2C_December_17_2025.jpg) | Dillan Payne | CC BY-SA 4.0 |
| [Two-stage turn box at Adelaide and Portland, Toronto.jpg](https://commons.wikimedia.org/wiki/File:Two-stage_turn_box_at_Adelaide_and_Portland%2C_Toronto.jpg) | Qviri | CC BY-SA 4.0 |
| [Images of the north side of King, from the 504 King streetcar, 2014 07 06](https://commons.wikimedia.org/wiki/Special:PrefixIndex?prefix=Images+of+the+north+side+of+King&namespace=6), pictures 138 to 176 | OldYorkGuy | CC BY-SA 3.0 |

City of Toronto reports: [Inclusion on the Heritage Register, King-Spadina Properties, 2017](https://www.toronto.ca/legdocs/mmis/2017/te/bgrd/backgroundfile-108565.pdf), [its part on the side streets](https://www.toronto.ca/legdocs/mmis/2017/te/bgrd/backgroundfile-108568.pdf), [582 King Street West, 2020](https://www.toronto.ca/legdocs/mmis/2020/pb/bgrd/backgroundfile-146248.pdf), [489 King Street West, 2014](https://www.toronto.ca/legdocs/mmis/2014/te/bgrd/backgroundfile-71652.pdf).

# Liberty Village: the Metro supermarket and 85 Hanna Avenue

Looked at for shape, material, colour and place of the signs; nothing of it is shipped.

| What | Source |
| --- | --- |
| South front of the supermarket: brick piers, dark ribbed band, white sign wall between lattice posts, red canopy, order of the shops | Wikimedia Commons: *Metro in Liberty Village, Toronto, June 24 2025 (01)* and *(02)*, CC BY-SA 4.0 or as stated on their pages |
| Outline of both buildings, plant on the roof, brick and slanting glass at the south front of 85 Hanna Avenue | OpenStreetMap (ODbL); air photo SCOOP 2023, Ontario Ministry of Natural Resources (Open Government Licence – Ontario) |
| Who is where in 85 Hanna Avenue: GoodLife on the second floor, below it LCBO, Starbucks, Waxon, Bagels on Fire, Mildred's | Site plan "Shops at King Liberty" of the landlord First Capital, revised December 2026 (read for facts only) |
| The supermarket is open: passed on 27 January 2026, licence no. B50-3844683 with a Starbucks counter, record of 15 September 2026; Nature's Signature, record of 4 September 2026 | City of Toronto, DineSafe and Municipal Licensing (Open Government Licence – Toronto) |
| 85 Hanna Avenue: brick, four storeys, 2006 | UrbanToronto, July 2019, and other published descriptions, in words only |

From words or guessed, not from a photograph: the three other sides of the supermarket, the height of the sign wall (measured against the doors in the picture), every front of
85 Hanna Avenue at eye level, and where the sign of the gym hangs. The gym itself is upstairs; the city shows its room behind the glass beside its door on the ground floor.

## 75 and 61 Hanna Avenue, the two low rows on the same parking lot

Order and widths of the shops: the same site plan of December 2026. Outlines and the front side: OpenStreetMap and the air photo of 2023. Convenience K, Harvey's, Pi Co and Purpel passed inspections in 2026 (DineSafe).
Guessed: brick, glass and boards, and that Pi Co has the unit at the west end of 61 Hanna Avenue; the plan leaves that unit without a name.

# The former Loblaw Groceterias warehouse at Bathurst Street and Lake Shore Boulevard West

Looked at for shape, material, colour and facts; nothing of it is shipped.

| What | Source |
| --- | --- |
| Bays, piers, heights, openings of all four sides, storeys on the roof, dock and garage on the east side | Architects' elevations in the City of Toronto staff reports of 2011, 2013 and 2015 (Toronto and East York Community Council, backgroundfile 40058, 61904, 76419); 3D Massing 2025 (Open Government Licence – Toronto) |
| Built 1927–28 by Sparling, Martin and Forbes; limestone below, dark brick of several tones above, fluted caps on the piers, the old doorway with its bronze plate, steel sash; taken down in 2016, put up again with the old bricks, open since September 2020 | The same reports; ERA Architects, project page; UrbanToronto, 2018 to 2020 |
| Store of 45,000 square feet on the second floor with a gallery, bakery, pizza, grill, pick-up counter, seats; drugstore, clothes shop, café and lobby of the offices along Lake Shore Boulevard; doors of the store on the courtyard | Press release of the company, September 2020; Retail Insider, September 2020; Canadian Grocer |
| Offices of the digital branch of the company on the floors above | OpenStreetMap (ODbL); press release of 2020 |
| Who is on the ground floor, opening hours of the drugstore, café in unit 100 | OpenStreetMap (ODbL); DineSafe and Municipal Licensing (Open Government Licence – Toronto), 2025 and 2026 |
| Outline, entrances to dock and garage, benches, crossings | OpenStreetMap (ODbL) |
| The names and where they stand ("Loblaw Digital" on the south edge of the glass box, "PC Financial" on its west edge, "Loblaw Groceterias Co. Limited" over Bathurst Street, "Loblaws" on the south wall and upright at the east corner over the blue sign to the parking), canopy, parasols behind the parapet, open porch at the south-east corner, windows and caps, height of the glass storeys, trees; the camera was worked out from the corners of 32 windows, measures are good to about half a metre | Photograph by Dillan Payne, 19 August 2026, Wikimedia Commons, CC BY-SA 4.0 ("Loblaws Groceteria at West Block in Toronto, August 19 2026.jpg") |
| Frontal view of the south side, fins, names on the canopy along Bathurst Street and around the corner, doorway with gilded letters, rope and steam engines, lamps on the piers and their light at dusk | Pictures of A-Frame Photography on the project page of ERA Architects, about 2020 (looked at 24 December 2026) |
| Porch, bracket stones, brick from close by | Pictures in UrbanToronto, December 2019 and August 2020 (looked at 24 December 2026) |

Guessed: the café's bay and sign, how deep the porch is and what stands in it, which windows have blinds, everything on the roofs but the parasols, the inside of the yard, racks, benches, carts and
troughs in the courtyard, and how the store, the hall with the escalators and the offices are laid out inside. The reliefs of the engines are drawn anew and simplified. Left out: emblems of the companies, whose
names stand in plain letters of our own. The hours of the store are not confirmed; its lights are on from 7 to 23. When the offices go dark (between 20 and 24) is made up.

# 414 Queen Street West: To-Ne Sushi

Looked at for shape, material, colour and place of the sign; nothing of it is shipped.

| What | Source |
| --- | --- |
| The black board on its long bracket, white lines, handwriting that ends in "ushi", a small line that ends in "Cuisine & Bar"; brown brick, white cornice on brackets, white arched dormer in the steep roof, dark paint on the side wall | Wikimedia Commons: *The Cameron House 2015*, 2 September 2015, author and licence on its page (the house stands three doors behind the Cameron House, partly behind a tree and another sign) |
| Open, address, inspected 16 June 2026, more than 30 seats | City of Toronto, DineSafe and Municipal Licensing (Open Government Licence – Toronto) |
| Height and outline | The City's 3D massing, OpenStreetMap (ODbL) |
| Small room where one can watch the sushi being made | Published reviews, in words only |

Guessed: windows of the upper floors, the board over the shop, door and glass at eye level, the whole of the small line on the board ("Japanese Cuisine & Bar"), and that the board of 2015 still hangs there. The red
figure on the board is left out on purpose.

# Queen Street West, Spadina, Chinatown, Kensington, Grange: sources

Photographs were looked at and compared with, nothing in them was copied into the project. Names are set in plain open lettering in the colours of the shop; no logo is drawn.

## McDonald's, 160 Spadina Avenue (north-west corner of Queen Street West)

What was taken from them: two storeys of charcoal painted brick, two white bands, the black fascia with the red stripe, the red box on the roof, the windows, the set-back front marked 160, the brown brick house to the north.

- [McDonald's restaurant in Toronto, NW corner of Spadina and Queen (53095972875)](https://commons.wikimedia.org/wiki/File:McDonald%27s_restaurant_in_Toronto,_NW_corner_of_Spadina_and_Queen_(53095972875).jpg), 5 July 2023, Roy Katzenberg, CC BY 2.0
- [Panorama of Queen Street West, 2024 05 13 (53719616526)](https://commons.wikimedia.org/wiki/File:Panorama_of_Queen_Street_West,_2024_05_13_(53719616526).jpg), Geo Swan, CC0
- [TTC 883](https://commons.wikimedia.org/wiki/File:TTC_883.jpg), 6 January 2018, PvOberstein, CC0
- [Toronto (49814260128)](https://commons.wikimedia.org/wiki/File:Toronto_(49814260128).jpg), 17 October 2018, Jim McDougall, CC BY 2.0
- [Oddfellows' Hall at Queen and Spadina in Toronto, September 2 2026](https://commons.wikimedia.org/wiki/File:Oddfellows%27_Hall_at_Queen_and_Spadina_in_Toronto,_September_2_2026.jpg) and [Queen-Spadina Ontario Line Construction, October 4 2025 (01)](https://commons.wikimedia.org/wiki/File:Queen-Spadina_Ontario_Line_Construction,_October_4_2025_(01).jpg), Dillan Payne, CC BY-SA 4.0
- Address and hours (open day and night): the restaurant's own page, mcdonalds.com, "Queen & Spadina", 160 Spadina Avenue, as quoted by a web search in December 2026
- Which shops stand next to it, and where the wall ends: OpenStreetMap contributors, ODbL, and the City of Toronto's registers (see businesses.md)

Not known, and therefore plain: the wall towards the lane, the roof behind the red box, the room inside (a burger counter as in other houses of the chain).

## Queen Street West, shop by shop, part 1

What was taken from the photographs: the words, colours and kind of lettering of the signs, the colours and storeys of the houses, which shop stands next to which. The names of the businesses come from the lists in businesses.md; a photograph alone never added a shop, except where a list confirms it.

- [Chick-fil-A Restaurant on Queen Street West Toronto, September 2 2026](https://commons.wikimedia.org/wiki/File:Chick-fil-A_Restaurant_on_Queen_Street_West_Toronto,_September_2_2026.jpg), Dillan Payne, CC BY-SA 4.0
- [Eurofab on Queen Street West, Toronto 2026](https://commons.wikimedia.org/wiki/File:Eurofab_on_Queen_Street_West,_Toronto_2026.jpg), Chicken4War, CC BY-SA 4.0
- [HYVE Nightclub on Queen Street West, May 22 2026](https://commons.wikimedia.org/wiki/File:HYVE_Nightclub_on_Queen_Street_West,_May_22_2026.jpg), Dillan Payne, CC BY-SA 4.0
- [Kinton Ramen Queen and Spadina in Toronto, August 26 2026](https://commons.wikimedia.org/wiki/File:Kinton_Ramen_Queen_and_Spadina_in_Toronto,_August_26_2026.jpg), Dillan Payne, CC BY-SA 4.0
- [Queen Street West at Abell Street in Toronto, September 19 2026](https://commons.wikimedia.org/wiki/File:Queen_Street_West_at_Abell_Street_in_Toronto,_September_19_2026.jpg), Dillan Payne, CC BY-SA 4.0
- [Queen Street West at Augusta Avenue in Toronto, August 26 2026](https://commons.wikimedia.org/wiki/File:Queen_Street_West_at_Augusta_Avenue_in_Toronto,_August_26_2026.jpg), Dillan Payne, CC BY-SA 4.0
- [Queen Street West at Crawford Street in Toronto, August 26 2026 (01)](https://commons.wikimedia.org/wiki/File:Queen_Street_West_at_Crawford_Street_in_Toronto,_August_26_2026_(01).jpg), Dillan Payne, CC BY-SA 4.0
- [Queen Street West at Niagara Street in Toronto, August 26 2026 (01)](https://commons.wikimedia.org/wiki/File:Queen_Street_West_at_Niagara_Street_in_Toronto,_August_26_2026_(01).jpg), Dillan Payne, CC BY-SA 4.0
- [Queen Street West at Shaw Street in Toronto, August 26 2026 (01)](https://commons.wikimedia.org/wiki/File:Queen_Street_West_at_Shaw_Street_in_Toronto,_August_26_2026_(01).jpg), Dillan Payne, CC BY-SA 4.0
- [Queen Street West in Toronto, August 15 2026 (03)](https://commons.wikimedia.org/wiki/File:Queen_Street_West_in_Toronto,_August_15_2026_(03).jpg), Dillan Payne, CC BY-SA 4.0
- [Queen Street West in Toronto, August 15 2026 (04)](https://commons.wikimedia.org/wiki/File:Queen_Street_West_in_Toronto,_August_15_2026_(04).jpg), Dillan Payne, CC BY-SA 4.0
- [Queen Street West in Toronto, July 7 2025 (01)](https://commons.wikimedia.org/wiki/File:Queen_Street_West_in_Toronto,_July_7_2025_(01).jpg), Dillan Payne, CC BY-SA 4.0
- [Queen Street West in Toronto, July 7 2025 (03)](https://commons.wikimedia.org/wiki/File:Queen_Street_West_in_Toronto,_July_7_2025_(03).jpg), Dillan Payne, CC BY-SA 4.0
- [Queen Street West near Spadina Avenue in Toronto, August 26 2026](https://commons.wikimedia.org/wiki/File:Queen_Street_West_near_Spadina_Avenue_in_Toronto,_August_26_2026.jpg), Dillan Payne, CC BY-SA 4.0
- [Queen Street West, Toronto, April 27 2026 (01)](https://commons.wikimedia.org/wiki/File:Queen_Street_West,_Toronto,_April_27_2026_(01).jpg), Dillan Payne, CC BY-SA 4.0
- [Queen Street West, Toronto, April 27 2026 (08)](https://commons.wikimedia.org/wiki/File:Queen_Street_West,_Toronto,_April_27_2026_(08).jpg), Dillan Payne, CC BY-SA 4.0
- [Queen Street West, Toronto, March 8 2025 (01)](https://commons.wikimedia.org/wiki/File:Queen_Street_West,_Toronto,_March_8_2025_(01).jpg), Dillan Payne, CC BY-SA 2.0
- [Queen Street West, Toronto, March 8 2025 (09)](https://commons.wikimedia.org/wiki/File:Queen_Street_West,_Toronto,_March_8_2025_(09).jpg), Dillan Payne, CC BY-SA 2.0
- [Queen Street West, Toronto, March 8 2025 (11)](https://commons.wikimedia.org/wiki/File:Queen_Street_West,_Toronto,_March_8_2025_(11).jpg), Dillan Payne, CC BY-SA 2.0
- [Queen Street at St Patrick Street in Toronto, August 26 2026](https://commons.wikimedia.org/wiki/File:Queen_Street_at_St_Patrick_Street_in_Toronto,_August_26_2026.jpg), Dillan Payne, CC BY-SA 4.0
- [Scotiabank at 222 Queen Street West in Toronto, August 15 2026](https://commons.wikimedia.org/wiki/File:Scotiabank_at_222_Queen_Street_West_in_Toronto,_August_15_2026.jpg), Dillan Payne, CC BY-SA 4.0
- [The Rex Hotel Jazz and Blues Bar Toronto, August 15 2026](https://commons.wikimedia.org/wiki/File:The_Rex_Hotel_Jazz_and_Blues_Bar_Toronto,_August_15_2026.jpg), Dillan Payne, CC BY-SA 4.0
- [Panorama of Queen Street West, 2024 05 13 (53718713212)](https://commons.wikimedia.org/wiki/File:Panorama_of_Queen_Street_West,_2024_05_13_(53718713212).jpg), Geo Swan, CC0
- Address of Bar Karma (512 Queen Street West): listings of 2026 found by a web search, and the photograph of May 2026

## Chinatown: Spadina Avenue and Dundas Street West

Photographs looked at for signs, shops and the colours of the houses (nothing of them is in the game):

- [283 Spadina Avenue in Toronto, December 5 2026](https://commons.wikimedia.org/wiki/File:283_Spadina_Avenue_in_Toronto,_December_5_2026.jpg), Dillan Payne, CC BY-SA 4.0
- [393 Dundas Street West in Toronto, September 2 2026](https://commons.wikimedia.org/wiki/File:393_Dundas_Street_West_in_Toronto,_September_2_2026.jpg), Dillan Payne, CC BY-SA 4.0
- [525 Dundas Street West in Toronto, December 5 2026](https://commons.wikimedia.org/wiki/File:525_Dundas_Street_West_in_Toronto,_December_5_2026.jpg), Dillan Payne, CC BY-SA 4.0
- [Chinatown in Toronto, October 11 2025 (01)](https://commons.wikimedia.org/wiki/File:Chinatown_in_Toronto,_October_11_2025_(01).jpg), Dillan Payne, CC BY-SA 4.0
- [Chinatown in Toronto, October 11 2025 (02)](https://commons.wikimedia.org/wiki/File:Chinatown_in_Toronto,_October_11_2025_(02).jpg), Dillan Payne, CC BY-SA 4.0
- [Dundas Street West in Chinatown, Toronto, December 5 2026 (06)](https://commons.wikimedia.org/wiki/File:Dundas_Street_West_in_Chinatown,_Toronto,_December_5_2026_(06).jpg), Dillan Payne, CC BY-SA 4.0
- [Dundas Street West in Chinatown, Toronto, September 2 2026 (05)](https://commons.wikimedia.org/wiki/File:Dundas_Street_West_in_Chinatown,_Toronto,_September_2_2026_(05).jpg), Dillan Payne, CC BY-SA 4.0
- [Hua-Sheng Supermarket Toronto, September 2 2026 (01)](https://commons.wikimedia.org/wiki/File:Hua-Sheng_Supermarket_Toronto,_September_2_2026_(01).jpg), Dillan Payne, CC BY-SA 4.0
- [Juicy Dumpling on Dundas in Toronto, October 11 2025](https://commons.wikimedia.org/wiki/File:Juicy_Dumpling_on_Dundas_in_Toronto,_October_11_2025.jpg), Dillan Payne, CC BY-SA 4.0
- [Shops on Spadina, Toronto 2026](https://commons.wikimedia.org/wiki/File:Shops_on_Spadina,_Toronto_2026.jpg), Chicken4War, CC BY-SA 4.0
- [Sidewalk of Dundas Street West near Kensington Avenue, Toronto 2026](https://commons.wikimedia.org/wiki/File:Sidewalk_of_Dundas_Street_West_near_Kensington_Avenue,_Toronto_2026.jpg), Chicken4War, CC BY-SA 4.0
- [Spadina Avenue at Richmond Street in Toronto, May 22 2026](https://commons.wikimedia.org/wiki/File:Spadina_Avenue_at_Richmond_Street_in_Toronto,_May_22_2026.jpg), Dillan Payne, CC BY-SA 4.0
- [Spadina Avenue north of Dundas Street, September 2 2026 (01)](https://commons.wikimedia.org/wiki/File:Spadina_Avenue_north_of_Dundas_Street,_September_2_2026_(01).jpg), Dillan Payne, CC BY-SA 4.0
- [Spadina Avenue, October 10 2025 (06)](https://commons.wikimedia.org/wiki/File:Spadina_Avenue,_October_10_2025_(06).jpg), Dillan Payne, CC BY-SA 4.0

## John Street

- [John Street in Toronto, August 15 2026 (02)](https://commons.wikimedia.org/wiki/File:John_Street_in_Toronto,_August_15_2026_(02).jpg), Dillan Payne, CC BY-SA 4.0
- [133 John Street in Toronto, August 15 2026](https://commons.wikimedia.org/wiki/File:133_John_Street_in_Toronto,_August_15_2026.jpg), Dillan Payne, CC BY-SA 4.0
- [150 John Street in Toronto, August 15 2026](https://commons.wikimedia.org/wiki/File:150_John_Street_in_Toronto,_August_15_2026.jpg), Dillan Payne, CC BY-SA 4.0
- [John Street in Toronto, August 15 2026 (01)](https://commons.wikimedia.org/wiki/File:John_Street_in_Toronto,_August_15_2026_(01).jpg), Dillan Payne, CC BY-SA 4.0

## Corner houses, part 2

Shapes built after photographs that are named above (tools/data/queen-west.ts, tools/data/queen-street.ts, src/models/props/queen-west.ts). Heights were judged by the people in the pictures, nothing was measured on a map service.

- 441 Queen Street West, the Oddfellows' Hall (2 September 2026): three storeys of orange-red brick, oriels of green timber round the corner, dark cornice, copper spire with four knobs, two chimneys; behind it 163 Spadina Avenue, a plain brick house of its own
- 222 Queen Street West, the bank (15 August 2026, two pictures): white frame, bright red ribs, the name on them; the red fields beside the glass have triangles of our own, the emblem is left out
- 280 Queen Street West (27 April 2026): painted red brick, pale slates, tower with a spire
- 245, 247 and 249 Queen Street West (26 August 2026): three houses, red, blue-green and grey, under one roof
- 283 Spadina Avenue (5 December 2026): white shelf, crimson and red panels, the ribbed board with the name of the karaoke bar, the red tower, the grey box on the roof
- 393 Dundas Street West (2 September 2026): bands of windows in grey brick, round stair tower, awning in green and beige, umbrellas over the crates; the moose at the corner is left out
- 133 John Street (15 August 2026): black brick, patterned slates, round-headed dormers, two chimneys, the glass room with herbs on its roof
- 310 Spadina Avenue (2 September 2026): dark grey plaster, plain windows, cream piers and band round the ground floor
- Corner of Shaw Street (26 August 2026) and 730 Queen Street West (7 July 2025, 26 August 2026): the photographs show painted walls; here they have patterns of our own in the same colours, not copies
- 585 Queen Street West: Loblaws and Winners are upstairs (four lists of December 2026, see businesses.md); the names hang at the way in on Portland Street, where exactly is not known from a photograph

# Prop and tree credits

All photographic material below is released under CC0 1.0 (public domain dedication, https://creativecommons.org/publicdomain/zero/1.0/).
It is only used for the foliage atlas: `public/textures/leaves.webp` (summer) and `public/textures/leaves_autumn.webp` (autumn).
`bun tools/leaves/build.ts` downloads the files, cuts out single leaves and shoots, recolours them and paints new twigs with them; no scan is shipped as it is.

## Leaves

| Used for (atlas cells) | Asset | Author | Source | Licence |
| --- | --- | --- | --- | --- |
| `elm`, summer | Leaf Set 001 | Lennart Demes (ambientCG) | https://ambientcg.com/a/LeafSet001 | CC0 1.0 |
| `boxwood` | Leaf Set 002 | Lennart Demes (ambientCG) | https://ambientcg.com/a/LeafSet002 | CC0 1.0 |
| `linden` | Leaf Set 004 | Lennart Demes (ambientCG) | https://ambientcg.com/a/LeafSet004 | CC0 1.0 |
| `elm`, autumn | Leaf Set 006 | Lennart Demes (ambientCG) | https://ambientcg.com/a/LeafSet006 | CC0 1.0 |
| `elm`, autumn | Leaf Set 007 | Lennart Demes (ambientCG) | https://ambientcg.com/a/LeafSet007 | CC0 1.0 |
| `elm`, autumn | Leaf Set 008 | Lennart Demes (ambientCG) | https://ambientcg.com/a/LeafSet008 | CC0 1.0 |
| `linden` | Leaf Set 009 | Lennart Demes (ambientCG) | https://ambientcg.com/a/LeafSet009 | CC0 1.0 |
| `maple` | Leaf Set 010 | Lennart Demes (ambientCG) | https://ambientcg.com/a/LeafSet010 | CC0 1.0 |
| `birch`; `elm`, summer | Leaf Set 014 | Lennart Demes (ambientCG) | https://ambientcg.com/a/LeafSet014 | CC0 1.0 |
| `locust` (as leaflets) | Leaf Set 022 | Lennart Demes (ambientCG) | https://ambientcg.com/a/LeafSet022 | CC0 1.0 |
| `birch` | Leaf Set 024 | Lennart Demes (ambientCG) | https://ambientcg.com/a/LeafSet024 | CC0 1.0 |
| `accent` | Leaf Set 025 | Lennart Demes (ambientCG) | https://ambientcg.com/a/LeafSet025 | CC0 1.0 |
| `maple`, autumn | Leaf Set 027 | Lennart Demes (ambientCG) | https://ambientcg.com/a/LeafSet027 | CC0 1.0 |
| `maple`, autumn | Leaf Set 028 | Lennart Demes (ambientCG) | https://ambientcg.com/a/LeafSet028 | CC0 1.0 |
| `trailing` | Leaf Set 029 | Lennart Demes (ambientCG) | https://ambientcg.com/a/LeafSet029 | CC0 1.0 |
| `oak` | Leaf Set 030 | Lennart Demes (ambientCG) | https://ambientcg.com/a/LeafSet030 | CC0 1.0 |

## Needles

Only the colour and opacity maps of the twigs are used, not the models.

| Used for (atlas cells) | Asset | Author | Source | Licence |
| --- | --- | --- | --- | --- |
| `spruce` | Fir Tree 01 | Rob Tuytel (photography), Rico Cilliers (modeling) (Poly Haven) | https://polyhaven.com/a/fir_tree_01 | CC0 1.0 |
| `pine` | Pine Tree 01 | Rob Tuytel (photography), Rico Cilliers (modeling) (Poly Haven) | https://polyhaven.com/a/pine_tree_01 | CC0 1.0 |

## Not from any outside source

- The shapes of all props and trees (`src/models/props/`, `src/models/trees/`) are generated by code; no third-party model is included.
- The atlas cells `twig_opposite`, `twig_alternate`, `twig_fine`, `birch_bark` and `grass` are drawn by `tools/leaves/build.ts`.
- Lettering is drawn as simple strokes, so no font is included. Advertisements, menus and posters show invented brands.

Surface photographs that props and trunks share with the streets and buildings (bark, wood, concrete, plaster and others) are credited in `textures.md`.

# Bars on the roofs

Ten rooftop patios that people in Toronto know, on the roofs where they really are (`src/shared/roof-bars.ts`, `src/world/roof-plans.ts`, `src/models/props/roof-stages.ts`).
Furniture, floors, pools and pavilions are modelled by us. Photographs on the pages below were only looked at; none is in the project. No picture, logo or lettering was copied:
three places carry their name in our own capitals (The Porch on its barn, the Daiquiri Shack in the Sky Yard, Bisha in the pool of KŌST).

| Place | Where | What the pages say | Sources |
| --- | --- | --- | --- |
| Lavelle | 627 King St W, on the roof | long pool, blue cabanas after the row houses of the city, loungers, picnic tables under orange shades, dining room with sliding doors, open all year; boards lie over the pool in winter | https://newswire.ca/news-releases/introducing-lavelle-torontos-newest-rooftop-restaurant-and-pool-lounge-experience-586321451.html, https://streetsoftoronto.com/restaurant/lavelle-toronto/, https://www.therooftopguide.com/rooftop-bars-in-toronto/lavelle.html |
| KŌST | Bisha Hotel, 80 Blue Jays Way, 44th floor | infinity pool with the name of the hotel in it, white tables; Mon to Wed 8 to 22, Thu to Sat 8 to 23 h | https://www.therooftopguide.com/rooftop-bars-in-toronto/kost.html |
| Harriet's Rooftop | 1 Hotel, 550 Wellington St W, 16th floor | bar under glass that opens, terrace around it, plunge pool, wood and many plants, DJs, open all year | https://www.1hotels.com/toronto/taste/harriets-rooftop, https://www.therooftopguide.com/rooftop-bars-in-toronto/harriets-rooftop.html |
| The Porch | 250 Adelaide St W, on the roof | a cottage on a roof: weathered barn, picnic tables, strings of bulbs; April to October | https://www.therooftopguide.com/rooftop-bars-in-toronto/the-porch.html |
| Sky Yard | The Drake Hotel, 1150 Queen St W, 2nd floor | white scaffolding with a roof, painted wall, long high tables, orange stall, DJs, covered and heated, open all year | https://www.thedrake.ca/thedrakehotel/food-drink/sky-yard, https://www.therooftopguide.com/rooftop-bars-in-toronto/drake-sky-yard.html |
| Valerie | Hotel X, 111 Princes' Blvd, 28th floor and roof | blue velvet, white shades, the skyline from the west | https://streetsoftoronto.com/food/hotel-x-and-adrian-niman-open-an-immersive-rooftop-culinary-experience/, https://www.therooftopguide.com/rooftop-bars-in-toronto/valerie.html |
| Victor Rooftop | Le Germain Hotel, 30 Mercer St, 11th floor | fourteen seats, plants, summer only | https://www.therooftopguide.com/rooftop-bars-in-toronto.html |
| Bar Caña | The Roof at SOCO, 75 Lower Simcoe St, 4th floor | red shades and cushions, tables with a fire, May to October, 16 to 23 h | https://tastetoronto.com/stories/delta-hotels-toronto-unveils-bar-cana-at-the-roof, https://www.therooftopguide.com/rooftop-bars-in-toronto/the-roof-at-soco.html |
| The Chase | Dineen Building, 10 Temperance St, 5th floor | dark boards, grey woven chairs, a bar under a canopy, summer only | https://therooftopguide.com/rooftop-bars-in-toronto/the-chase.html |
| Gusto 101 | 101 Portland St, upstairs in the glass storey behind the yard | restaurant under a glass roof that slides open, all year; walls and glass: src/models/landmarks/food-west.ts | https://prnewswire.com/news-releases/patio-season-extends-all-year-with-glass-retractable-roof-at-torontos-award-winning-gusto-101-204482911.html |

What is not measured: the pages disagree on opening hours or give none, so apart from KŌST and Bar Caña the hours are our reading of them. The kind of music, the plan of the tables and the
place of the bar are ours too. The heights follow our buildings, which come from open city data and not from the floor numbers above. Lavelle's pool is 38 m long here instead of 47 m, because
the plant room of our building stands in its way.

The way up: the plates hang beside the real street door of each house, and the floors on them are those above (Lavelle's 16th floor: https://www.therooftopguide.com/rooftop-bars-in-toronto.html). Where the lift
arrives on the terrace, its doors and the plate itself are ours; no photograph shows them. The Porch, Valerie and Gusto 101 say ROOF, because the pages name no floor for the terrace itself.

# Signs and advertising screens

All artwork (sign atlas, screens atlas, adverts, icons, ornaments) is drawn by code in `tools/signs/`. Invented shop names, slogans and advertised brands are fictional; phone numbers are from the 555-01xx range reserved for fiction.

Names of real businesses and streets come from map data: © OpenStreetMap contributors, Open Database Licence (ODbL) 1.0, https://www.openstreetmap.org/copyright. They are set in the open typefaces below. Chains and well-known places have the colours and the general manner of lettering of their real signs (table in `tools/signs/brands.ts`); no logo, emblem, mascot or drawn wordmark is reproduced. All names and trademarks belong to their owners, who have no connection with this project.

What the signs for traffic and parking say, and where, comes from the City of Toronto's by-law schedules (Municipal Code, chapter 950) and its list of red light cameras: contains information licensed under the Open Government Licence – Toronto, see streets.md.

The house numbers over the doors are the City's address points (Open Government Licence – Toronto), see businesses.md.

## Typefaces

All families are licensed under the SIL Open Font License 1.1 (https://openfontlicense.org) and were fetched from https://github.com/google/fonts. The licence text is in `public/fonts/OFL.txt`. Files marked * are only used while drawing the atlas and are not shipped.

| Family | Designer | Copyright | Source |
| --- | --- | --- | --- |
| Archivo | Omnibus-Type | Copyright 2020 The Archivo Project Authors (https://github.com/Omnibus-Type/Archivo) | https://github.com/google/fonts/tree/main/ofl/archivo |
| Montserrat | Julieta Ulanovsky, Sol Matas, Juan Pablo del Peral, Jacques Le Bailly | Copyright 2011 The Montserrat Project Authors (https://github.com/JulietaUla/Montserrat) | https://github.com/google/fonts/tree/main/ofl/montserrat |
| Jost | Owen Earl | Copyright 2020 The Jost Project Authors (https://github.com/indestructible-type/Jost) | https://github.com/google/fonts/tree/main/ofl/jost |
| Oswald | Vernon Adams, Kalapi Gajjar, Cyreal | Copyright 2016 The Oswald Project Authors (https://github.com/googlefonts/OswaldFont) | https://github.com/google/fonts/tree/main/ofl/oswald |
| Bebas Neue | Ryoichi Tsunekawa | Copyright 2019 The Bebas Neue Project Authors (https://github.com/dharmatype/Bebas-Neue) | https://github.com/google/fonts/tree/main/ofl/bebasneue |
| Anton | Vernon Adams | Copyright 2020 The Anton Project Authors (https://github.com/googlefonts/AntonFont.git) | https://github.com/google/fonts/tree/main/ofl/anton |
| Space Grotesk | Florian Karsten | Copyright 2020 The Space Grotesk Project Authors (https://github.com/floriankarsten/space-grotesk) | https://github.com/google/fonts/tree/main/ofl/spacegrotesk |
| Overpass | Delve Withrington, Dave Bailey, Thomas Jockin | Copyright 2021 The Overpass Project Authors (https://github.com/RedHatOfficial/Overpass) | https://github.com/google/fonts/tree/main/ofl/overpass |
| Unbounded | NaN | Copyright 2022 The Unbounded Project Authors (https://github.com/googlefonts/unbounded) | https://github.com/google/fonts/tree/main/ofl/unbounded |
| Bungee | David Jonathan Ross | Copyright 2023 The Bungee Project Authors (https://github.com/djrrb/Bungee) | https://github.com/google/fonts/tree/main/ofl/bungee |
| Bungee Inline | David Jonathan Ross | Copyright 2023 The Bungee Project Authors (https://github.com/djrrb/Bungee) | https://github.com/google/fonts/tree/main/ofl/bungeeinline |
| Righteous | Astigmatic | Copyright (c) 2011 by Brian J. Bonislawsky DBA Astigmatic (AOETI) (astigma@astigmatic.com), with Reserved Font Name \ | https://github.com/google/fonts/tree/main/ofl/righteous |
| Fredoka | Milena Brandão, Hafontia | Copyright 2016 The Fredoka Project Authors (https://github.com/hafontia/Fredoka-One) | https://github.com/google/fonts/tree/main/ofl/fredoka |
| Tilt Warp | Andy Clymer | Copyright 2019 The Tilt Project Authors (https://github.com/googlefonts/Tilt-Fonts) | https://github.com/google/fonts/tree/main/ofl/tiltwarp |
| Dela Gothic One | artakana | Copyright 2020 The Dela Gothic Project Authors (https://github.com/syakuzen/DelaGothic) | https://github.com/google/fonts/tree/main/ofl/delagothicone |
| Limelight | Nicole Fally, Sorkin Type | Copyright (c) 2010 by Sorkin Type Co (eben@eyebytes.com) with Reserved Font Name Limelight. This Font Software is licensed under the SIL Open Font License, Version 1.1. This license is available with a FAQ at: http://scripts.sil.org/OFL | https://github.com/google/fonts/tree/main/ofl/limelight |
| Poiret One | Denis Masharov | Copyright 2011 The Poiret One Project Authors (https://github.com/alexeiva/poiretone) | https://github.com/google/fonts/tree/main/ofl/poiretone |
| Monoton | Vernon Adams | Copyright (c) 2011, Vernon Adams (vern@newtypography.co.uk) with Reserved Font Name \'Monoton\'. All rights reserved. | https://github.com/google/fonts/tree/main/ofl/monoton |
| Playfair Display | Claus Eggers Sørensen | Copyright 2017 The Playfair Display Project Authors (https://github.com/clauseggers/Playfair-Display), with Reserved Font Name \ | https://github.com/google/fonts/tree/main/ofl/playfairdisplay |
| DM Serif Display | Colophon Foundry | Copyright 2014 - 2017 Adobe Systems Incorporated (http://www.adobe.com/), with Reserved Font Name \'Source\'. Copyright 2019 Google LLC. | https://github.com/google/fonts/tree/main/ofl/dmserifdisplay |
| Abril Fatface | TypeTogether | Copyright (c) 2011, Copyright (c) 2011, TypeTogether (www.type-together.com info@type-together.com), with Reserved Font Names \ | https://github.com/google/fonts/tree/main/ofl/abrilfatface |
| Cinzel | Natanael Gama | Copyright 2020 The Cinzel Project Authors (https://github.com/NDISCOVER/Cinzel) | https://github.com/google/fonts/tree/main/ofl/cinzel |
| Libre Caslon Display | Impallari Type | Copyright 2012 The Libre Caslon Display Authors (https://github.com/impallari/Libre-Caslon-Display) | https://github.com/google/fonts/tree/main/ofl/librecaslondisplay |
| Alfa Slab One | JM Solé | Copyright 2016 The Alfa Slab One Project Authors (http://www.jmsole.cl / info@jmsole.cl), with Reserved Font Name \ | https://github.com/google/fonts/tree/main/ofl/alfaslabone |
| Rye | Nicole Fally | Copyright (c) 2012, Sorkin Type Co (eben@eyebytes.com) with Reserved Font Name \'Rye\' | https://github.com/google/fonts/tree/main/ofl/rye |
| Grenze Gotisch | Omnibus-Type | Copyright 2020 The Grenze Gotisch Project Authors (https://github.com/Omnibus-Type/Grenze-Gotisch) | https://github.com/google/fonts/tree/main/ofl/grenzegotisch |
| Pacifico | Vernon Adams, Jacques Le Bailly, Botjo Nikoltchev, Ani Petrova | Copyright 2018 The Pacifico Project Authors (https://github.com/googlefonts/Pacifico) | https://github.com/google/fonts/tree/main/ofl/pacifico |
| Lobster | Impallari Type | Copyright 2010 The Lobster Project Authors (https://github.com/impallari/The-Lobster-Font), with Reserved Font Name \ | https://github.com/google/fonts/tree/main/ofl/lobster |
| Kaushan Script | Impallari Type | Copyright (c) 2011, Pablo Impallari (www.impallari.com/impallari@gmail.com), Copyright (c) 2011, Igino Marini. (www.ikern.com/mail@iginomarini.com), with Reserved Font Name Kaushan Script. | https://github.com/google/fonts/tree/main/ofl/kaushanscript |
| Oleo Script | soytutype fonts | Copyright (c) 2012, Soytutype (contact@soytutype.com.ar/soytutype@gmail.com), with reserved fontname \'Oleo\' | https://github.com/google/fonts/tree/main/ofl/oleoscript |
| Mr Dafoe | Sudtipos | Copyright (c) 2004 Alejandro Paul (sudtipos@sudtipos.com), with Reserved Font Name \ | https://github.com/google/fonts/tree/main/ofl/mrdafoe |
| Grand Hotel | Astigmatic | Copyright (c) 2012 by Brian J. Bonislawsky DBA Astigmatic (AOETI) (astigma@astigmatic.com), with Reserved Font Name \ | https://github.com/google/fonts/tree/main/ofl/grandhotel |
| Sacramento | Astigmatic | Copyright (c) 2012 by Brian J. Bonislawsky DBA Astigmatic (AOETI) (astigma@astigmatic.com), with Reserved Font Name \'Sacramento\' | https://github.com/google/fonts/tree/main/ofl/sacramento |
| Playball | Robert Leuschke | Copyright 2011 The Playball Project Authors (https://github.com/googlefonts/play-ball) | https://github.com/google/fonts/tree/main/ofl/playball |
| Tilt Neon | Andy Clymer | Copyright 2019 The Tilt Project Authors (https://github.com/googlefonts/Tilt-Fonts) | https://github.com/google/fonts/tree/main/ofl/tiltneon |
| Cabin Sketch | Impallari Type | Copyright 2011 The Cabin Project Authors (impallari@gmail.com), with Reserved Font Name \ | https://github.com/google/fonts/tree/main/ofl/cabinsketch |
| Fredericka the Great | Tart Workshop | Copyright (c) 2011 by Font Diner, Inc DBA Tart Workshop (diner@fontdiner.com) with Reseved Font Name \ | https://github.com/google/fonts/tree/main/ofl/frederickathegreat |
| Amatic SC | Vernon Adams, Ben Nathan, Thomas Jockin | Copyright 2015 The Amatic SC Project Authors (https://github.com/googlefonts/AmaticSC) | https://github.com/google/fonts/tree/main/ofl/amaticsc |
| Caveat Brush | Impallari Type | Copyright 2015 Google Inc. All Rights Reserved. | https://github.com/google/fonts/tree/main/ofl/caveatbrush |
| Noto Sans TC * | Google | (c) 2014-2021 Adobe (http://www.adobe.com/), with Reserved Font Name 'Source'. | https://github.com/google/fonts/tree/main/ofl/notosanstc |
| Noto Serif TC * | Google | (c) 2017-2024 Adobe (http://www.adobe.com/). | https://github.com/google/fonts/tree/main/ofl/notoseriftc |
| LXGW WenKai TC * | LXGW | Copyright 2024 The LXGW WenKai Project Authors (https://github.com/lxgw/LxgwWenkaiTC) | https://github.com/google/fonts/tree/main/ofl/lxgwwenkaitc |

# Street data credits

`public/data/streets.json` is built by `bun tools/data/streets.ts` from the open data below, downloaded on 2026-12-22 and cached in
`data/raw/` (not part of the repository). Nothing in it was drawn by hand except the scene details listed at the end.

The app has to show this text (it is the file's `attribution` field):

> Streets © OpenStreetMap contributors (ODbL). Contains information licensed under the Open Government Licence – Toronto.

## OpenStreetMap

| Used for | Dataset | Author | Source | Licence |
| --- | --- | --- | --- | --- |
| Road graph, lanes, one-way streets, names, cycle lanes; footpaths; squares, parks, lawns, pools, piers, beaches; building footprints and construction sites; stops, subway entrances, bike-share docks, benches, park trees and other small items | OpenStreetMap, BBBike extract "Toronto" (`Toronto.osm.pbf`, 102,759,008 bytes) | OpenStreetMap contributors; extract by BBBike.org | https://download.bbbike.org/osm/bbbike/Toronto/Toronto.osm.pbf, https://www.openstreetmap.org/copyright | Open Database License (ODbL) 1.0, https://opendatacommons.org/licenses/odbl/1-0/ |

ODbL is a share-alike licence. `streets.json` is a database derived from OpenStreetMap, so if the app is published, this file must be
available under ODbL 1.0 as well. That concerns the data, not the program or the images it draws.

## City of Toronto open data

Author of all datasets: City of Toronto. Licence: [Open Government Licence – Toronto](https://open.toronto.ca/open-data-licence/), version 1.0,
with one open question about the street trees (below).

| Used for | Dataset | Source |
| --- | --- | --- |
| Kerb lines, laneways, ramps, the Gardiner's outline | Topographic Mapping – Edge of Road | https://open.toronto.ca/dataset/topographic-mapping-edge-of-road/ |
| Telling pavement from parking | Topographic Mapping – Physical area of sidewalks | https://open.toronto.ca/dataset/topographic-mapping-physical-area-of-sidewalks/ |
| Surface parking and yards | Topographic Mapping – Physical area of parking lots | https://open.toronto.ca/dataset/topographic-mapping-physical-area-of-parking-lots/ |
| Lake, harbour, slips, island shores | Topographic Mapping – Waterbodies & Rivers | https://open.toronto.ca/dataset/topographic-mapping-waterbodies-and-rivers/ |
| Streetcar and railway tracks | Topographic Mapping – Railway | https://open.toronto.ca/dataset/topographic-mapping-railway/ |
| Street lamps, positions of signal poles | Topographic Mapping – Poles | https://open.toronto.ca/dataset/topographic-mapping-poles/ |
| Which junctions have signals | Traffic Signals Tabular | https://open.toronto.ca/dataset/traffic-signals-tabular/ |
| Columns under the elevated roads | Bridge Structures | https://open.toronto.ca/dataset/bridge-structure/ |
| Street trees: position, species, trunk diameter | Street Tree Data | https://open.toronto.ca/dataset/street-tree-data/ |
| Hydrants | Water Hydrants | https://open.toronto.ca/dataset/water-hydrants/ |
| Benches | Street Furniture – Bench | https://open.toronto.ca/dataset/street-furniture-bench/ |
| Bike rings | Street Furniture – Bicycle Parking | https://open.toronto.ca/dataset/street-furniture-bicycle-parking/ |
| Bins | Street Furniture – Litter Receptacle | https://open.toronto.ca/dataset/street-furniture-litter-receptacle/ |
| News boxes | Street Furniture – Publication Structure | https://open.toronto.ca/dataset/street-furniture-publication-structure/ |
| Information pillars | Street Furniture – Information Pillar-Wayfinding Structure | https://open.toronto.ca/dataset/street-furniture-information-pillar-wayfinding-structure/ |
| Transit shelters | Street Furniture – Transit Shelter | https://open.toronto.ca/dataset/street-furniture-transit-shelter/ |
| Café terraces | CaféTO Locations | https://open.toronto.ca/dataset/cafeto-curb-lane-parklet-cafe-locations/ |

**Open question – Street Tree Data.** The dataset's page names the Open Government Licence – Toronto, but that line is the same on every page of
the portal; the dataset's own metadata (CKAN field `license_id`) says `notspecified`, unlike all others in this list. It is used here on the
strength of the page. To be sure, ask the City (opendata@toronto.ca), or switch to "Topographic Mapping – Physical Location of Trees", which
carries the licence explicitly but has positions only, no species or sizes.

## Estimated or arranged for this project

- Tree height and crown width follow from trunk diameter and species; parks without mapped trees get a random scatter.
- CityPlace: `tools/data/cityplace-trees.ts` puts some 60 trees right by hand and keeps the old birches of the park lower. Kinds and trunks are the City's, places along Fort York Boulevard those of OpenStreetMap, places on the Canoe Landing Campus read off the Province's air photo (SCOOP 2023, Open Government Licence – Ontario). Which kind stands where on the campus is a guess. `tools/data/canoe-banks.ts` puts grass along the southern and western edge of the park, after the same air photo.
- Lamps where the inventory has none, manhole covers, pay stations, signal cabinets, planters, quay bollards.
- Beach umbrellas and chairs (Sugar Beach, HTO Park), hot-dog carts, food trucks, café tables in front of the shop nearest to each
  licence, chalk boards, fences, cranes and scaffolds at real construction sites, birds.
- Heights of the Gardiner (9 m), its ramps and the railway viaduct (5.5 m) are typical values, not survey data.

## roadsigns.json

Where the names of the streets hang was worked out for this project (`tools/data/roadsigns.ts`): on the poles that stand at a crossing, otherwise on posts of their own. The signs for the traffic follow the shapes and colours of the Ontario Traffic Manual and are drawn by code. What they say comes from the City's own lists: stop signs, forbidden turns, speed limits, lorry bans, community safety zones, humps, snow routes and everything about stopping and parking from the by-law, red light cameras from their list (table below, kept in short form in `tools/data/rules.json`). Where exactly a sheet hangs is worked out from them and from the streets, there is no inventory of the real poles. One-way signs, islands, bicycle lanes and works follow `streets.json`; plates for paid parking and for residents' permits follow its parking lanes and general knowledge.

| Used for | Dataset | Source |
| --- | --- | --- |
| Rules for traffic and parking | Traffic and Parking By-law Schedules (Municipal Code, chapter 950) | City of Toronto Open Data, https://open.toronto.ca/dataset/traffic-and-parking-by-law-schedules/ |
| Red light cameras | Red Light Cameras | City of Toronto Open Data, https://open.toronto.ca/dataset/red-light-cameras/ |

Both pages say "Licence: Open Government Licence - Toronto" and link to https://open.toronto.ca/open-data-licence/ (read 22 December 2026).

> Contains information licensed under the Open Government Licence – Toronto.

On which side of a street cars are parked follows the same schedules: nowhere where parking, standing or stopping is forbidden at all hours.

## Fences

Fences, railings, walls and hedges of OpenStreetMap (`barrier=*`) stand where that map has them, except for a few lines that `tools/data/fences-seen.ts` leaves out and gives the reason for. The parapets of the railway carry a fence, and three empty lots have one: the first is the building site of a subway station, of the other two the notes of that map say so. Front gardens may have one only in streets where a photograph shows it, and so far the model has no front gardens in these: Kensington Avenue ([Alain Rouiller, 2007](https://commons.wikimedia.org/wiki/File:Toronto_2_(8437358915).jpg)) and Bond Street ([André Carrotflower, 2009](https://commons.wikimedia.org/wiki/File:TV-007-0055_(13864770915).jpg)); the pictures were only looked at. The looks of the fences are our own drawings by common trade sizes.

> © OpenStreetMap contributors, available under the Open Database License.

The lines on the signs of the stops and the names of the subway stations are facts from OpenStreetMap and general knowledge of the network of 2026; the lettering is our own, no emblem of the TTC, GO Transit, UP Express or VIA Rail is reproduced. The house numbers are the City's address points (see businesses.md), the schools come from

> © OpenStreetMap contributors, available under the Open Database License.

The names on the upper plates are those of neighbourhoods and business areas, set in open typefaces; no emblem of the City or of an area is reproduced.

# Texture credits

All photographic material below is released under CC0 1.0 (public domain dedication, https://creativecommons.org/publicdomain/zero/1.0/).
The files were graded, re-laid or re-tiled for this project by `tools/textures/`. This list is written by `tools/textures/credits.ts`.

## Street surfaces (`public/textures/pbr/`)

| Used for | Asset | Author | Source | Licence |
| --- | --- | --- | --- | --- |
| `asphalt` | Asphalt031 | Lennart Demes (ambientCG) | https://ambientcg.com/a/Asphalt031 | CC0 1.0 |
| `asphalt_worn` | Asphalt 02 | Rob Tuytel (Poly Haven) | https://polyhaven.com/a/asphalt_02 | CC0 1.0 |
| `concrete` | Brushed Concrete 03 | Amal Kumar (Poly Haven) | https://polyhaven.com/a/brushed_concrete_03 | CC0 1.0 |
| `concrete_wall` | Concrete Wall 008 | Dario Barresi (processing), Charlotte Baglioni (photography) (Poly Haven) | https://polyhaven.com/a/concrete_wall_008 | CC0 1.0 |
| `pavers_granite` | PavingStones037 | Lennart Demes (ambientCG) | https://ambientcg.com/a/PavingStones037 | CC0 1.0 |
| `pavers_brick` | PavingStones114 | Lennart Demes (ambientCG) | https://ambientcg.com/a/PavingStones114 | CC0 1.0 |
| `brick_red` | Bricks101 | Lennart Demes (ambientCG) | https://ambientcg.com/a/Bricks101 | CC0 1.0 |
| `brick_buff` | Bricks105 | Lennart Demes (ambientCG) | https://ambientcg.com/a/Bricks105 | CC0 1.0 |
| `brick_dark` | Brick Wall 10 | Dimitrios Savva (Poly Haven) | https://polyhaven.com/a/brick_wall_10 | CC0 1.0 |
| `limestone` | Sandstone Blocks 08 | Rob Tuytel (Poly Haven) | https://polyhaven.com/a/sandstone_blocks_08 | CC0 1.0 |
| `granite` | Granite005A | Lennart Demes (ambientCG) | https://ambientcg.com/a/Granite005A | CC0 1.0 |
| `marble` | Marble005 | Lennart Demes (ambientCG) | https://ambientcg.com/a/Marble005 | CC0 1.0 |
| `metal_brushed` | Metal009 | Lennart Demes (ambientCG) | https://ambientcg.com/a/Metal009 | CC0 1.0 |
| `metal_corrugated` | Corrugated Iron 02 | Jenelle van Heerden (processing), Sergej Majboroda (photography) (Poly Haven) | https://polyhaven.com/a/corrugated_iron_02 | CC0 1.0 |
| `roof_gravel` | Gravel Floor 02 | Jenelle van Heerden (processing), Dimitrios Savva (photography) (Poly Haven) | https://polyhaven.com/a/gravel_floor_02 | CC0 1.0 |
| `grass` | Grass008 | Lennart Demes (ambientCG) | https://ambientcg.com/a/Grass008 | CC0 1.0 |
| `soil` | Brown Mud Dry | Rob Tuytel (Poly Haven) | https://polyhaven.com/a/brown_mud_dry | CC0 1.0 |
| `ballast` | Rocks006 | Lennart Demes (ambientCG) | https://ambientcg.com/a/Rocks006 | CC0 1.0 |
| `wood_planks` | Brown Planks 03 | Rob Tuytel (Poly Haven) | https://polyhaven.com/a/brown_planks_03 | CC0 1.0 |
| `bark` | Bark012 | Lennart Demes (ambientCG) | https://ambientcg.com/a/Bark012 | CC0 1.0 |
| `snow` | Snow005 | Lennart Demes (ambientCG) | https://ambientcg.com/a/Snow005 | CC0 1.0 |
| `copper_patina` | Metal058C | Lennart Demes (ambientCG) | https://ambientcg.com/a/Metal058C | CC0 1.0 |
| `plaster` | Painted Plaster Wall | Amal Kumar (Poly Haven) | https://polyhaven.com/a/painted_plaster_wall | CC0 1.0 |
| `rock` | Rock050 | Lennart Demes (ambientCG) | https://ambientcg.com/a/Rock050 | CC0 1.0 |

## Finishes inside the room views (`public/textures/rooms/`)

| Used for | Asset | Author | Source | Licence |
| --- | --- | --- | --- | --- |
| oak strip | WoodFloor051 | Lennart Demes (ambientCG) | https://ambientcg.com/a/WoodFloor051 | CC0 1.0 |
| oak pale | WoodFloor039 | Lennart Demes (ambientCG) | https://ambientcg.com/a/WoodFloor039 | CC0 1.0 |
| oak dark | WoodFloor041 | Lennart Demes (ambientCG) | https://ambientcg.com/a/WoodFloor041 | CC0 1.0 |
| chevron | WoodFloor052 | Lennart Demes (ambientCG) | https://ambientcg.com/a/WoodFloor052 | CC0 1.0 |
| herringbone | WoodFloor014 | Lennart Demes (ambientCG) | https://ambientcg.com/a/WoodFloor014 | CC0 1.0 |
| carpet | Carpet012 | Lennart Demes (ambientCG) | https://ambientcg.com/a/Carpet012 | CC0 1.0 |
| carpet loop | Carpet016 | Lennart Demes (ambientCG) | https://ambientcg.com/a/Carpet016 | CC0 1.0 |
| terrazzo | Terrazzo013 | Lennart Demes (ambientCG) | https://ambientcg.com/a/Terrazzo013 | CC0 1.0 |
| terrazzo fine | Terrazzo001 | Lennart Demes (ambientCG) | https://ambientcg.com/a/Terrazzo001 | CC0 1.0 |
| tile square | Tiles107 | Lennart Demes (ambientCG) | https://ambientcg.com/a/Tiles107 | CC0 1.0 |
| ceiling tile | OfficeCeiling001 | Lennart Demes (ambientCG) | https://ambientcg.com/a/OfficeCeiling001 | CC0 1.0 |
| travertine | Travertine009 | Lennart Demes (ambientCG) | https://ambientcg.com/a/Travertine009 | CC0 1.0 |
| moss | Moss002 | Lennart Demes (ambientCG) | https://ambientcg.com/a/Moss002 | CC0 1.0 |
| fabric | Fabric030 | Lennart Demes (ambientCG) | https://ambientcg.com/a/Fabric030 | CC0 1.0 |
| tweed | Fabric061 | Lennart Demes (ambientCG) | https://ambientcg.com/a/Fabric061 | CC0 1.0 |
| velvet | Fabric023 | Lennart Demes (ambientCG) | https://ambientcg.com/a/Fabric023 | CC0 1.0 |
| leather | Leather037 | Lennart Demes (ambientCG) | https://ambientcg.com/a/Leather037 | CC0 1.0 |
| veneer | Wood058 | Lennart Demes (ambientCG) | https://ambientcg.com/a/Wood058 | CC0 1.0 |
| wood grey | Wood049 | Lennart Demes (ambientCG) | https://ambientcg.com/a/Wood049 | CC0 1.0 |
| walnut | Wood060 | Lennart Demes (ambientCG) | https://ambientcg.com/a/Wood060 | CC0 1.0 |
| walnut dark | Wood027 | Lennart Demes (ambientCG) | https://ambientcg.com/a/Wood027 | CC0 1.0 |
| cherry | Wood026 | Lennart Demes (ambientCG) | https://ambientcg.com/a/Wood026 | CC0 1.0 |
| maple | Wood094 | Lennart Demes (ambientCG) | https://ambientcg.com/a/Wood094 | CC0 1.0 |
| wicker | Wicker010A | Lennart Demes (ambientCG) | https://ambientcg.com/a/Wicker010A | CC0 1.0 |

Furniture, goods, pictures, screens and signs in the room views are original work generated by `tools/textures/interiors/`; every name and package design is invented. The rooms also use several of the street surfaces listed above (brick, plaster, concrete, marble, granite, brushed metal).

# Railway underpasses at Union Station

`src/world/underpass.ts` is modelled after these photographs on Wikimedia Commons. They were only looked at: no picture, texture or logo from them is part of the project, and sizes were judged by eye. Positions come from the baked street data (OpenStreetMap, City of Toronto open data).

| Street | File on Wikimedia Commons | Licence |
| --- | --- | --- |
| York | [Union Station York East Teamway, January 6 2026.jpg](https://commons.wikimedia.org/wiki/File:Union_Station_York_East_Teamway,_January_6_2026.jpg) | CC BY-SA 4.0 |
| York | [Union Station's York Street Teamway (17280904455).jpg](https://commons.wikimedia.org/wiki/File:Union_Station%27s_York_Street_Teamway_(17280904455).jpg) | CC BY 2.0 |
| Bay | [Bridge over Bay Street to CIBC Square, May 13 2026.jpg](https://commons.wikimedia.org/wiki/File:Bridge_over_Bay_Street_to_CIBC_Square,_May_13_2026.jpg) | CC BY-SA 4.0 |
| Yonge | [Yonge Street Underpass at USRC, February 28 2026.jpg](https://commons.wikimedia.org/wiki/File:Yonge_Street_Underpass_at_USRC,_February_28_2026.jpg) | CC BY-SA 4.0 |
| Yonge | [Yonge Street - Toronto, Ontario, Canada - October 16, 2023 01.jpg](https://commons.wikimedia.org/wiki/File:Yonge_Street_-_Toronto,_Ontario,_Canada_-_October_16,_2023_01.jpg) | CC BY-SA 4.0 |
| Lower Simcoe | [Simcoe Street Tunnel, August 30 2025.jpg](https://commons.wikimedia.org/wiki/File:Simcoe_Street_Tunnel,_August_30_2025.jpg) | CC BY-SA 4.0 |
| Lower Simcoe | [Simcoe Street Tunnel, June 24 2026.jpg](https://commons.wikimedia.org/wiki/File:Simcoe_Street_Tunnel,_June_24_2026.jpg) | CC BY-SA 4.0 |
| Lower Simcoe | [Simcoe Street Tunnel Interior - Toronto, ON.jpg](https://commons.wikimedia.org/wiki/File:Simcoe_Street_Tunnel_Interior_-_Toronto,_ON.jpg) | CC BY-SA 4.0 |
| Lower Simcoe | [Simcoe Street Tunnel -throughglass (35678681063).jpg](https://commons.wikimedia.org/wiki/File:Simcoe_Street_Tunnel_-throughglass_(35678681063).jpg) | CC BY 2.0 |

The row of arches in the middle of York Street is taken from its sister bridge at Bay Street; no openly licensed photograph of the roadway below the York Street bridge was found.

# Bridges of the railway over King, Queen and Dufferin Street

`src/world/rail-girders.ts` and the abutments in `src/world/ground.ts` are modelled after three old photographs in the City of Toronto Archives, all in the public domain. They show riveted plate girders that span the whole street without a column, on abutments of light stone. They were only looked at; sizes were judged by eye, and the bridges of today may differ in details. How high the tracks and the streets lie comes from the land and `src/shared/rail.ts` (docs/credits/land.md).

| Street | File on Wikimedia Commons | Licence |
| --- | --- | --- |
| Dufferin, 1894 | [Queen Street subway southwest side, along Dufferin Street (8471155034).jpg](https://commons.wikimedia.org/wiki/File:Queen_Street_subway_southwest_side,_along_Dufferin_Street_(8471155034).jpg) | Public domain |
| Queen, 1896 | [Queen Street near Dufferin.jpg](https://commons.wikimedia.org/wiki/File:Queen_Street_near_Dufferin.jpg), Josiah Bruce | Public domain |
| Queen and Dufferin, 1899 | [QueenStSubwayAtDufferin1899.jpg](https://commons.wikimedia.org/wiki/File:QueenStSubwayAtDufferin1899.jpg), Josiah Bruce | Public domain |

# Vehicles

Every vehicle in `src/models/vehicles/` is procedural TypeScript geometry written for this project. No third-party meshes, textures, fonts, logos or wordmarks are used; route signs, fleet numbers and licence plates are made up.

Photographs on Wikimedia Commons were looked at for proportions and livery layout. None of them is included in, traced into or shipped with the project:

- Flexity Outlook Toronto TTC streetcar
- Flexity Outlook 4412 TTC Streetcar
- Flexity outlook 4403 heading south 2014 08 31 (8)
- Flexity Outlook 4402 testing in July 2014
- Beck Taxi
- Toronto Police SUV, 2017 livery
- Toronto Paramedic Services Ambulance

## Bike share stations

| Used for | Dataset | Source | Licence |
|---|---|---|---|
| Places, names and numbers of docks in `tools/data/bikeshare.tsv`, and from it the `bike_…` entries in `streets.json` | Bike Share Toronto, Toronto Parking Authority (December 2026) | https://open.toronto.ca/dataset/bike-share-toronto/, which points to https://tor.publicbikesystem.net/ube/gbfs/v1/en/station_information | Open Government Licence – Toronto |

> Contains information licensed under the Open Government Licence – Toronto (https://open.toronto.ca/open-data-license/).

Rows, plates, bikes, pay columns and panels in `src/models/props/station.ts` and `src/models/vehicles/rental.ts` are geometry written for this project in the usual colours. Names, logos and maps of the operator and its sponsor are left out; the posters are made up. How full a station is, and which bikes are electric, is made up too. Photographs of stations on Wikimedia Commons and the City's aerial photographs were looked at to compare shapes and places; nothing of them is included.

The numbers on the railway cars lie in the ranges that the list "GO Transit fleet" on Wikipedia gives for these types (engines 600 to 666 without 647, coaches 2500 to 2857, cars with a cab 300 to 380); only the numbers themselves are taken from it. Those of the airport train (1001 to 1012, 3001 to 3006) are from general knowledge and from titles of photographs.

# Water credits

The lake, the harbour and the pools (`src/render/water/`) are computed; no photographs, textures or third-party models are used.

| Part | Source |
| --- | --- |
| Where the water is, and how far a wave can run before it meets a shore | Outlines in `public/data/streets.json`, see `streets.md` |
| Islands, airport and port lands | `public/data/harbour.png` and `harbour.json`, see `harbour.md` |

The waves are drawn from a published description of the sea surface: T. Elfouhaily, B. Chapron, K. Katsaros and D. Vandemark, "A unified directional spectrum for long and short wind-driven waves", Journal of Geophysical Research, 1997.
Only its formulas were used, no code and no data.

# Credits for the ground between the houses

`public/data/yards.bin` holds lawns, asphalt yards, paved courts, playgrounds, building sites, the trees on private ground, and what stands there. It is made by `bun tools/data/region-fetch.ts` (downloads) and `bun tools/data/yards.ts`.

| Used for | Resource | Source | Licence |
| --- | --- | --- | --- |
| What grows and what is paved, 16 cm per pixel, with infrared | South Central Ontario Orthophotography Project (SCOOP) 2023 | Ontario Ministry of Natural Resources, https://geohub.lio.gov.on.ca/maps/5ce3ba3176564c46969f064453742f1a/about | Open Government Licence – Ontario |
| The same, in eight classes | City of Toronto, Forest and Land Cover, 2018, landcover2018_gdb.zip | https://open.toronto.ca/dataset/forest-and-land-cover/ | Open Government Licence – Toronto |
| Trees on private ground and their height | City of Toronto, Topographic Mapping – Physical Location of Trees, tree_wgs84.zip | https://open.toronto.ca/dataset/topographic-mapping-physical-location-of-trees/ | Open Government Licence – Toronto |
| What is still green today | Copernicus Sentinel-2 L2A, tile 17TPJ, 2026-08-05 | Cloud-optimised copies at https://registry.opendata.aws/sentinel-2-l2a-cogs/ (Element 84) | Free, full and open access to Copernicus Sentinel data, https://sentinels.copernicus.eu/documents/247904/690755/Sentinel_Data_Legal_Notice |
| Playgrounds, ball courts, building sites, cleared land, dog runs, footpaths | OpenStreetMap, Toronto.osm.pbf, extract by BBBike | https://download.bbbike.org/osm/bbbike/Toronto/ | Open Database License 1.0 |

> Contains information licensed under the Open Government Licence – Ontario, https://www.ontario.ca/page/open-government-licence-ontario. © 2023 King's Printer for Ontario.

> Contains information licensed under the Open Government Licence – Toronto.

> Contains modified Copernicus Sentinel data 2026.

> © OpenStreetMap contributors, available under the Open Database License.

## Changes

- Outlines are drawn from the pictures and smoothed. The front garden of a house is either all lawn or all paved, whichever covers more of it.
- Tubs, benches, play equipment, rows of parked cars and the lines of ball courts are set by rule, not taken from a source. Kinds of trees are guessed.
- Nothing is taken from the City's own air photos, whose licence is not open.
