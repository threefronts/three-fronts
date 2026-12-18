# Credits

## Music

All tracks by Kevin MacLeod (incompetech.com), licensed under Creative Commons: By Attribution 4.0 (https://creativecommons.org/licenses/by/4.0/). Downloaded via Uncommon Ear, re-encoded to 56 kbps stereo MP3 (32 kHz).

| File | Track | Author | Page |
|---|---|---|---|
| title | Volatile Reaction | Kevin MacLeod | https://incompetech.com/music/royalty-free/music.html |
| aegis | Gloom Horizon | Kevin MacLeod | https://incompetech.com/music/royalty-free/music.html |
| dominion | Machinations | Kevin MacLeod | https://incompetech.com/music/royalty-free/music.html |
| militia | Desert City | Kevin MacLeod | https://incompetech.com/music/royalty-free/music.html |

## Icons

Unit, building and command icons from game-icons.net by Lorc, Delapouite and contributors, licensed CC BY 3.0 (https://creativecommons.org/licenses/by/3.0/).

## Sound effects

All samples are CC0 1.0 (public domain dedication), except rifle_1/rifle_2 (see last row). Each file was downloaded from the OpenGameArt page listed below, which states the license as CC0, then trimmed, peak-normalised and encoded as mono MP3 (96 kbps). Kenney packs are CC0 by Kenney; they were taken from their OpenGameArt mirror (kenney.nl itself refused automated download).

| File(s) | Source pack | Author | Page |
|---|---|---|---|
| sniper | gunshots (22 Pistol, 22 Magnum, Black Powder) | kurt | https://opengameart.org/content/gunshots |
| cannon | cannon-fire | Thimras | https://opengameart.org/content/cannon-fire |
| rocket | rocket-launch | qubodup | https://opengameart.org/content/rocket-launch |
| impact_4 | Kenney Sci-Fi Sounds (impactMetal_000) | Kenney | https://opengameart.org/content/sci-fi-sounds |
| bomb | synthesized-explosion | qubodup | https://opengameart.org/content/synthesized-explosion |
| expl_large | mechanical-explosion | Spring Spring | https://opengameart.org/content/mechanical-explosion |
| expl_large_2, expl_small_1, expl_small_2, expl_small_3 | explosions-4 (explosion1_0, explosion2, explosion3, explosions4) | EZduzziteh | https://opengameart.org/content/explosions-4 |
| collapse | cave-in | StarNinjas | https://opengameart.org/content/cave-in |
| debris_1, debris_2, impact_3 | 75 CC0 breaking/falling/hit SFX (bfh1 set) | rubberduck | https://opengameart.org/content/75-cc0-breaking-falling-hit-sfx |
| impact_1, impact_2, ricochet | metal-impact-sounds (clink1_0, thud2, bing1) | BMacZero | https://opengameart.org/content/metal-impact-sounds |
| engine | enginemechanic-working-sound (loop) | jwiese | https://opengameart.org/content/enginemechanic-working-sound |
| rotor | helicopter-sfx | WuxiaScrub | https://opengameart.org/content/helicopter-sfx |
| hammer_1 | fast-hammer-sfx | themightyglider | https://opengameart.org/content/fast-hammer-sfx |
| hammer_2 | blacksmiths-hammer | VishwaJai | https://opengameart.org/content/blacksmiths-hammer |
| ratchet | mechanical-sounds (mechanical1) | BMacZero | https://opengameart.org/content/mechanical-sounds |
| complete, ui_confirm | 6 user interface ding clicks (dingCling-levelup, dingCling-positive) | qubodup | https://opengameart.org/content/6-user-interface-ding-clicks |
| ui_click | Kenney UI Audio (click1) | Kenney | https://opengameart.org/content/51-ui-sound-effects-buttons-switches-and-clicks |
| cash | 12-coin-sound-effects (coin.1) | StarNinjas | https://opengameart.org/content/12-coin-sound-effects |
| wind | wind1 | Luke.RUSTLTD | https://opengameart.org/content/wind1 |
| rumble | low-rumbling | Musheran | https://opengameart.org/content/low-rumbling |
| rifle_1, rifle_2 | Gunshot Sounds (sks, mosin; single shots trimmed) | Tabasco upload of recordings by Vincent Sevedge (page lists CC0; bundled text says CC-BY 3.0, so credited) | https://opengameart.org/content/gunshot-sounds |
| whistle | Procedurally generated (swept resonant noise), made for this project | — | — |

## Voices

Unit acknowledgements (soldiers, armor, gunships, bulldozers/engineers including construction & repair, supply trucks, heroes) and command-net announcer callouts in `public/voice/*.mp3` are synthesized from `src/audio/voiceLines.ts` (`GAME_LINES`) via `scripts/generate-voices.py` using Microsoft Edge Neural TTS (`edge-tts`) with `ffmpeg` tactical VHF radio EQ, soft mic compression, unit/tool ambience, combat gunfire beds on under-fire lines, and silence trimming (24 kHz mono MP3, 48 kbps). Regenerate with `npm run voices`.


## 3D models

`models/infantry.glb` is built by `scripts/blender/infantry_glb.py` from CC0 1.0 sources:

| Part | Source | Author | Page |
|---|---|---|---|
| Skeleton, body (head, hands, feet) and base animations | Universal Animation Library (Standard) | Quaternius | https://quaternius.itch.io/universal-animation-library |
| Shirt and trousers | clothing and character kit_1.0 | Britdawgmasterfunk | https://blendswap.com/blend/28676 |
| Helmet and plate carrier | military_character_kit_1.1 | Britdawgmasterfunk | https://blendswap.com/blend/27959 |
| AK-47 | AK-47 (Meshy community, CC0) | 7ifquq9nnd | https://www.meshy.ai/posts/019d7963-2eb9-7960-b279-af7c1e9422b4 |
| M4A1 | M4A1 (Meshy community, CC0) | Meshy community | https://www.meshy.ai/posts/019b2c5d-223e-73f0-b2ea-6f83c1129a83 |
| RPG | Rifle Rocket Launcher (Meshy community, CC0) | Meshy community | https://www.meshy.ai/posts/019ef677-a26e-7142-b10b-15db2c732416 |
| Bullpup rifle | Tactical Bullpup Rifle X (Meshy community, CC0) | Meshy community | https://www.meshy.ai/posts/019c2c4c-20b3-7fbc-b858-b47016bd2ac7 |
| Javelin | MW2_Javelin (Meshy community, CC0) | Meshy community | https://www.meshy.ai/posts/019b9ca9-0f8a-7592-a5bc-50009c7f2c2c |

The meshes were refitted, re-weighted and decimated (weapons voxel-remeshed to about 440 triangles with flat colours); rifle handling clips were derived from the library's idle, jog, crouch and death clips. The sniper rifle is modelled in the script.

`models/vehicles.glb` is built by `scripts/blender/vehicles_glb.py` from Meshy community models (CC0 1.0), voxel-remeshed, smoothed, decimated, split into hull/turret (or rotor-less airframes), with the texture baked into vertex colours:

| Unit | Model | Page |
|---|---|---|
| USA tank | Tank (M1A2 Abrams) | https://www.meshy.ai/posts/tank-01a240a4-f2dc-71ee-a7f9-fefc39de3aef |
| China tank | Shadow Vanguard | https://www.meshy.ai/posts/matte-gray-battle-tank-01a1fb3b-4b9a-77b6-9e89-04784d69f113 |
| MEC tank | Rusted Military Battle Tank | https://www.meshy.ai/posts/rusted-military-battle-tank-01a1ee2d-f506-7471-9cf0-3b95c107e2a3 |
| USA attack helicopter | Steel Viper | https://www.meshy.ai/posts/re6-attack-helicopter-01a1d422-9cdb-7583-a48e-4f018f712628 |
| China attack helicopter | Combat Helicopter Model Reference | https://www.meshy.ai/posts/heli-01a27037-6c1f-701e-b4b1-77f58083f1d5 |
| MEC attack helicopter | Desert Camouflage Attack Helicopter | https://www.meshy.ai/posts/tan-desert-camouflage-attack-helicopter-01a2233c-feef-7212-a8f1-29a6702d3d64 |
| MEC Scud launcher | Desert Sentinel | https://www.meshy.ai/posts/01a1efda-a2cc-7789-b3c2-1ef5715aa0ba |
| USA APC | 8x8 MRAP Armored Vehicle | https://www.meshy.ai/posts/01a230f3-e8a0-7776-8ab3-5643df89705b |
| USA Humvee | humvee tourelle | https://www.meshy.ai/posts/humvee-tourelle-01a046ea-4948-7653-942e-a74bc9572259 |
| Technical (MEC) | a rusty Toyota-type pickup truck | https://www.meshy.ai/posts/01988dcd-1bb1-7c76-9d56-74cbbfb5934b |
| Cargo and troop truck | Военный Урал | https://www.meshy.ai/posts/Military-cargo-truck-01a0136b-39b4-7535-be72-b2ae058f7931 |
| Bulldozer | Bulldozer Majesty | https://www.meshy.ai/posts/0199486d-e5d8-7816-873c-855c079aec20 |
| Chinook | CHIN1 | https://www.meshy.ai/posts/01a2105e-7ac0-744a-b310-c90454dff359 |
| USA bomber | B 2 spirit | https://www.meshy.ai/posts/01a0b4ed-fc27-709d-9b9d-cf0d8e99e999 |
| China and MEC bomber | B-52 style bomber | https://www.meshy.ai/posts/019d1197-7c7f-79f2-87db-4c8b87a7b4c9 |
| Spy drone | KH-101 | https://www.meshy.ai/posts/01a07a51-fab9-7128-9488-dcc2e362cb97 |
| Paradrop cargo plane | C-130 Hercules | https://www.meshy.ai/posts/019e740e-df3a-7bff-93df-6f517bf66469 |
| USA Paladin | M109A6 Paladin Artillery | https://www.meshy.ai/posts/M109A6-PALADIN-ARTILLERY-01a092ce-1472-7012-8b24-e1b187ea424c |
| China rocket artillery | Tactical 6x6 MLRS Truck | https://www.meshy.ai/posts/tactical-6x6-mlrs-truck-01a263b0-dc47-76e4-9419-81fa7d5b1892 |
| China AA | Russian Anti-Aircraft Tank | https://www.meshy.ai/posts/russian-anti-aircraft-tank-01a25843-300c-74dd-8b03-67f3ae8c67a5 |
| China ATGM carrier | Camouflaged Combat Tank | https://www.meshy.ai/posts/camouflaged-combat-tank-01a25bb9-e1fa-7509-ae72-0c37457297be |
| China scout jeep | uaz | https://www.meshy.ai/posts/uaz-01a0ee58-699d-7675-91bf-4b18a286d879 |
| China APC | Btr90 | https://www.meshy.ai/posts/btr90-01a1bec5-5d1b-72c1-b3ab-c82c76aa3033 |
| MEC car bomb | 2104 | https://www.meshy.ai/posts/2104-01a1bff6-7f83-75ba-a35b-70842c7f3e75 |

`models/buildings.glb` is built by `scripts/blender/buildings_glb.py` from Meshy community models (CC0 1.0), remeshed, smoothed, decimated, with the texture baked into vertex colours, and cut along the game's building cell grid:

| Building | Model | Page |
|---|---|---|
| USA HQ | HQ1 | https://www.meshy.ai/posts/01a1e26a-5943-7681-93c3-fbb87b27bed1 |
| China HQ | HQ5 | https://www.meshy.ai/posts/01a1c952-3f9a-7669-8448-e7eccd7d4581 |
| MEC HQ | Desert Fortress | https://www.meshy.ai/posts/desert-fortress-01a23a6d-b4a9-73a3-9e6f-58e359d98d8f |
| Barracks | BARR2 | https://www.meshy.ai/posts/01a233e4-9e4d-75c3-99b8-9fc7c09d719a |
| Factory | FACT5 | https://www.meshy.ai/posts/01a24e00-1466-77ac-ace5-11040a4b8208 |
| MEC sentry post | TOWER3 | https://www.meshy.ai/posts/01a22205-b628-7139-8259-4f538eb67809 |
| Bunker | BUNK4 | https://www.meshy.ai/posts/01a1d451-060d-778c-8b19-f3293c908c4c |
| Helipad | PAD5 | https://www.meshy.ai/posts/01a23344-678e-7095-ba39-3585d7d8c4ef |
| Flak | FLAK1 | https://www.meshy.ai/posts/01a222e4-68dc-7275-8558-bed0f16fe6d3 |
| House 1 | MEHOUSE1 | https://www.meshy.ai/posts/01a1fa31-ca0a-71a9-85c9-21cc484ff024 |
| House 2 | MEHOUSE2 | https://www.meshy.ai/posts/01a1ed51-bf73-72c2-ac9f-5d8e690fc6d4 |
| House 3 | MEHOUSE3 | https://www.meshy.ai/posts/01a1b132-fc33-75c7-950a-94401071a235 |
| House 4 | MEHOUSE4 | https://www.meshy.ai/posts/01a1fa2d-34c6-74f2-a13d-4e77715ecc95 |
| House 5 | MEHOUSE6 | https://www.meshy.ai/posts/01a1fa2d-348e-7700-87b4-8e195db82cde |
| House 6 | Brick House | https://www.meshy.ai/posts/brick-house-01a046f6-1d58-75ad-aa03-c751fb2b7b80 |
| House 7 | Abandoned Farmhouse | https://www.meshy.ai/posts/019f9f7d-e3cc-7022-8d46-f9457d968081 |
| House 8 | Rustic Stone House Model | https://www.meshy.ai/posts/rustic-stone-house-model-01a1ed3a-dd9f-75cd-8815-8efc1730cbb9 |
| Apartment 1 | APART3 | https://www.meshy.ai/posts/01a1c51b-cfe6-750f-9964-2d52f6e6a59b |
| Apartment 2 | APART4 | https://www.meshy.ai/posts/01a0a8b8-6202-72ee-ae3e-62f656b50207 |
| Apartment 3 | APART5 | https://www.meshy.ai/posts/01a1e517-bb82-7216-8659-244fa1283b53 |
| Shop 1 | SHOP1 | https://www.meshy.ai/posts/01a04201-22e2-743c-9acb-001c9cd953a1 |
| Shop 2 | SHOP5 | https://www.meshy.ai/posts/01a23009-6634-737e-a53a-4adfad2b980f |
| Shop 3 | SHOP6 | https://www.meshy.ai/posts/01a0ca56-bcf0-777d-b7fc-6a96dd2dbc70 |
