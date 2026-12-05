# SharawanabhawaBus Simulator — Product Spec (v1.0)

*Owner: Product · Platform: Android (APK, sideload) + Web · Date: 2026-12-05*

## 1. Vision
A real-time 3D bus driving simulator built around **Indian roads and cities**, with the depth players
love in the genre leaders, but with Indian flavour: ghat roads, auto-rickshaws, cows on the road,
toll plazas, state-transport style buses and loud multi-tone horns. Players can also switch country
and road type (dirt, desert, mountain, snow, coastal, expressway) for variety.

## 2. Competitive scan

| App | What players love | What we take | Gaps we fix |
|---|---|---|---|
| **Bus Simulator Indonesia (BUSSID)** – Maleo | Custom liveries, local buses, fun horns ("telolet"), authentic local places, mods | Livery painter, multiple horns, local identity | Indonesia-only map |
| **Bus Simulator: Ultimate** – Zuuks (Turkey) | Run a bus company, hire drivers, set routes/fares, passenger reviews, tolls, weather | Company/garage economy, passenger rating, tolls, dynamic weather | New routes/countries locked behind paid gold — **we unlock with in-game money only** |
| **Bus Masters India / Indian Bus Simulator** – Highbrow | City, highway, village and hill sections | Mixed road types per route | Few countries, limited views |
| Fan sims (itch.io) | Hairpin bends, tunnels, up/down roads | Ghat hairpins with guard rails | Rough polish |

## 3. Target users
Indian mobile players (14–40) who enjoy driving sims; bus enthusiasts ("busfans"); casual players who want
a 5–10 minute route. Mid-range Android phones must hold ~30–60 fps.

## 4. Feature set (v1.0 — shipped in this build)

### 4.1 Driving modes
- **Career** – pick a route, carry passengers stop-to-stop, earn fares, get rated.
- **Free Drive** – any country × any road type × any weather, no timetable, unlimited fuel option.

### 4.2 Countries & routes
| Country | Drives on | Sample routes |
|---|---|---|
| **India** (default) | Left | Mumbai→Pune (Expressway), Delhi→Agra (Highway), Bengaluru→Mysuru (Highway), Chennai→Puducherry (Coastal ECR), Jaipur→Jaisalmer (Desert), Manali→Leh (Mountain dirt/snow), Kochi→Munnar (Ghat), Hyderabad city loop (City), Varanasi→village (Dirt) |
| Indonesia | Left | Jakarta→Bandung, Surabaya→Malang |
| Turkey | Right | Istanbul→Bursa, Antalya→Konya |
| USA | Right | Las Vegas→Death Valley (Desert), Denver→Aspen (Snow) |
| Germany | Right | Munich→Salzburg Autobahn |
| UAE | Right | Dubai→Abu Dhabi, Dubai→Hatta (Desert) |

### 4.3 Road types (each changes geometry, grip, bumpiness, scenery, speed limit)
Expressway · Highway · City · Village Dirt · Desert · Mountain Ghat · Coastal · Snow

### 4.4 Weather & time
Clear · Rain (wet grip, rain drops, wipers) · Fog · Snow · Day / Dusk / Night (headlights matter).

### 4.5 Buses (garage)
| Bus | Seats | Top speed | Character |
|---|---|---|---|
| City Ordinary | 40 | 70 km/h | Cheap, nimble, rattly |
| Mini Bus | 22 | 85 km/h | Fast, tight turns |
| Express Coach | 45 | 100 km/h | Balanced |
| Sleeper Coach | 30 berths | 95 km/h | Higher fares, long |
| Luxury Multi-axle | 49 | 115 km/h | Smooth, premium fares |
| Double Decker | 70 | 65 km/h | Huge capacity, sways |

Buy with in-game money. **Livery painter**: body, stripe, roof colours + company name + destination LED board.

### 4.6 Camera views (tap camera button to cycle)
Cockpit (driver seat, steering wheel, dashboard, working wipers + **live side mirrors**) · Chase · Far chase ·
Top-down · Cinematic side · Passenger seat · Front bumper.

### 4.7 Controls
- Touch steering wheel (drag to rotate) **or** left/right buttons **or** tilt.
- Accelerator & brake pedals, handbrake, gear **D / N / R**, automatic gearbox.
- Horn (4 horn styles incl. multi-tone "Indian musical horn"), indicators, hazard, headlights, wipers, doors.
- Keyboard on desktop: arrows/WASD, Space handbrake, H horn, C camera, O doors, Q/E indicators, L lights.

### 4.8 Gameplay systems
- **Bus stops**: stop inside the bay, open doors, passengers board/alight, fares collected.
- **Passenger comfort**: harsh braking, sharp turns at speed, potholes and crashes reduce rating (★ 1–5).
- **Timetable**: on-time bonus; late penalty.
- **Traffic AI**: cars, trucks, auto-rickshaws, two-wheelers, oncoming lane traffic; cows/goats on Indian rural roads.
- **Rules**: speed limit by road, speed cameras → fines, collisions → damage + fine, wrong-side driving warning.
- **Toll plazas** on expressways, **fuel** consumption and refuel at fuel stations.
- **Damage** meter; repair in garage.
- **Company**: name your company, hire drivers for passive income per route you own.

### 4.9 HUD
Speedometer, RPM, gear, fuel, damage, mini-map with route & stops, next-stop distance, clock, money,
passenger count, rating, speed-limit sign.

### 4.10 Audio (synthesised, no asset downloads)
Engine (RPM-based), horn variants, indicator ticks, door hiss, rain, crash, cash sound.

### 4.11 Settings
Graphics quality (Low/Medium/High), traffic density, steering mode & sensitivity, units km/h–mph,
mirrors on/off, sound volume, left/right-hand drive override.

## 5. Non-goals for v1 (roadmap)
- Online multiplayer convoy (v2), real map data / GPS routes (v2), user mods import (v2),
  realistic 3D models from artists (v2 art pass), voice announcements in Hindi/Telugu/Tamil (v1.1).

## 6. Success metrics
D1 retention > 35 %, avg session > 8 min, ≥ 60 % of players try a non-default road type,
crash-free sessions > 99 %.

## 7. Tech decisions
- Three.js (WebGL) game bundled into a single offline HTML file (esbuild), hosted in an Expo/React-Native
  WebView shell → signed APK built by GitHub Actions. Same HTML runs on the web.
- Procedural road and scenery generation per route seed → tiny download, no map assets.
- Save data in localStorage.
