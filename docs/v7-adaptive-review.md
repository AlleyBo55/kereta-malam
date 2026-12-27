# Kereta Malam · Adaptive rendering review

27 December 2026, Jakarta time. The baseline was [the previous release](v5-lighting-review.md) at Sites revision `666075cd6406f2c0e8ee81ce81e1cc0547ddfbe4`. Version 6 shipped the rendering pass at `7ef7d9961bc77986b445df87c99d24bb41b50f6a`. Version 7 includes the slow-connection fixes at `60158871aed98fa7feec388065d8f2fcfaaebd0e`.

## What the player sees

The straps wrap over the overhead poles. Each has woven webbing, stitched edges, a moulded keeper and metal pins. Four sleeves now bridge the open joints at both ends of the carriage. The second pendulum starts at rest. A nearby hand still controls its own grip as the train moves. A few facets remain visible on the small pin at extreme zoom.

Damp window edges catch small highlights. The lower device profiles skip those extra highlights and reuse the existing seat, floor and steel noise. Dust drifts through the light, goes dark with its lamp and disappears under water. Moving into the office hides the carriage layer.

The camera chooses the detail of the visitor’s and guide’s hair separately for the main view and reflections. Distance, zoom, target resolution and graphics tier determine the budget. At full detail, each desktop groom draws the same segments as before. Fade transitions remove whole locks in order of importance. The three drawing orders share each original 32-bit index. No extra order texture, asset download or sorting per frame is needed.

| Character and asset | Close | Middle | Distant |
| --- | ---: | ---: | ---: |
| Guide, full | 68,318 | 30,737 | 12,978 |
| Visitor, full | 60,664 | 27,298 | 11,511 |
| Guide, compact | 20,736 | 9,325 | 3,929 |
| Visitor, compact | 18,223 | 8,189 | 3,456 |

The source masters each have 80,000 curves. The counts above measure **rendered segments**, with two triangles per segment. They are approximations of the original fibres. The seated crowd now checks the actual camera frustum after camera motion. A fixed side view with 27 passengers posed four on desktop and three on the narrower phone. A turn makes returning faces react on the current frame. The blink still clears the entire group.

## How preloading works

The title starts the music and prepares the station, sister and Kai’s opening lines. Footsteps, the next call and the two encounters load as Kai moves forward. A direct preview or late audio unlock uses the active car number. The same 47 cues remain in the manifest. Playback reuses the first decode for each key. The HUD uses the already decoded packet image.

Only one heavyweight scene prepares at a time. A slow transfer previously looked like a failure after 45 seconds, even while it was receiving bytes. Every nonempty chunk now resets the inactivity timer. On timeout or a failed request, the controller cancels outstanding sibling downloads before a manual retry. The test stream continued for 132 seconds and a stalled sibling canceled after 45 seconds without progress. Browsers without stream monitoring retain the 45-second deadline. Already running dynamic imports and native bitmap decodes cannot be interrupted. The offline build also works with embedded data URLs.

## Measurements

The review machine was an Apple M5 with 16 GiB unified memory running macOS 26.2 on arm64. Native authoring used isolated Python 3.11.12 and Blender 5.1.0. Web tests used Node 22.22.0, Three.js 0.188.0 and Chrome 159.0.8154.113 with WebGL 2. Phone, tablet and iPad tests simulated input, browser hints, resolution and rotation on this Mac. They do not reproduce a mobile GPU, real network, iOS Safari memory limits or heating.

| Check | Previous build | Updated build |
| --- | ---: | ---: |
| Triangles per detailed handgrip | 838 | 708 |
| Triangles per compact handgrip | 766 | 500 |
| Triangles per distant handgrip | 258 | 152 |
| Main scene triangles on the 1200 × 720 title view, middle sample | 799,753 | 771,877 |
| Main scene draw calls on that view | 89 | 89 |
| JavaScript transfer on the local production title screen | 447.05 KB | 421.25 KB |
| Initial requests | 92 | 62 |
| Duplicate image requests at startup | 1 | 0 |
| Accepted callbacks on evenly spaced 96 / 100 Hz displays, simulation | 48 / 50 per second | 96 / 100 per second |

The collars add 288 triangles per car to the existing chrome batch. Main scene counts exclude mirror and postprocessing passes. The OpenGame runtime probe served the two Sites client builds locally with compression and stubbed API responses. Two cold runs per build used `?clean&still&fix`, 1200 × 720, DPR 1, no throttling and a 2.7 s title sample. Total transfer including audio and art was 24,146.37 KB before and 20,958.96 KB after. The new build still showed 14 long tasks and about 1.8 s total blocking time during startup. These small local samples do not predict a player's network wait.

Two final seven-car journeys finished all three puzzles with zero mistakes. The standalone desktop run walked backward after waking up, paused, gave both gifts and reached Sudimara. The instrumented Sites client on an emulated phone walked backward during boarding, skipped both gifts, interrupted an audio sequence and also finished. Test score requests were intercepted.

| Active play sample | Median callback interval | Worst per-car 95th percentile | Worst per-car 99th percentile | Intervals over 80 ms |
| --- | ---: | ---: | ---: | ---: |
| Desktop, standalone | 16.7 ms | 16.8 ms | 33.4 ms in car 2 | 8 of 6,352 |
| Phone profile, Sites client | 16.7 ms | 16.8 ms | 33.2 ms in car 3 | 7 of 5,592 |

The measurements include automation and screenshots and exclude active puzzles, locked dialogue and the title. They measure browser callback cadence without a GPU fence. Occasional stalls remain possible. In a separate forced downshift the renderer went from high through balanced to low and back to high while holding 68 compiled programs. It disabled multisampling and full-resolution mip generation on low and restored both on recovery.

## Public release check

[Version 7 is live](https://kereta-malam-2336.airyoasis16384.chatgpt.site/). The six public JavaScript files and the stylesheet matched the staged files byte for byte. One file comparison needed a network retry. The version 6 rollout also showed transient missing responses before the files became reachable. Chrome reported a blocked inline script under the site's existing content security policy. The game modules loaded and the policy was left intact.

First-load latency remained a limitation on the test connection. A cold, emulated iPhone view of the public site reached **Board train** at 167.3 seconds. A separate cold browser test of the compact assets exceeded the automation's 245-second deadline while still downloading. The runs overlapped in part, so these are observations under poor network conditions, not a prediction of normal mobile load time. In the successful phone run the passenger mesh took about 59 seconds after the scene manifest and progress continued. A further public boarding check loaded the published HTML, scripts and CSS from the site with its release art and audio served from a local test cache. It passed the reverse boundary, wake-up dialogue and forward movement checks with zero game exceptions. The full seven-car completion results above are local tests.

## Reproduction

- Run `npm test`, `node tools/grip/check.mjs`, `npm run build` and `npm run offline`. The Sites checkout has its own backend tests for ranked ties, timing, duplicate retries, privacy and expiry.
- Start `npm run dev`. With Playwright and Chrome available, run `node tools/web/check-device-scenes.mjs`, `node tools/web/check-frame-resize.mjs` and `node tools/web/check-platform-glow.mjs`. Each accepts a local game URL. The glow test also accepts `--opening` and `--small`.
- Eight profile checks covered mobile-low, mobile, tablet-low, tablet, iPad, desktop-low, desktop and desktop-high. The resize regression forced six changes with zero blank frames. Two scenes at 101 rail positions each on desktop-high and mobile-low passed the platform light and exposure checks.
- Repeat the geometry bake in a private Python environment using `tools/grip/requirements.txt` and `tools/grip/bake.py`. Run `tools/portrait/projection.py` and `tools/portrait/verify.py` inside Blender on private copies of both masters. No master is required to run the game.

## Review of all 20 projects

[Beaver’s list](https://x.com/Beaver_0x/status/2136542494527750575) was checked against the existing game. Only Three.js from this list is needed by the player. The new parts use dimensions from the existing carriage and artist-designed surfaces. No new scans, external weights, paid computation or uploaded portrait data were used. The reference scan archives remain private. Permission for extractable delivery was unverified. The seated characters retain their original skinning. The new rigid grip parts share the existing two pivots and hand animation, with no new skeleton to infer.

| # | Project | Status | Contribution, validation or reason |
| --- | --- | --- | --- |
| 01 | Blender MCP | Used | Ran the installed 1.5 add-on’s scene and object queries directly inside isolated Blender 5.1.0. No socket or remote service. Verified the Guide and Visitor materials, 37 and 28 objects respectively, and measured 0.3089 and 0.3076 m central root spans to calibrate projection. Both reopened files passed 80,000-curve and 1,840,000-point checks. |
| 02 | FreeCAD | Outside scope | No independent constrained assembly was needed. CadQuery supplies a repeatable dimensioned profile in the existing Python bake. |
| 03 | OpenSCAD | Outside scope | Its swept and repeated solid operations overlap the chosen CAD and Manifold steps. A second authoring model would duplicate them. |
| 04 | CadQuery | Used | 2.8.0 with cadquery-ocp 7.9.3.1.1 and VTK 9.6.2. Swept the 26 mm webbing around the 28 mm pole and filleted the 35 × 45 × 22 mm keeper. Validated solids before tessellation and checked volume deviation below 5%. |
| 05 | Manifold | Used | 4.0.0. United and mirrored tapered pin profiles. Checked valid output and an empty boolean intersection between the folded belt and rail. |
| 06 | Graphdeco 3D Gaussian Splatting | Blocked | No calibrated capture set or CUDA device. This game uses its own WebGL projection of rigged fibres and particles. No research implementation was distributed. |
| 07 | Hunyuan3D-2 | Outside scope | No object required inference from an image. The train dimensions and original rigged figures were available. |
| 08 | TRELLIS | Blocked | This Apple Silicon host lacks the NVIDIA CUDA setup for the reference workflow. The local CAD bake supplies the new geometry directly. |
| 09 | Nerfstudio | Outside scope | No multi-view photos, camera registration or novel-view training. |
| 10 | TripoSR | Outside scope | No isolated single-image reconstruction was required. The hidden parts of the strap need exact rail clearance. |
| 11 | Three.js | Used | 0.188.0, MIT. Rendered the existing scenes and new indexed grip data with the measured hair detail levels, lighting, camera culling and quality fallback. Validated gameplay, material compilation, orientation changes and rail contact. |
| 12 | PlayCanvas SuperSplat | Outside scope | There is no captured splat scene to edit. The game uses its own bone-weighted compressed strand records. |
| 13 | Google model-viewer | Outside scope | No GLB or AR output. The renderer consumes meshopt and custom buffers, tested in-game. |
| 14 | gsplat | Blocked | The Mac has no CUDA device. The existing WebGL shader handles projection and the offline groom provides coverage. |
| 15 | LYGIA | Outside scope | The game already supplies the noise, projection and exposure code. The new GLSL uses the existing uniforms directly. No external shader library or license was added. |
| 16 | LivePortrait | Outside scope | No portrait video transfer or replacement of the 3D face rigs. |
| 17 | Open3D | Outside scope | No depth map registration, scan alignment or point-cloud filtering. |
| 18 | MeshLab | Used | PyMeshLab 2025.7.post1. Reduced the keeper and pins separately to 92 and 68 triangles using topology-preserving quadric decimation. Checked volume deviation below 6.5% and identical Euler characteristics. |
| 19 | InstantMesh | Outside scope | No generated views were needed to approximate hidden geometry. |
| 20 | trimesh | Used | 5.2.6. Welded tessellated boundaries and verified winding, dimensions, volume and topology before packing 251 vertices and 260 hardware triangles. Two bakes produced identical bytes. |

CadQuery and Manifold use Apache-2.0, trimesh is MIT and PyMeshLab is GPL-3.0. They run offline. The site contains the original packed mesh data and game code. No installed Python library, add-on, CAD source, private master or test gallery is in the shipped assets.
