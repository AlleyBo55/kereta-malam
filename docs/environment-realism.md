# Kereta Malam · Environment and camera review

The comparison starts from commit `7f521be`. Captures use the live Three.js renderer, the existing Japanese horror grade and the original story. The car 5 comparison deliberately starts from the first lens test, where a new obstruction appeared.

## Ten things that broke the illusion

| Shot | What looked artificial | Change and visual check |
| --- | --- | --- |
| 01 · Aisle | At 1440 × 900 the original field of view corresponded to about 18 mm. Near objects dominated and distant doors shrank. The horizon rose with running speed. | Set Kai's eyes at 1.60 m and the default lens at 28 mm. A damped turn and roughly 10 mm of vertical travel either side of normal eye height keep the horizon steady. Checked the route board and the length of the aisle. |
| 02 · Car 5 | In the first pass a grab ring crossed the tech lead's eyes during his thank-you line. | Spaced the unoccupied crossbar pairs around their hangers and shortened the doorway webbing by 95 mm. The keepers and rings remain rigid. Checked the exchange with normal and reduced motion. The side grips still meet passengers' hands. |
| 03 · Passenger information | The cabinet intersected the fluorescent tubes. Blunt edges gave no clue how it was powered or cooled. | Moved the cabinets into the gaps between trays. An 80 mm case leaves 10 mm each side. Added end sockets, return grilles, recessed screw slots and a cable terminating at the ceiling. Tested all three positions. |
| 04 · Bench | Equally deep depressions and rails meeting flat panels made separate seats look like one extrusion. | Added position-based compression up to 2.3 mm on the cushion and 1.2 mm on the backrest, keeping the welts and UV seams together. Added turned collars, brackets, fasteners and base plates. Checked both geometry tiers. |
| 05 · Sliding door | The same sheen repeated down the car. Grime could stay in place as the door moved. | Sample the grain, normal, fingerprints, short scratches and condensation in panel coordinates. Keep lighting in world space. Oxidation follows lower hems and chipped paint follows trim. Checked the moving leaves, windows and meeting edge. |
| 06 · Vinyl | The aisle and the floor under the seats caught the same broad wash of light. | A normal and roughness map, dirt under the seats, worn footpaths, a threshold plate and broken lamp reflections distinguish the traffic lanes. Checked the aisle and a downward view of the sill. |
| 07 · Pulang | Ceiling services appeared unsupported. The high-contrast carpet grid drew the eye away from the exit. | Added ten duct outlets, twelve hangers, four cable runs and three light feeds. The half-metre tiles retain their alternating grain with worn pile and softened joins along the path. Checked the opening look-around, carpet and exit. |
| 08 · Sudimara | A post cut through the station name just as the doors opened. | Moved the sign clear of the pillar and added conduit, clips and weatherproof junction boxes. Checked both approach directions. |
| 09 · Platform | Water lay on a featureless slab. False joints crossed the tactile paving. | Matched the shading grid to the 380 mm tiles, added nine grates per detailed platform section and fixed the moisture pattern to the floor. Checked the step over the sill in motion. |
| 10 · Last look | The door appeared cut into a flat sheet. Turning close to it cropped the outer bands. | Modelled the hood, recessed lock cover, pull, channel stops, weep slots and fasteners. One more step brings Kai to 3.96 m from the track centre. Checked both red bands, opaque door pockets, windows and gangway in the closing shot. |

## Scale and materials

The [Blender carriage master](../tools/blender/carriage.py) defines a 19.50 m body, 2.80 m width, 2.28 m ceiling envelope, 1.30 m side opening, 430 mm nominal seat height and 460 mm seat spacing. The train uses a 20.10 m pitch. These are game dimensions. The fittings were inferred to fit that model. A [KRL interior photograph](https://commons.wikimedia.org/wiki/File:KRL_Commuterline_train_interior.jpg) informed the visual check. Engineering accuracy for a particular fleet or platform has not been established.

The [Blender packing script](../tools/blender/bake_saloon.py) reads the 1K OpenGL normal, roughness and displacement JPEGs from [Metal Plate 02](https://polyhaven.com/a/metal_plate_02) and [Old Linoleum Flooring 01](https://polyhaven.com/a/old_linoleum_flooring_01), plus the metalness map for the plate. Both sources use [CC0](https://polyhaven.com/license). The two full maps total 464,824 bytes. The two compact maps total 51,230 bytes. Each online build requests just its pair. The offline file embeds all four.

The seats use real vertex displacement. The hard surfaces use filtered normal maps and near-field height parallax, with a 0.36–1.4 mm scale depending on the surface. The carpet uses a 2 mm scale. Parallax changes the shading and texture coordinates while preserving silhouettes and collision. The compact train shader omits the second height lookup. The clamps and screws share the existing chrome and fittings batches. Office services use one additional batch.

The default 28 mm setting uses a 36 mm gate at 16:10, giving a 43.78° vertical field of view. Tall phones and ultrawide displays adapt the gate to preserve usable framing. User zoom remains available. The full path approximates f/5.6 from surface depth and the existing colour mip chain. Maximum blur radius is 0.31% of frame height. The compact path skips this effect. The train's exposure follows the light supply and the office uses a fixed setting. Story blackouts and the original grade remain in place.

## Verification

Chrome on Apple M5 with 16 GB of unified memory. Phone and iPad measurements are browser profiles on that host. The controlled test used a small pan in car 1, a fixed quality level and 180 animation intervals per view after warmup. The scene used **39 draw calls** before and after in all three profiles.

| Render profile | Buffer | Triangles before → after | Median before → after | 95th percentile before → after |
| --- | --- | --- | --- | --- |
| Desktop high | 1440 × 900 | 298,514 → 315,002 | 16.7 → 16.7 ms | 16.8 → 16.8 ms |
| Mobile low | 419 × 906 | 217,234 → 225,858 | 16.7 → 16.7 ms | 16.8 → 16.7 ms |
| iPad | 1259 × 944 | 298,514 → 315,002 | 16.7 → 16.7 ms | 16.7 → 16.8 ms |

Four local journeys reached Sudimara. Tests included starting backwards, both optional gifts, bypassing both encounters, all three puzzles, score submission, and checking the saved score after reload. The two runs after the grip correction recorded 17 of 5,516 desktop intervals and 12 of 5,010 mobile intervals above 80 ms during unlocked play. Those runs included screenshot capture and concurrent tests. They preceded the last surface detail and compact texture bake. The controlled comparison above used the final maps. These timings measure animation callbacks and include scheduling delays. They do not establish GPU time or guarantee frame rates on physical phones.

Run `npm test`, `npm run build` and `npm run offline`. Additional Chrome checks use `tools/web/check-platform-glow.mjs` and `tools/web/check-frame-resize.mjs` with a local server URL. The suite covers 8 simulated journeys, 15 previews, 8 quality profiles, angle settling, zoom, grip clearance, the doors and both platform ends. The standalone file also opened and rendered in both quality modes.

## 3D tool review

| Toolkit entries | Status | Contribution or reason |
| --- | --- | --- |
| 01 · Blender MCP | Blocked in background mode | The installed add-on requires an interactive server. Blender 5.1.0 ran the local packing script directly. It combined seven non-colour channels into the four WebP maps with cwebp 1.6.0. Verified file sizes and both render paths. |
| 02 FreeCAD · 03 OpenSCAD | Outside scope | No new manufacturing drawings or independent CAD assemblies. The fixtures use the dimensions and instance transforms of the existing carriage. |
| 04 CadQuery · 05 Manifold · 18 MeshLab | Outside scope for new operations | Reused the [existing grip bake](v7-adaptive-review.md). This pass changed strap reach and placement. The keeper solids, pins and tessellation remain intact. |
| 06 3D Gaussian Splatting · 09 Nerfstudio · 12 SuperSplat · 14 gsplat · 17 Open3D | Outside scope | No calibrated overlapping source images, splat scene or point cloud to reconstruct, register or edit. Existing platform light sprites are part of the lighting design. |
| 07 Hunyuan3D-2 · 08 TRELLIS · 10 TripoSR · 19 InstantMesh | Outside scope | No single-image mesh inference was needed for dimensioned fittings. The local Apple GPU also lacks CUDA. |
| 11 · Three.js | Used | Version 0.188.0 rendered the packed carriage and new rigid hardware, adapted the optics, and reused the film and reflection paths. Verified in Chrome with the measurements above. |
| 13 Google model-viewer · 15 LYGIA | Outside scope | The game uses packed geometry and custom WebGL shaders. No glTF preview or external shader library was needed. |
| 16 · LivePortrait | Outside scope | No portrait animation or face replacement. |
| 20 · trimesh | Used | Version 5.2.6 checked exported position and index arrays for the new collars and panels. Both tiers had consistent winding and zero degenerate faces across 8,244 full and 4,312 compact triangles. |

The articulation review found only rigid hardware, sliding attachments, pendulums and static upholstery. Door details follow the existing leaf attribute. The grip shader uses its existing pin and pendulum transforms. No new skeleton was needed. No character scans, restricted source photographs or external model uploads were added.
