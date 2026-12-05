# SharawanabhawaBus Simulator 🚌

A real-time 3D bus driving simulator built around Indian roads and cities. You can also switch to Indonesia,
Turkey, USA, Germany or the UAE, and pick a road type: expressway, highway, city, village dirt, desert,
mountain ghat, coastal or snow pass. It runs **in any browser** and as an **Android app**, both from the same game file.

The full product spec and competitor scan is in [docs/PRODUCT_SPEC.md](docs/PRODUCT_SPEC.md).

## Features
- **Career mode**: 10 Indian routes (Mumbai→Pune, Delhi→Agra, Kochi→Munnar ghat, Manali→Leh snow, Jaipur→Jaisalmer desert…) plus routes in 5 other countries.
  Stop in the bay, open the doors, passengers get off and on, tickets are paid, there's a timetable with on-time bonuses, and a comfort rating out of 5 stars.
- **Free drive**: any country × any road type × any weather × any time, with traffic density and unlimited fuel options.
- **7 camera views**: driver cockpit (turning steering wheel, live dashboard, wipers, **working side mirrors**), chase, far chase, top-down, cinematic, passenger seat and bumper. Drag the screen to look around.
- **Weather and time**: clear, rain, fog, snowfall; day, dusk, night (headlights light the road).
- **Traffic AI**: cars, SUVs, trucks with "Horn OK Please" art, auto-rickshaws, bikes and buses, with oncoming traffic and overtaking. Cows and camels wander the road; honk and they move.
- **Rules and economy**: speed cameras, toll plazas with barriers, fuel stations, speed breakers, potholes, collision and wrong-side fines, damage and repairs.
- **Garage**: 6 buses (City, Mini, Express, Sleeper, Luxury multi-axle, Double decker), a livery painter and 4 horns, including a musical desi horn.
- **Company**: name your company and hire drivers who earn while you play and while you're away.
- **Navigation map**: north-up (default) or heading-up, 4 styles (Map, Satellite, Terrain with contours, Night), 5 zoom levels, compass and scale bar. Tap the minimap (or press M) for a full-screen route map with pan/pinch zoom, every stop, fuel, toll and speed cameras.
- **Controls**: touch steering wheel (tap the centre to honk), left/right buttons, or tilt; pedals, D/N/R gears and handbrake. On desktop: the keyboard.

### Keyboard (browser)
↑/W accelerate · ↓/S brake · ←/→ or A/D steer · Space handbrake · H horn · O doors · C/V camera · Q/E indicators · Z hazard · L lights · I wipers · M map · R reverse · N neutral · P/Esc pause

## Project layout
```
web/          the game (Three.js), bundled by esbuild into ONE offline HTML file
  src/        data, road + terrain generator, scenery, models, traffic, physics/game, UI, audio
  build.mjs   -> web/dist/index.html (browser) and app/gameHtml.js (Android)
  serve.mjs   tiny local server for testing
app/          Expo / React-Native shell: a full-screen WebView that runs the game offline
.github/workflows/build.yml   builds the website + signed APK on every push to main
```

## Play in the browser
- **Locally:** `cd web`, then `npm install`, then `node build.mjs`, then open `web/dist/index.html` in Chrome or Edge, or run `node serve.mjs` and go to http://localhost:5178.
- **Online (GitHub Pages):** once the repo is on GitHub, go to **Settings → Pages → Source** and choose **GitHub Actions**. Every push then deploys the game to `https://<your-user>.github.io/<repo>/`. That link works on phones too: open it, tap **⛶ Full screen**, and turn the phone sideways.
  If Pages is off, only the `pages` job fails. The APK still builds.

## Getting the APK
1. Open **GitHub Desktop** → *File → Add local repository…* → pick `D:\SubbuCode\MobileApps\SharawanabhawaBus`.
2. Click **Publish repository** (keep it private if you like).
3. On github.com, open the repo → **Actions** → wait for **Build SharawanabhawaBus (APK + website)** to turn green (about 10 minutes).
4. Open the run → **Artifacts** → download **SharawanabhawaBus-apk** → unzip → copy `SharawanabhawaBus.apk` to the phone and install it (allow "install unknown apps").

Signing uses the committed keystore `app/keystore/release.keystore` (alias `safarbus`, password `safarBus2026`), so updates install over the old version.

## Changing the game
Edit files in `web/src`, run `node build.mjs` inside `web`, and refresh the browser. Commit and push, and the APK and website rebuild.
