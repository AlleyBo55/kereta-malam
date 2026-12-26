# Kereta Malam — Indonesian KRL horror game

[![Kereta Malam. The last train at Palmerah, 23:36 WIB.](public/social/kereta-malam.jpg)](https://kereta-malam-2336.airyoasis16384.chatgpt.site/)

**[Play in your browser](https://kereta-malam-2336.airyoasis16384.chatgpt.site/)** · [Bahasa Indonesia](#bahasa-indonesia) · [Run locally](#run-locally) · [Credits and asset licenses](CREDITS.md)

The carriage is empty. The display says **02 PENUMPANG**. Who’s the other passenger?

At 23:36, Kai boards the last KRL commuter train out of Palmerah. His sister calls to ask why his bedroom light is on. He’s still four stops from home.

Make your way through seven cars, solve puzzles and decide what to share with the strangers you meet. There are two endings. Get off at Sudimara.

![An empty carriage with an orange display counting two passengers.](docs/images/passenger-count.jpg)

## How to play

Use a WebGL 2 browser on a computer or phone. Headphones help you hear where sounds are coming from. The game has Indonesian dialogue, English subtitles and AI-generated voices. Expect blood, flooding, flashing lights and jump scares.

| Action | Keyboard and mouse | Touch |
| --- | --- | --- |
| Walk and look | WASD to walk, drag to look | Drag on the left to walk and on the right to look |
| Sprint | Hold Shift | Hold Run |
| Interact | F | Tap the interaction prompt |
| Turn around | Space | Tap Turn |

## Bahasa Indonesia

Gerbongnya kosong. Di layar tertulis **02 PENUMPANG**. Kalau yang satu Kai, yang satunya lagi siapa?

Pukul 23.36, Kai naik KRL terakhir dari Palmerah. Kakaknya menelepon. Kok lampu kamar Kai sudah menyala, padahal dia masih empat stasiun dari rumah?

[Mainkan Kereta Malam](https://kereta-malam-2336.airyoasis16384.chatgpt.site/). Telusuri tujuh gerbong, pecahkan teka-teki, dan turun di Sudimara. Kalau ada yang minta ditemani, kamu mau berhenti sebentar?

**Palmerah → Kebayoran → Pondok Ranji → Jurangmangu → Sudimara**

![Palmerah station as seen in Kereta Malam](docs/images/palmerah.jpg)

## Run locally

Tested with Node.js 22.22 and npm 10. The playable assets and recorded dialogue are included. You can build and play without an account, API keys or an environment file.

```sh
git clone https://github.com/AlleyBo55/kereta-malam.git
cd kereta-malam
npm ci
npm run dev
```

Open [localhost:5178](http://127.0.0.1:5178/). Stop the dev server before starting the production preview on the same port.

| Command | Result |
| --- | --- |
| `npm test` | Checks the journey, scene layout, characters, scores and activity tracking |
| `npm run build` | Creates the production site in `dist/` |
| `npm start` | Serves the built site locally with a SQLite score database under `.work/` |
| `npm run offline` | Creates `KRL-2336.html` for offline play without the online leaderboard |

## Inside the project

- [src/](src/) contains the Three.js renderer, game logic and Web Audio code. Start with [main.js](src/main.js) and [story.js](src/story.js).
- [public/a/](public/a/) holds the packed scenery, textures and character assets. [public/audio/manifest.json](public/audio/manifest.json) maps sound cues to recordings.
- [tools/web/](tools/web/) contains the local server, packaging scripts and tests. The optional art tools under [tools/](tools/) use separate authoring software and source files. The web build uses the packed assets directly.

Keep `dist/`, the standalone HTML file, local databases and credentials out of Git. The [MIT license](LICENSE) covers the original software. Third-party assets have [separate terms](CREDITS.md), including a noncommercial character model.
