# Flock & Knock — game plan

A local-Wi-Fi party game for 1–8 players on phones/tablets (Android Chrome), hosted from a PC.

## Core loop (2-minute rounds)
- Chubby sky birds run around a floating-island arena collecting crystals. **Score = crystals held.**
- **Dash** (one button) is the only action. Dashing into someone knocks them back and makes them
  **drop ~1/3 of their crystals** (scattered, grab-able by anyone — the victim can't re-grab for 0.8s).
- Fall off the edge → respawn after ~1.5s, lose 1/2 of your crystals; they rain back onto the main island.
- **Leader wears a crown** — hitting the crowned player drops double. (Comeback / pile-on dynamic.)
- **Geyser** in the centre erupts every ~20s, spraying a burst of crystals (pulls everyone into the scrum).
- **Bounce pads** launch you to small satellite islets with richer crystals (risky small edges).
- **Final 20s = FRENZY**: crystals worth 2. Results podium, then one-tap "Play again".

Why this is fun for families: one control + one button; constant interaction (every pickup is
contestable); rubber-banding (crown, scatter, geyser) keeps kids in it vs adults; rounds are short.

## Controls (touch first)
- Left 55% of screen: **floating joystick** — appears where the thumb lands, follows if dragged past rim.
- Right side: big **DASH** button (≥ 96px, thumb-reach from bottom-right), cooldown ring.
- Multi-touch via Pointer Events tracked by pointerId; `touch-action:none`, no zoom, no text selection,
  no context menu, no pull-to-refresh. Landscape-first, works in portrait. Haptics via `navigator.vibrate`.
- Fixed follow camera (no camera control needed) → joystick direction = screen direction.
- Desktop: WASD/arrows + Space/Shift.
- Fullscreen + orientation lock on first tap (Android Chrome). Screen Wake Lock needs https, so on home Wi-Fi the screen stays on only while it is being touched.

## Architecture
- `server/` Node: one port (8080) serves the client and a WebSocket (`/ws`). Authoritative sim at
  30 Hz, snapshots 20 Hz. Bots fill empty slots. Dev mode embeds Vite as middleware (HMR).
- `shared/` deterministic movement/physics + arena layout, used by server and client prediction.
- `src/` three.js client: own-player prediction with soft reconciliation; others interpolated ~100 ms.
- `blender/build_game_assets.py` (run via the Blender Lab MCP add-on) generates `public/models/game.glb`
  from `shared/arena.json` (so visuals match colliders) and `public/models/(bird, crystal, crown in the same file)` (rigid-part
  birds; animated procedurally in three.js and tinted per player).
- Adaptive quality: DPR cap 1.5 on touch devices, drops to 1.0 if FPS < 45; no post-processing on mobile.

## Test plan
1. Node sim tests (movement, falls, dash hits, drops, round flow).
2. Headless WebSocket smoke test: N fake clients + bots play a shortened round end-to-end.
3. Claude in Chrome: multiple tabs as players at phone/tablet viewport sizes, synthetic multi-touch
   pointer events for joystick + dash, screenshots of lobby/HUD/results, FPS checks.
4. Real devices on the home Wi-Fi (scan QR) — needs the Windows firewall to allow Node on Private networks.

## Playtest decisions (December 2026)

Measured with scripted players of different skill over hundreds of simulated rounds. Keep these unless new tests say otherwise.

- **Losing half as leader, and the 30-crystal cap, stay.** They are what gives a young child a chance: capping losses at 10 dropped the child to 0–2% wins.
- **Hits never transfer points to the attacker.** Letting attackers keep half raised the strongest player to 92% wins.
- **Islets do not refill while occupied** (20 s otherwise). Before, standing still on one won 37% of equal-skill rounds; now 0%.
- **Birds in the bottom half get longer protection after a hit** (2.8 s against 1.1 s), and last place finds double-value fresh crystals.
- **The crown needs 5 points and a 2-point lead**, so it does not flicker.
- **Trophies go to the best-placed person**, never to a computer bird, when two or more people play. Three wins the night.
- **Easy computer birds**: a child alone against three wins about 35% of rounds, against 12% on Normal.
- **Each bird colour has its own hat**, and colours differ in lightness, for colour-blind players.
