# DArk — README.md

A tactical top-down 2D shooter built on the HTML5 Canvas API and the Web Audio API. The player navigates a procedurally generated underground facility, fights three distinct enemy archetypes, collects loot, and upgrades gear at a black-market shop.

---

## Table of Contents

1. [Rendering Flow](#1-rendering-flow)
2. [Game Loop Structure](#2-game-loop-structure)
3. [State Management Approach](#3-state-management-approach)
4. [Collision Detection Method](#4-collision-detection-method)
5. [Room Generation Logic](#5-room-generation-logic)
6. [Entity System](#6-entity-system)
7. [Audio Engine](#7-audio-engine)
8. [Input Handling](#8-input-handling)
9. [UI & Overlay System](#9-ui--overlay-system)
10. [Quick Start](#10-quick-start)

---

## 1. Rendering Flow

The game uses a single 2D canvas context (`ctx`) that covers the full browser viewport. Drawing happens in strict back-to-front order inside the main `animate()` function:

| Layer | Description |
|-------|-------------|
| **Background** | Midnight structural grid (`#0a0f1d`) |
| **Flashlight / Vision Cone** | A radial wedge centered on the player that masks the world. The grid is first drawn at 25 % opacity outside the cone, then the cone is clipped and the grid is redrawn at full opacity inside it. *(Note: the `ctx.clip()` call is currently commented out, making the whole map visible.)* |
| **Enemies** | Colored circles with neon shadows and floating health bars. |
| **Projectiles** | Player bullets (gold), enemy bullets (red), sniper rounds (cyan). All are drawn with glow effects. |
| **Loot Boxes** | Pulsing gold squares spawned in room centers. |
| **Shop Counter** | Green circular stall with a "$" glyph. |
| **Explosion Particles** | Shockwave rings and directional flame sparks. |
| **Player** | Glowing cyan core + directional pointer line. |
| **HUD** | Top-left vitals bar (health + credits). |
| **Overlays** | Help menu, Pause screen, Shop menu, Game Over screen. |

**Performance note:** Every frame begins with `ctx.clearRect(0, 0, canvas.width, canvas.height)` and ends with `requestAnimationFrame(animate)`.

---

## 2. Game Loop Structure

The loop is a classic **update-draw** cycle driven by `requestAnimationFrame`:

```
animate()
├── Early-return gates (Help / Pause / Game Over / Shop)
├── Clear canvas
├── Background & flashlight render
├── Enemy update + draw
├── Bullet update + draw
├── Loot box draw + collision
├── Shop draw + proximity detection
├── Particle update + draw
├── Player draw
├── Collision resolution (enemy vs player, bullet vs enemy)
├── HUD draw
└── requestAnimationFrame(animate)
```

**Key rule:** If any overlay flag (`isHelpMenuOpen`, `isPaused`, `isGameOver`, `isShopMenuOpen`) is true, the function renders the overlay UI and returns immediately—no simulation logic runs underneath.

**Win/Lose condition:**
- **Win:** `enemies.length === 0` triggers `isGameOver = true` and displays "MISSION SUCCESSFUL".
- **Lose:** Player health drops to 0; `triggerGameOver()` plays the death theme and locks the loop into the Game Over overlay.

---

## 3. State Management Approach

State is held in **global module-level variables** rather than a centralized store. The game uses a **flag-based state machine** for high-level modes and **array-of-objects** for dynamic entities.

### Global Flags
| Flag | Purpose |
|------|---------|
| `isPaused` | Halts simulation; shows pause overlay. |
| `isGameOver` | Locks input (except 'R' to reboot) and shows end screen. |
| `isHelpMenuOpen` | Toggles the "H" databank overlay. |
| `isShopMenuOpen` | Toggles the black-market purchase window. |
| `playerIsInvincible` | Brief invulnerability frame after taking follower damage. |

### Entity Containers
```js
let enemies = [];          // Enemy instances
let projectiles = [];      // Player bullets
let enemyprojectiles = []; // Standard enemy bullets
let sniperprojectiles = []; // Sniper rounds (pierce walls)
let lootBox = [];          // Collectible money crates
let explosionParticles = []; // Visual FX
let grid = [];             // Static room geometry
```

### Player Stats
```js
let playerHealth = 100;
let money = 2000;
let bulletdamage = 1;
let bombCount = 0;
let hasAmmoUpgrade = false;
let angle = 0;   // Aiming direction (degrees)
let dx, dy;      // Player position
```

**State transitions** happen inline inside event handlers and the update loop (e.g., `isPaused = !isPaused`, `state = "CHASE"`). There is no dedicated state-transition dispatcher.

---

## 4. Collision Detection Method

The engine uses two complementary techniques: **AABB** for static geometry and **circle distance** for dynamic entities.

### 4.1 Player vs. Walls (AABB + Door Exemptions)
`checkcollision(nextX, nextY)` iterates every room cell:
1. **Boundary guard:** Reject if the player would leave the canvas.
2. **Broad phase:** Skip rooms the player is not near.
3. **Door exemption:** If the player is within a 30 px door gap (centered on a wall), collision is ignored for that wall segment.
4. **Narrow phase:** If the player is within a 5 px padding of any solid wall edge, return `true` (blocked).

### 4.2 Bullets vs. Walls (Reflection)
`updateBullets()` resolves per-bullet, per-room wall hits:
- Horizontal walls flip `vy`; vertical walls flip `vx`.
- Door gaps are checked with a 2 px tolerance.
- Non-sniper bullets are destroyed after **20 wall bounces**.
- Sniper bullets (`isSniper === true`) pass through all walls unconditionally.

### 4.3 Entity vs. Entity (Circle Distance)
```js
const dist = Math.hypot(a.x - b.x, a.y - b.y);
if (dist < a.radius + b.radius) { /* hit */ }
```
Used for:
- Player bullets vs. enemies (`checkEnemyCollision`)
- Enemy bullets vs. player (`checkPlayerCollision`)
- Follower enemies vs. player (melee contact damage)
- Loot boxes vs. player (collection)
- Shop proximity detection

---

## 5. Room Generation Logic

The map is a **uniform grid** of square rooms generated once at startup.

### Parameters
- **Room size:** 150 × 150 px
- **Step / spacing:** 180 px (creates a 30 px gap between rooms)
- **Padding from screen edge:** 50 px

### Algorithm
```
for x from 50 to canvas.width  - 150 step 180:
  for y from 50 to canvas.height - 150 step 180:
    create cell at (x, y)
    assign one random door on one of four walls
    store door segment coordinates in cell
```

### Door Assignment
Each room gets exactly **one door** placed randomly on one wall:
- **Top:**    `(x + 60, y)` → `(x + 90, y)`
- **Left:**   `(x, y + 60)` → `(x, y + 90)`
- **Bottom:** `(x + 60, y + 150)` → `(x + 90, y + 150)`
- **Right:**  `(x + 150, y + 60)` → `(x + 150, y + 90)`

The 30 px width (60–90) is centered on the 150 px wall.

### Enemy Spawning
After the grid is built, `initEnemies()` places one enemy per room at a random position inside the playable interior:
```js
const randx = Math.random() * 110 + (cell.x + 20); // 20 px padding
const randy = Math.random() * 110 + (cell.y + 20);
```

### Loot & Shop Spawning
- **Loot boxes:** A random subset of rooms (20 % chance each) receives a gold crate centered at `(cell.x + 75, cell.y + 75)`.
- **Shop:** Exactly one shop counter is spawned at a random room center at game start via `spawnShop()`.

---

## 6. Entity System

### Enemy AI (Finite State Machine)
Each enemy has four states driven by distance to the player:

| State | Trigger | Behavior |
|-------|---------|----------|
| **IDLE** | `dist > 250` | Do nothing. |
| **ALERT** | `250 > dist > 200` | Stare; transition to CHASE if closer. |
| **CHASE** | `dist < 200` | Move toward player (except Shooters & Snipers). |
| **ATTACK** | `dist < 150` (Shooter) or `< 700` (Sniper) | Fire projectiles on cooldown. |

### Enemy Types
| Type | Visual | Movement | Attack |
|------|--------|----------|--------|
| **Shooter** (80 %) | Red | Static in CHASE | 3 s cooldown, 8 px/s bullet |
| **Follower** (10 %) | Purple | Moves in CHASE | No shooting; melee contact damage (2 HP) |
| **Sniper** (10 %) | Blue | Static always | 6 s cooldown, 15 px/s wall-piercing round |

### Player
- **Movement:** 10 px per keypress (Arrow keys).
- **Aiming:** `F` / `G` rotate the reticle ±10°.
- **Shooting:** Spacebar fires a 8 px/s projectile.
- **Bomb:** `B` key consumes one bomb to clear all enemies within 150 px radius.

---

## 7. Audio Engine

A lightweight Web Audio API wrapper (`AudioEngine`) generates all sound effects procedurally via oscillators. It initializes lazily on the first user interaction to satisfy browser autoplay policies.

| Method | Waveform | Effect |
|--------|----------|--------|
| `playShoot()` | Triangle | High-pitch slide-down "pew" |
| `playEnemyShoot()` | Sawtooth | Low grunt-like shot |
| `playSniperShoot()` | Sine | Whiplash laser beam |
| `playDamage()` | Sawtooth | Crunch/crackle distortion |
| `playEnemyDeath()` | Square | Digital up-down poof |
| `playPlayerDeath()` | Sawtooth | Dramatic falling game-over tune |
| `playTransition()` | Sine | Sci-fi room-transition sweep |

---

## 8. Input Handling

A single `keydown` listener handles all input. The handler is segmented by priority:

1. **Global shortcuts:** `H` toggles help (always active).
2. **Shop menu:** `1`, `2`, `3` purchase items; `Esc` / `E` closes menu.
3. **Game Over:** `R` reboots the system.
4. **Pause:** `P` toggles pause.
5. **Gameplay:** Arrow keys, `F`/`G`, `Space`, `B`.

**Input blocking:** If an overlay is open, movement and combat keys are ignored.

---

## 9. UI & Overlay System

### Help Menu (`H`)
- Semi-transparent dark mask.
- Centered pane with lore, tactical controls, and shop catalog.

### Pause Screen (`P`)
- Dark overlay + "GAME PAUSED" text + resume instruction.

### Shop Menu
- Proximity-based: stand near the green "$" stall for 3 seconds.
- Countdown bubble appears above the stall.
- Modal window with three purchase options:
  1. **Disruption Core (Bomb)** — $40
  2. **Kinetic Upgrade** — $150 (max 3 damage)
  3. **Nanite Restoration Kit** — $50 (+30 HP, capped at 100)

### Game Over Screen
- Red overlay.
- "MISSION SUCCESSFUL" (all enemies cleared) or "SYSTEM FAILURE" (death).
- Displays final credits and a pulsing "PRESS 'R' TO REBOOT" prompt.

### HUD
- Top-left panel: **VITALS** (health %) and **CREDITS** ($).

---

## 10. Quick Start

1. Open `index.html` in any modern browser.
2. Click the canvas to unlock audio (browser policy).
3. Use **Arrow Keys** to move, **Space** to shoot, **F/G** to aim.
4. Press **H** for the full instruction databank.
5. Stand near the green **$** shop for 3 seconds to buy upgrades.
6. Press **P** to pause; **R** to reboot after game over.

---

*Built with vanilla JavaScript, HTML5 Canvas, and the Web Audio API.*
