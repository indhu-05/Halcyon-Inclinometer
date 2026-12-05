# Tidepool Eddy Inclinometer (v1.0.0)

**Tidepool Eddy Inclinometer** is a 2D coastal physics and route-balancing adventure built with HTML5 Canvas, CSS3, and modular vanilla JavaScript. Guide Eddy and his buoyant inclinometer rig across seven winding coastal switchback routes, balancing scientific cargo against hanging plumb-bob dynamics, thermal expansion/contraction cycles, swirling tidepool eddies, and rising moon-tide floodwaters.

---

## Game Overview

- **2D Plumb-Bob Pendulum Physics:** Delta-time pendulum simulation with gravity, angular velocity, angular acceleration, damping, and smooth recovery.
- **Cargo Weight & Center-of-Mass Balancing:** Seven coastal cargo loads (`6.0 kg` to `26.0 kg`) rigidly attached to the inclinometer deck, influencing inertia, tilt bias, and load stability (`0–100%`).
- **Switchback Navigation & Sprite Collisions:** Winding coastal causeways featuring straight runs, uphill climbs, downhill drops, uneven terrain, tight hairpin switchbacks, low overhead cargo arches, rocks, and lane blockades.
- **Thermal Expansion & Contraction Cycles:** Continuous level-specific temperature phases (`Normal`, `Warm`, `Cool`) that expand or contract rig dimensions, alter pendulum length/damping, and shift stability.
- **Swirling Tidepool Eddies:** Animated stationary, oscillating, orbiting, and pulsing water currents plus dangerous vortex cores that gently push the rig and challenge balance.
- **Moon-Tide Countdown & Route Blocking:** Real-time lunar phase display, rising floodwater gauge, advance ocean-blue warnings, alternative dry detour lanes, and tide-expiry failure/retry handling.
- **Scoring, Ratings & LocalStorage Persistence:** Dynamic scoring from balance, safe navigation, checkpoint safety bonuses, completion time, and collision/unsafe-load penalties, paired with `S / A / B / C` ratings and saved level unlocks/high scores/audio settings.
- **Synthesized Coastal Audio:** Lightweight zero-asset Web Audio API engine generating layered coastal music, rolling ocean surf ambience, movement/swing cues, collision/warning alerts, thermal chimes, tide countdown pulses, and completion fanfares.

---

## Gameplay Instructions

1. **Press Play** on the Main Menu (or choose an unlocked level in **Level Selection**) and press **Space** or tap the Canvas to launch.
2. **Follow the Coastal Causeway** forward toward the golden **Beacon Buoy**, reaching intermediate **Checkpoints** for bonus points (`+125` when balanced safely, `+80` otherwise).
3. **Steer Around Hazards:** Use **Up / Down** (`W / S`) to shift lanes around boulders, low overhead arches (which collide with cargo), rockslides, and flooded lower lanes. Look for **Safe Lane** green guides when half the causeway floods.
4. **Keep the Plumb-Bob & Cargo Stable:** Monitor the color-coded **Balance** and **Load** meters (`Green >= 60%`, `Yellow 25–59%`, `Red < 25%`). Counter-steer smoothly in the opposite direction when tilt climbs or inside strong eddies.
5. **Beat the Rising Moon Tide:** Track the **Moon Tide** countdown, moon phase, and vertical water-level gauge in the top HUD. Reach the beacon before low-lying closures seal the path or the tide timer hits `00:00`.

---

## Controls

### Desktop (Keyboard)
| Key(s) | Action |
| :--- | :--- |
| `ArrowRight` / `D` | Move forward along the coastal route |
| `ArrowLeft` / `A` | Move backward / counter-steer |
| `ArrowUp` / `W` | Steer toward the upper lane of the causeway |
| `ArrowDown` / `S` | Steer toward the lower lane of the causeway |
| `Space` / `Enter` | Launch level / Pause & Resume / Continue after completion |
| `P` / `Esc` | Pause or Resume gameplay |
| `R` | Restart current level |
| `N` | Mute / Unmute all game audio |
| `M` | Return to Main Menu |

### Mobile & Tablet (Touch / Pointer)
- **Left / Right Pill Buttons** (bottom-left): Move backward or forward along the path.
- **Tap/Hold Above or Below Eddy** on the Canvas: Steer smoothly between upper and lower coastal lanes.
- **Corner HUD Controls** (bottom-right): Quick **Audio**, **Pause/Resume**, **Restart**, and **Menu** buttons.

---

## Seven-Level Progression

| Level | Name | Difficulty | Cargo Load (`Weight`) | Moon Phase & Tide Duration | Objective |
| :---: | :--- | :--- | :--- | :--- | :--- |
| **1** | **Sheltered Cove** | Calm (`1/7`) | Tide Vial Pack (`6.0 kg`) | Waxing Crescent · `95s` | Deliver the Tide Vial Pack across the sheltered S-curve before the creek floods. |
| **2** | **Rocky Tidepools** | Gentle (`2/7`) | Shell Specimen Box (`9.5 kg`) | First Quarter · `90s` | Haul the Shell Specimen Box up the rocky shelf switchback before high tide seals the ford. |
| **3** | **Thermal Trails** | Moderate (`3/7`) | Kelp Press Tank (`12.5 kg`) | Waxing Gibbous · `85s` | Guide the Kelp Press Tank through warm thermal vents and swirling trails to the beacon. |
| **4** | **Twisting Switchbacks** | Challenging (`4/7`) | Thermal Vent Core (`15.5 kg`) | Full Harvest Moon · `80s` | Balance the Thermal Vent Core around sharp switchbacks and overhead steam arches. |
| **5** | **Eddy Crossing** | Steep (`5/7`) | Basalt Core Drum (`19.0 kg`) | Waning Gibbous · `75s` | Steer the Basalt Core Drum safely past swirling gorge eddies before the cove floods. |
| **6** | **Rising Moon Tide** | Severe (`6/7`) | Deep Sonar Buoy (`22.5 kg`) | Last Quarter · `70s` | Outpace the surging twilight tide across three switchbacks with the Deep Sonar Buoy. |
| **7** | **The Final Coastal Passage** | Master (`7/7`) | Abyssal Bell Rig (`26.0 kg`) | King New Moon · `65s` | Command the Abyssal Bell Rig through maelstrom eddies and king tides to complete the survey. |

---

## Technologies Used

- **HTML5 Canvas 2D** — Responsive high-DPI logical `1280x720` stage, offscreen static terrain caching, pre-allocated particle pools, animated coastal environments, sprites, and Canvas HUD.
- **Vanilla JavaScript (ES6+)** — Clean modular `window.Tidepool` architecture (`config`, `state`, `audio`, `path`, `levels`, `environment`, `temperature`, `eddies`, `tide`, `scoring`, `particles`, `physics`, `collision`, `sprites`, `player`, `input`, `hud`, `renderer`, `menu`, `gameLoop`, `init`) with zero external libraries.
- **CSS3** — Responsive full-viewport flexbox shell, backdrop-filter coastal glass panels, interactive SVG level cards, and mobile touch/tablet media queries.
- **Web Audio API** — Procedural coastal music pads, LFO-modulated surf ambience, and cooldown-protected gameplay SFX.
- **LocalStorage API** — Persists level unlocks, completed levels, high scores, best letter ratings, and audio preferences.

---

## How to Run Locally

No build tools, package managers, or external servers are required:

1. **Direct Browser Launch:**
   Double-click `index.html` (or open `file:///.../index.html`) in any modern desktop or mobile browser (Chrome, Edge, Firefox, Safari).
2. **Optional Local HTTP Server:**
   ```bash
   python -m http.server 8080
   ```
   Then visit `http://localhost:8080` in your browser.
