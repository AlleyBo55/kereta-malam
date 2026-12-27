# Kereta Malam lighting review

Reviewed on 27 December 2026 in Jakarta time. [Version 5](https://kereta-malam-2336.airyoasis16384.chatgpt.site) uses Sites source revision `666075cd6406f2c0e8ee81ce81e1cc0547ddfbe4` and retains the v4 cast, URL, access and leaderboard. The public JavaScript entry matched the packaged file byte for byte.

## What changed

The platform lamp projections could fill the aisle as their centres passed behind the camera. The renderer now fades invalid projections and confines the glow to the platform side of the train. Exposure follows the carriage power level independently of where the player looks. Adaptive resolution changes now happen before drawing so the player keeps the finished frame. A turn can no longer stretch a bright edge from an old window reflection across a pane.

The lighting pass removed the repeated tunnel sweep, platform flicker, pulsing screen effects and extra power dips. It also softened reflections on wet floors and waves, adjusted steel and fabric shading, and attached frost to the moving glass. The opening blink, story transitions and scares remain. These tests cover specific visual regressions and do not certify photosensitivity safety.

## Verification

Each station test renders the same aisle view with and without platform glow at 101 points across 20 metres. At 96 × 54 samples, the test counts the fraction of pixels whose green channel changes by more than 18 out of 255. A change covering more than 1% of the frame fails the position. The baseline is the local build captured before this work.

| Scene | Baseline failures on desktop | Live desktop failures | Live phone profile failures |
| --- | ---: | ---: | ---: |
| Car 1 at Palmerah | 43 | 0 | 0 |
| Car 4 at Pondok Ranji | 35 | 0 | 0 |

The visible tube control retained glow on both profiles. Exposure held steady at four viewing angles in each scene. In car 1, six forced resolution changes cleared six completed frames in the baseline and zero on the live site.

The desktop and touch emulation runs each finished seven cars and three puzzles without a wrong answer. The flood sequence was replayed after adjusting the foam. The project and hosted test suites passed. The browser blocked a Cloudflare inline script absent from the build. The live checks logged that event separately, kept the content security policy intact and passed with no game errors. Tests used Chrome on a Mac, including mobile emulation. Physical phones were not tested.

For local reproduction start the game server and run `node tools/web/check-frame-resize.mjs` and `node tools/web/check-platform-glow.mjs`. Add `--opening` for car 1 and `--small` for the phone profile. The browser checks use a local Playwright installation or the `PLAYWRIGHT_PATH` environment variable. Local screenshots are in `Previews/Car1-Palmerah.jpg`, `Previews/Car2-Swim.jpg`, `Previews/Car4-Pondok-Ranji.jpg` and `Previews/Car5-Aisle.jpg`.

## 3D toolkit assessment

The host is an Apple M5 with 16 GiB unified memory, macOS 26.2 on arm64 and Node.js 22.22.0. The target is the existing WebGL 2 game. The Mac has no CUDA device. The existing Blender carriage, baked lighting, models and rigs were retained. The new surface details and lighting are procedural approximations. No geometry, skeleton, external shader library, model weights or new scans were shipped. The scan inventory review excluded private Renderpeople files from the browser distribution. No private assets were sent for processing. See [asset credits](../CREDITS.md).

| Toolkit entries | Status | Contribution or reason |
| --- | --- | --- |
| 01 Blender MCP | Outside scope | No live Blender edit was needed. The existing carriage authoring script supplied physical window and lamp dimensions for the shaders. |
| 02 FreeCAD, 03 OpenSCAD, 04 CadQuery, 05 Manifold | Outside scope | No mechanical design, solid modelling, mesh booleans or manufacturing variants. |
| 06 3D Gaussian Splatting, 09 Nerfstudio, 12 PlayCanvas SuperSplat, 14 gsplat | Outside scope | No capture dataset to train, edit or reproject. The game generates lamp ellipses from fixture coordinates in its own WebGL shader. |
| 07 Hunyuan3D-2, 08 TRELLIS, 10 TripoSR, 19 InstantMesh | Outside scope | No mesh inference or generated objects. Existing models already define the scene. |
| 11 Three.js | Used | Version 0.188.0, MIT. Rendered the existing train, platform effects and material maps with revised GLSL and frame scheduling. Validated the WebGL output with the paired renders, resolution checks and playthroughs above. |
| 13 Google model-viewer | Outside scope | No new GLB or AR deliverable. The custom shaders and game camera require the actual renderer. |
| 15 LYGIA | Outside scope | Native GLSL and existing texture samples cover the required projection, falloff and reflection calculations. No external shader code was needed. |
| 16 LivePortrait | Outside scope | No facial animation or portrait transfer. |
| 17 Open3D, 18 MeshLab, 20 trimesh | Outside scope | No depth registration, mesh repair, conversion or topology changes. The existing seating, grip, geometry and exterior checks covered the unchanged models. |
