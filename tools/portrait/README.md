# Kereta Malam character production

The two car 3 studies share the playable character's identity, proportions, costume and bind pose. The studio files use Blender 5.1 and Cycles, a grey sweep, a fixed 85 mm camera and 24 fps. The guide performs a 361-frame take. The visitor holds a near-still pose. These are adaptations of [the portrait brief](https://x.com/davydov_ai/status/2136823319412314168) to an existing game. We kept the long hair, Pulang shirt and stained visitor design in the game. The studio visitor uses an unprinted cotton dress. The original prompt's separate bob-haired model, different outfit and studio backdrop do not appear in the train.

## Building the private masters

Run at the project root with Node, the project's dependencies, Python 3.11 with NumPy, a local Playwright installation, Chrome and Blender. Local exports stay under the ignored directory `.work/portrait`. Keep these files out of the website. The Blender sources reuse the current project textures and meshes. The existing authoring pipeline names florah (CC BY-NC 4.0) and lizhiqiang (CC BY 4.0) in `src/hooded.js`. Check the original asset rights before commercial use or redistribution. No Renderpeople archive models are included.

```sh
B=/Applications/Blender.app/Contents/MacOS/Blender
node tools/portrait/unpack.mjs
python3.11 tools/portrait/mesh.py
python3.11 tools/portrait/groom.py
node tools/portrait/print.mjs
for role in guide visitor
do
  "$B" --factory-startup -b -t 4 --python-exit-code 1 -P tools/portrait/build.py -- "$role" --save --frame 144
done
for role in Guide Visitor
do
  "$B" --factory-startup -b ".work/portrait/$role.blend" -t 4 --python-exit-code 1 -P tools/portrait/verify.py
done
```

The unpacker reads the original rig and hairstyle guides from the local pre-bake commit. For a rebuilt wardrobe, run the existing `tools/cast/build.sh` first and pass `--fresh` to the unpacker. The print step accepts the path to a local Playwright index.mjs as an optional argument. It runs the game's shirt artwork on an empty canvas.

The studio rig uses the game's Y-up bind space in metres. The scalp and wardrobe follow a restrained upper-body pivot. The eye structures include separate curved corneal surfaces, radial iris pigment, upper and lower lids, and individual tapered lashes. Face shapes move the cheeks, mouth, brow, lids and visible teeth. Hardware skinning in the game keeps the existing 52 joints. The two animation systems share the actor but have different timing so the live conversation can respond to the player.

## Reviewing an expression

```sh
"$B" -b .work/portrait/Guide.blend -t 4 --python-exit-code 1 -P tools/portrait/render.py -- 960 24 144
"$B" -b .work/portrait/Guide.blend -t 4 --python-exit-code 1 -P tools/portrait/proof.py -- 1 361 512 5 9
ffmpeg -framerate 24 -start_number 1 -i .work/portrait/Guide-frames/portrait-%04d.png -c:v libx264 -pix_fmt yuv420p -crf 16 -movflags +faststart .work/portrait/Guide-motion.mp4
```

The proof arguments give the first and last frames, width, sample count and hair stride. The preview keeps one of every nine strands and increases coverage in memory. Set the stride to 1 for all curves. The editable files keep the full set. Frame 27 tests a blink, 53 the glance, 144 recognition, 196 and 220 the laugh and 361 the resting smile.

## Baking the game

```sh
node tools/portrait/pack.mjs
node tools/web/check-portraits.mjs
npm test
npm run build
```

The pack step replaces only the hair data in the four car 3 runtime archives. Every full-size clump stores its centreline, weight, width and the coverage of four bands across the corresponding group of master hairs. The smaller versions keep a representative selection of bundles and fewer segments. They share the existing head and shoulder weights. The projection shader smooths subpixel detail as the camera moves away. The mobile bootstrap and car-by-car loader do not request the Blender files.

The game uses fitted cornea and lash geometry, iris refraction and local light diffusion with the train's light probes. Mas Bertopi has his own facial rig. The crowd uses its existing hair cards, eye joints and lower-detail materials. Kai remains in first person. These assets use real-time approximations for the memory and frame budgets of WebGL.
