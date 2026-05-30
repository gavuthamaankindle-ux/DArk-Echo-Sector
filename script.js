const canvas = document.getElementById('myCanvas');
const ctx = canvas.getContext('2d');
canvas.width = window.innerWidth;
canvas.height = window.innerHeight;

let isHelpMenuOpen = false; // Flags whether the "H" info deck is showing
let explosionParticles = []; // Holds all active explosion visual effects
let bulletdamage = 1
let money = 2000;
let lootBox = [];
let isPaused = false;
let isGameOver = false;
let shop = null;
let shopTimer = 0;          // Tracks how long player has stood near the shop
let isShopMenuOpen = false;  // Flags if the interactive menu window is
// Player custom stats that can be upgraded
let bombCount = 0;
let hasAmmoUpgrade = false;

// --- AUDIO ENGINE (Web Audio API) ---
const AudioEngine = {
  ctx: null,

  init() {
    // Initializes the audio context on first user interaction due to browser security
    if (!this.ctx) {
      this.ctx = new (window.AudioContext || window.webkitAudioContext)();
    }
  },

  playShoot() {
    this.init();
    if (!this.ctx) return;

    let osc = this.ctx.createOscillator();
    let gain = this.ctx.createGain();
    osc.connect(gain);
    gain.connect(this.ctx.destination);

    // High sharp pitch sliding down fast (Pew!)
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(800, this.ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(100, this.ctx.currentTime + 0.1);

    gain.gain.setValueAtTime(0.3, this.ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.01, this.ctx.currentTime + 0.15);

    osc.start();
    osc.stop(this.ctx.currentTime + 0.15);
  },

  playEnemyShoot() {
    this.init();
    if (!this.ctx) return;

    let osc = this.ctx.createOscillator();
    let gain = this.ctx.createGain();
    osc.connect(gain);
    gain.connect(this.ctx.destination);

    // Lower grunt-like shot
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(300, this.ctx.currentTime);
    osc.frequency.linearRampToValueAtTime(80, this.ctx.currentTime + 0.12);

    gain.gain.setValueAtTime(0.15, this.ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.01, this.ctx.currentTime + 0.15);

    osc.start();
    osc.stop(this.ctx.currentTime + 0.15);
  },

  playSniperShoot() {
    this.init();
    if (!this.ctx) return;

    let osc = this.ctx.createOscillator();
    let gain = this.ctx.createGain();
    osc.connect(gain);
    gain.connect(this.ctx.destination);

    // Whiplash laser beam effect (Fwhip!)
    osc.type = 'sine';
    osc.frequency.setValueAtTime(1500, this.ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(200, this.ctx.currentTime + 0.25);

    gain.gain.setValueAtTime(0.4, this.ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.01, this.ctx.currentTime + 0.3);

    osc.start();
    osc.stop(this.ctx.currentTime + 0.3);
  },

  playDamage() {
    this.init();
    if (!this.ctx) return;

    let osc = this.ctx.createOscillator();
    let gain = this.ctx.createGain();
    osc.connect(gain);
    gain.connect(this.ctx.destination);

    // Crunch crackle distortion
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(120, this.ctx.currentTime);
    osc.frequency.linearRampToValueAtTime(40, this.ctx.currentTime + 0.15);

    gain.gain.setValueAtTime(0.4, this.ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.01, this.ctx.currentTime + 0.2);

    osc.start();
    osc.stop(this.ctx.currentTime + 0.2);
  },

  playEnemyDeath() {
    this.init();
    if (!this.ctx) return;

    let osc = this.ctx.createOscillator();
    let gain = this.ctx.createGain();
    osc.connect(gain);
    gain.connect(this.ctx.destination);

    // Up and down digital poof sound
    osc.type = 'square';
    osc.frequency.setValueAtTime(200, this.ctx.currentTime);
    osc.frequency.linearRampToValueAtTime(400, this.ctx.currentTime + 0.08);
    osc.frequency.linearRampToValueAtTime(50, this.ctx.currentTime + 0.2);

    gain.gain.setValueAtTime(0.2, this.ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.01, this.ctx.currentTime + 0.2);

    osc.start();
    osc.stop(this.ctx.currentTime + 0.2);
  },

  playPlayerDeath() {
    this.init();
    if (!this.ctx) return;

    let osc = this.ctx.createOscillator();
    let gain = this.ctx.createGain();
    osc.connect(gain);
    gain.connect(this.ctx.destination);

    // Dramatic falling game over tune
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(300, this.ctx.currentTime);
    osc.frequency.linearRampToValueAtTime(50, this.ctx.currentTime + 0.8);

    gain.gain.setValueAtTime(0.5, this.ctx.currentTime);
    gain.gain.linearRampToValueAtTime(0.0, this.ctx.currentTime + 0.8);

    osc.start();
    osc.stop(this.ctx.currentTime + 0.8);
  },

  playTransition() {
    this.init();
    if (!this.ctx) return;

    let osc = this.ctx.createOscillator();
    let gain = this.ctx.createGain();
    osc.connect(gain);
    gain.connect(this.ctx.destination);

    // Sci-fi room transition sweep (Zwoop!)
    osc.type = 'sine';
    osc.frequency.setValueAtTime(150, this.ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(600, this.ctx.currentTime + 0.2);

    gain.gain.setValueAtTime(0.15, this.ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.01, this.ctx.currentTime + 0.25);

    osc.start();
    osc.stop(this.ctx.currentTime + 0.25);
  }
};

// --- STATE VARIABLES ---
const grid = [];
let enemies = [];
let projectiles = [];
let enemyprojectiles = [];
let sniperprojectiles = [];
let angle = 0;
// Spawning player at 100,100 to ensure they are safely inside the first 150px room
let dx = 10;
let dy = 10;
let direction = 'ArrowUp';
let playerHealth = 100;

// --- ENEMY CLASS ---
class Enemy {
  constructor(x, y) {
    this.x = x;
    this.y = y;
    this.state = "IDLE";
    this.health = 3;
    this.lastFired = 0;
    this.radius = 15;

    const rand = Math.random();
    if (rand > 0.9) {
      this.type = "sniper";
    }

    else if (rand > 0.1) {
      this.type = "shooter";
    }

    else {
      this.type = "follower";
    }
  }

  performAttack(playerX, playerY) {
    if (this.type === "follower") return;

    const now = Date.now();
    const cooldown = this.type === "sniper" ? 6000 : 3000;

    if (now - this.lastFired > cooldown) {
      const targetdx = playerX - this.x;
      const targetdy = playerY - this.y;
      const angleRad = Math.atan2(targetdy, targetdx);

      const bulletSpeed = this.type === "sniper" ? 15 : 8;
      if (this.type === "sniper") {
        sniperprojectiles.push({
          x: this.x,
          y: this.y,
          vx: Math.cos(angleRad) * bulletSpeed,
          vy: Math.sin(angleRad) * bulletSpeed,
          radius: 6,
          isSniper: true,   // ✅ camelCase
        });
        AudioEngine.playEnemyShoot();
      } else {
        enemyprojectiles.push({
          x: this.x,
          y: this.y,
          vx: Math.cos(angleRad) * bulletSpeed,
          vy: Math.sin(angleRad) * bulletSpeed,
          radius: 4,
          collisionCount: 0,
          isSniper: false  // ✅ camelCase (for consistency)
        })
        AudioEngine.playEnemyShoot();
      }

      this.lastFired = now;
    }
  }

  moveTowards(targetX, targetY) {
    if (this.type === "shooter") return;
    if (this.type === "sniper") return; // Sniper don't move
    const dx = targetX - this.x;
    const dy = targetY - this.y;
    const distance = Math.sqrt(dx * dx + dy * dy);

    if (distance > 20) { // Keep a tiny distance so they don't jitter
      const speed = 2;
      this.x += (dx / distance) * speed;
      this.y += (dy / distance) * speed;
    }
  }

  update(playerX, playerY) {
    const dist = Math.sqrt((playerX - this.x) ** 2 + (playerY - this.y) ** 2);

    switch (this.state) {
      case "IDLE":
        if (dist < 250) this.state = "ALERT";
        break;
      case "ALERT":
        if (dist < 200) this.state = "CHASE";
        else if (dist > 350) this.state = "IDLE";
        break;
      case "CHASE":
        this.moveTowards(playerX, playerY);
        if ((dist < 150 && this.type === "shooter") || (this.type === "sniper" && dist < 700)) this.state = "ATTACK";
        break;
      case "ATTACK":
        this.performAttack(playerX, playerY);
        if (dist > 200) this.state = "CHASE";
        break;
    }
  }
}

// --- MAP & GRID GENERATION ---
function drawRect(x, y) {
  ctx.beginPath();
  ctx.rect(x, y, 150, 150);
  ctx.lineWidth = 3;
  ctx.strokeStyle = '#2c3e50'; // Sleek slate grey for room wireframes
  ctx.stroke();
}

function createGrid() {
  // Step is 180 to leave a 30px gap between 150px rooms
  for (let i = 50; i < canvas.width - 150; i += 180) {
    for (let j = 50; j < canvas.height - 150; j += 180) {
      let cell = { x: i, y: j };
      const rand = Math.random() * (5 - 1) + 1;

      // Doors are 30px wide, centered on the 150px wall (60 to 90)
      if (rand > 4) { // Top
        cell.startx = i + 60; cell.starty = j; cell.endx = i + 90; cell.endy = j;
      } else if (rand > 3) { // Left
        cell.startx = i; cell.starty = j + 60; cell.endx = i; cell.endy = j + 90;
      } else if (rand > 2) { // Bottom
        cell.startx = i + 60; cell.starty = j + 150; cell.endx = i + 90; cell.endy = j + 150;
      } else if (rand > 1) { // Right
        cell.startx = i + 150; cell.starty = j + 60; cell.endx = i + 150; cell.endy = j + 90;
      }

      cell.color = '#00ffcc'; // High-tech neon cyan for door paths
      grid.push(cell);
    }
  }
}

function initEnemies() {
  grid.forEach(cell => {
    // Spawn safely inside the 150px room (padding of 20px on all sides = 110px playable area)
    const randx = Math.random() * 110 + (cell.x + 20);
    const randy = Math.random() * 110 + (cell.y + 20);
    enemies.push(new Enemy(randx, randy));
  });
}

function drawGrid() {
  grid.forEach(cell => {
    drawRect(cell.x, cell.y);
    ctx.beginPath();
    ctx.moveTo(cell.startx, cell.starty);
    ctx.lineTo(cell.endx, cell.endy);
    ctx.fillStyle = cell.color;
    ctx.strokeStyle = cell.color;
    ctx.lineWidth = 4; // Bold visibility on clear door gates
    ctx.fill();
    ctx.stroke();
  });
}

createGrid();
initEnemies();

// --- COLLISION LOGIC ---
function checkcollision(nextX, nextY) {
  // 1. 🛑 Canvas Boundary Guard
  // Keeps the player strictly inside the game screen boundaries
  const pRadius = 10; // Player radius
  if (nextX < pRadius || nextX > canvas.width - pRadius || nextY < pRadius || nextY > canvas.height - pRadius) {
    return true;
  }

  // 2. 🧱 Room Wall Collision Loop
  for (let i = 0; i < grid.length; i++) {
    const cell = grid[i];
    const roomSize = 150;
    const padding = 5; // Tolerance buffer to prevent micro-clipping

    // AABB (Axis-Aligned Bounding Box) overlap check: Is the player near/inside this room?
    if (nextX >= cell.x - padding && nextX <= cell.x + roomSize + padding &&
      nextY >= cell.y - padding && nextY <= cell.y + roomSize + padding) {

      // --- DOOR GAP EXEMPTIONS ---
      // Check if the cell has a door and if the player is currently passing perfectly through it
      const isTopDoor = (cell.starty === cell.y && nextX > cell.startx && nextX < cell.endx && Math.abs(nextY - cell.y) < 10);
      const isBottomDoor = (cell.starty === cell.y + roomSize && nextX > cell.startx && nextX < cell.endx && Math.abs(nextY - (cell.y + roomSize)) < 10);
      const isLeftDoor = (cell.startx === cell.x && nextY > cell.starty && nextY < cell.endy && Math.abs(nextX - cell.x) < 10);
      const isRightDoor = (cell.startx === cell.x + roomSize && nextY > cell.starty && nextY < cell.endy && Math.abs(nextX - (cell.x + roomSize)) < 10);

      if (isTopDoor || isBottomDoor || isLeftDoor || isRightDoor) {
        continue; // It's a door gap! Ignore wall collision for this room
      }

      // --- SOLID WALL CHECKS ---
      // Top Wall Collision
      if (Math.abs(nextY - cell.y) < padding && nextX >= cell.x && nextX <= cell.x + roomSize) return true;
      // Bottom Wall Collision
      if (Math.abs(nextY - (cell.y + roomSize)) < padding && nextX >= cell.x && nextX <= cell.x + roomSize) return true;
      // Left Wall Collision
      if (Math.abs(nextX - cell.x) < padding && nextY >= cell.y && nextY <= cell.y + roomSize) return true;
      // Right Wall Collision
      if (Math.abs(nextX - (cell.x + roomSize)) < padding && nextY >= cell.y && nextY <= cell.y + roomSize) return true;
    }
  }

  return false; // Path is clear!
}

function checkEnemyCollision() {
  for (let i = projectiles.length - 1; i >= 0; i--) {
    const bullet = projectiles[i];
    for (let j = enemies.length - 1; j >= 0; j--) {
      const enemy = enemies[j];
      const dist = Math.hypot(bullet.x - enemy.x, bullet.y - enemy.y);
      if (dist < bullet.radius + enemy.radius) {
        projectiles.splice(i, 1);
        enemy.health -= bulletdamage; // Reduce enemy health by the current bullet damage
        AudioEngine.playDamage();
        if (enemy.health <= 0) {
          enemies.splice(j, 1);
          AudioEngine.playEnemyDeath();
        }
        break;
      }
    }
  }
}

let playerIsInvincible = false;

function checkPlayerCollision() {
  for (let i = enemyprojectiles.length - 1; i >= 0; i--) {
    const bullet = enemyprojectiles[i];
    const dist = Math.hypot(bullet.x - dx, bullet.y - dy);

    if (dist < bullet.radius + 10) {
      enemyprojectiles.splice(i, 1);
      playerHealth--;
      AudioEngine.playDamage();

      if (playerHealth <= 0) {

        triggerGameOver(); // Set the game over flag to true
        return;
      }
    }

  }

  for (let i = 0; i < enemies.length; i++) {
    const enemy = enemies[i];

    if (enemy.type === "follower") {
      const dist = Math.hypot(enemy.x - dx, enemy.y - dy);

      if (dist < enemy.radius + 5 && !playerIsInvincible) {
        playerHealth -= 2;
        playerIsInvincible = true;
        AudioEngine.playDamage();

        setTimeout(() => {
          playerIsInvincible = false;
        }, 1000);

        if (playerHealth <= 0) {
          triggerGameOver();
          return;
        }
      }
    }
  }

  for (let i = sniperprojectiles.length - 1; i >= 0; i--) {
    const bullet = sniperprojectiles[i];
    const dist = Math.hypot(bullet.x - dx, bullet.y - dy);

    if (dist < bullet.radius + 10) {
      sniperprojectiles.splice(i, 1);
      playerHealth -= 5;
      AudioEngine.playDamage();
      if (playerHealth <= 0) {
        resetGame();
        triggerGameOver();

        return;
      }
    }


  }
}
// --- PLAYER DRAWING ---
function drawPlayer(x, y) {
  ctx.save();
  // Modern aesthetic glowing engine core
  ctx.shadowBlur = playerIsInvincible ? 20 : 12;
  ctx.shadowColor = playerIsInvincible ? '#e74c3c' : '#00ffff';

  ctx.beginPath();
  ctx.arc(x, y, 10, 0, 2 * Math.PI);
  ctx.fillStyle = playerIsInvincible ? 'rgba(231, 76, 60, 0.6)' : '#2c3e50';
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = playerIsInvincible ? '#e74c3c' : '#00ffff';
  ctx.stroke();

  // Futuristic Directional Pointer Core
  const rad = angle * (Math.PI / 180);
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x + Math.cos(rad) * 16, y + Math.sin(rad) * 16);
  ctx.strokeStyle = '#00ffff';
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  ctx.stroke();
  ctx.restore();
}

// --- INPUT HANDLING ---
addEventListener('keydown', (event) => {

  // ℹ️ HELP & INSTRUCTIONS OVERLAY SHORTCUT
  if (event.key.toLowerCase() === 'h') {
    isHelpMenuOpen = !isHelpMenuOpen;
    return; // Stop execution early
  }

  if (isShopMenuOpen) {
    if (event.key === '1') { // Option 1: Buy Health Bomb
      if (money >= 40) {
        money -= 40;
        bombCount++;
        if (typeof AudioEngine !== 'undefined') AudioEngine.playTransition();
      }
    }
    else if (event.key === '2') { // Option 2: Buy Ammo Upgrade
      if (money >= 150 && bulletdamage < 3) { // Limit max damage upgrade to prevent it from becoming too overpowered
        money -= 150;
        hasAmmoUpgrade = true;
        bulletdamage += 1; // Increase the bullet damage
        if (typeof AudioEngine !== 'undefined') AudioEngine.playTransition();
      }
    } else if (event.key === '3') { // Option 3: Buy Health Pack
      if (money >= 50) {
        money -= 50;
        playerHealth = Math.min(playerHealth + 30, 100); // Heal player but cap at max health
        if (typeof AudioEngine !== 'undefined') AudioEngine.playTransition();
      }
    }
    else if (event.key === 'Escape' || event.key.toLowerCase() === 'e') {
      isShopMenuOpen = false; // Close menu window
      shopTimer = Date.now(); // Reset timer briefly so it doesn't instantly re-open
    }
    return; // Block movement keys while inside the store window menu
  }


  if (isGameOver) {
    if (event.key.toLowerCase() === 'r') {
      resetGame();
    }
    return; // Block normal movement inputs while dead
  }

  if (event.key.toLowerCase() === 'p') {
    isPaused = !isPaused; // Toggle the pause state
    return; // Exit early so the player doesn't move on the frame they pause
  }

  // If the game is paused, ignore all other inputs (movement, shooting, etc.)
  if (isPaused) return;

  let nextX = dx;
  let nextY = dy;

  if (event.key === 'ArrowUp') nextY -= 10;
  else if (event.key === 'ArrowDown') nextY += 10;
  else if (event.key === 'ArrowLeft') nextX -= 10;
  else if (event.key === 'ArrowRight') nextX += 10;
  else if (event.key === 'f') angle += 10;
  else if (event.key === 'g') angle -= 10;
  else if (event.key.toLowerCase() === 'b') { // .toLowerCase() catches 'B' or 'b'
    bombExplosion(dx, dy);
  }
  else if (event.key === ' ') {
    const angleRad = angle * (Math.PI / 180);
    projectiles.push({
      x: dx,
      y: dy,
      vx: Math.cos(angleRad) * 8,
      vy: Math.sin(angleRad) * 8,
      radius: 4,
      collisionCount: 0
    });
    AudioEngine.playShoot();
  }

  if (!checkcollision(nextX, nextY)) {
    dx = nextX;
    dy = nextY;
  }
});

function bombExplosion(x, y) {
  if (bombCount <= 0) return;
  bombCount--;

  // --- 1. POPULATE ANIMATION PARTICLES ---
  // Create a massive shockwave ring
  explosionParticles.push({
    type: 'shockwave',
    x: x,
    y: y,
    radius: 10,
    maxRadius: 150, // Matches your explosion damage boundary
    alpha: 1.0,
    speed: 6
  });

  // Create 30 directional flame sparks flying outward
  for (let i = 0; i < 30; i++) {
    const randomAngle = Math.random() * Math.PI * 2;
    const randomSpeed = Math.random() * 5 + 3;

    explosionParticles.push({
      type: 'spark',
      x: x,
      y: y,
      vx: Math.cos(randomAngle) * randomSpeed,
      vy: Math.sin(randomAngle) * randomSpeed,
      radius: Math.random() * 4 + 2,
      alpha: 1.0,
      decay: Math.random() * 0.03 + 0.015, // Speed of fading away
      color: Math.random() > 0.4 ? '#e67e22' : '#f1c40f' // Mix of orange and gold
    });
  }

  // --- 2. EXISTING DAMAGE LOGIC ---
  for (let i = enemies.length - 1; i >= 0; i--) {
    const enemy = enemies[i];
    const dist = Math.hypot(enemy.x - x, enemy.y - y);
    if (dist < 150) {
      enemies.splice(i, 1);
      if (typeof AudioEngine !== 'undefined' && typeof AudioEngine.playEnemyDeath === 'function') {
        AudioEngine.playEnemyDeath();
      }
    }
  }
}
function updateBullets(bulletArray, isPlayerBullet) {
  for (let i = bulletArray.length - 1; i >= 0; i--) {
    const bullet = bulletArray[i];


    let nextX = bullet.x + bullet.vx;
    let nextY = bullet.y + bullet.vy;


    if (!bullet.isSniper) {
      for (let j = 0; j < grid.length; j++) {
        const cell = grid[j];

        // Horizontal walls (top and bottom)
        if (nextX > cell.x - bullet.radius && nextX < cell.x + 150 + bullet.radius) {
          if (Math.abs(nextY - cell.y) < bullet.radius) { // Top
            const isDoor = (cell.starty === cell.y && cell.endy === cell.y);
            const fitsGap = isDoor && (nextX >= cell.startx - 2 && nextX <= cell.endx + 2);
            if (!fitsGap) {
              bullet.vy = -bullet.vy;
              nextY = bullet.vy > 0 ? cell.y + bullet.radius : cell.y - bullet.radius;
              bullet.collisionCount++;
            }
          } else if (Math.abs(nextY - (cell.y + 150)) < bullet.radius) { // Bottom
            const isDoor = (cell.starty === cell.y + 150 && cell.endy === cell.y + 150);
            const fitsGap = isDoor && (nextX >= cell.startx - 2 && nextX <= cell.endx + 2);
            if (!fitsGap) {
              bullet.vy = -bullet.vy;
              nextY = bullet.vy > 0 ? cell.y + 150 + bullet.radius : cell.y + 150 - bullet.radius;
              bullet.collisionCount++;
            }
          }
        }

        // Vertical walls (left and right)
        if (nextY > cell.y - bullet.radius && nextY < cell.y + 150 + bullet.radius) {
          if (Math.abs(nextX - cell.x) < bullet.radius) { // Left
            const isDoor = (cell.startx === cell.x && cell.endx === cell.x);
            const fitsGap = isDoor && (nextY >= cell.starty - 2 && nextY <= cell.endy + 2);
            if (!fitsGap) {
              bullet.vx = -bullet.vx;
              nextX = bullet.vx > 0 ? cell.x + bullet.radius : cell.x - bullet.radius;
              bullet.collisionCount++;
            }
          } else if (Math.abs(nextX - (cell.x + 150)) < bullet.radius) { // Right
            const isDoor = (cell.startx === cell.x + 150 && cell.endx === cell.x + 150);
            const fitsGap = isDoor && (nextY >= cell.starty - 2 && nextY <= cell.endy + 2);
            if (!fitsGap) {
              bullet.vx = -bullet.vx;
              nextX = bullet.vx > 0 ? cell.x + 150 + bullet.radius : cell.x + 150 - bullet.radius;
              bullet.collisionCount++;
            }
          }
        }
      }
    }


    bullet.x = nextX;
    bullet.y = nextY;


    if (bullet.x < 0 || bullet.x > canvas.width || bullet.y < 0 || bullet.y > canvas.height || (!bullet.isSniper && bullet.collisionCount >= 20)) {
      bulletArray.splice(i, 1);
      continue;
    }

    ctx.save();
    ctx.shadowBlur = 8;

    ctx.beginPath();
    ctx.arc(bullet.x, bullet.y, bullet.radius, 0, Math.PI * 2);

    if (bullet.isSniper) {
      ctx.fillStyle = '#00ffff';   // bright cyan
      ctx.strokeStyle = '#ffffff'; // white outline
      ctx.shadowColor = '#00ffff';
    } else {
      ctx.fillStyle = isPlayerBullet ? '#f1c40f' : '#ff4757';
      ctx.strokeStyle = isPlayerBullet ? '#f39c12' : '#ff6b81';
      ctx.shadowColor = isPlayerBullet ? '#f1c40f' : '#ff4757';
    }

    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.restore();
  }
}
for (i = 0; i < grid.length; i++) {
  const rand = Math.random()
  if (rand > 0.8) {
    spawnLootBox();
  }
}
// --- MAIN LOOP ---
function animate() {
  // --- ℹ️ INTERACTIVE HELP & INSTRUCTIONS MENU ("H") ---
  if (isHelpMenuOpen) {
    // 1. Semi-translucent dark slate background mask
    ctx.fillStyle = 'rgba(11, 14, 17, 0.9)';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // 2. Centered Menu Window Pane Setup
    const panelW = Math.min(650, canvas.width - 40);
    const panelH = Math.min(520, canvas.height - 40);
    const panelX = (canvas.width - panelW) / 2;
    const panelY = (canvas.height - panelH) / 2;

    ctx.fillStyle = '#151a1e';
    ctx.strokeStyle = '#3498db'; // Cyber neon blue border
    ctx.lineWidth = 4;
    ctx.fillRect(panelX, panelY, panelW, panelH);
    ctx.strokeRect(panelX, panelY, panelW, panelH);

    // --- HEADER SECTION ---
    ctx.fillStyle = '#3498db';
    ctx.font = 'bold 28px Courier New';
    ctx.textAlign = 'center';
    ctx.fillText("SYSTEM DATABANK: DArk", canvas.width / 2, panelY + 40);

    // --- SECTION A: LORE / STORY (Wrapped) ---
    ctx.fillStyle = '#95a5a6';
    ctx.font = 'italic 13px Courier New';

    const storyLine1 = "Beneath the fractured underground districts of the megacity lies DArk —";
    const storyLine2 = "an abandoned combat simulation facility overrun by rogue defense units,";
    const storyLine3 = "unstable weapon systems, and self-mutating room networks.";

    ctx.fillText(storyLine1, canvas.width / 2, panelY + 80);
    ctx.fillText(storyLine2, canvas.width / 2, panelY + 98);
    ctx.fillText(storyLine3, canvas.width / 2, panelY + 116);

    // Divider Line
    ctx.strokeStyle = 'rgba(52, 152, 219, 0.3)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(panelX + 30, panelY + 140);
    ctx.lineTo(panelX + panelW - 30, panelY + 140);
    ctx.stroke();

    // --- SECTION B: KEYBOARD MATRIX CONTROLS ---
    ctx.textAlign = 'left';
    ctx.fillStyle = '#2ecc71'; // Green for operational parameters
    ctx.font = 'bold 16px Courier New';
    ctx.fillText("TACTICAL CONTROLS", panelX + 40, panelY + 175);

    ctx.fillStyle = 'white';
    ctx.font = '14px Arial';
    ctx.fillText("• Arrow Keys   : Relocate Operator (Movement)", panelX + 50, panelY + 205);
    ctx.fillText("• Spacebar     : Discharge Primary Plasma Fire", panelX + 50, panelY + 230);
    ctx.fillText("• F / G Keys   : Adjust Projectile Aiming Reticle Angle", panelX + 50, panelY + 255);
    ctx.fillText("• P Key        : Halt Execution Core (Pause Game)", panelX + 50, panelY + 280);


    // --- SECTION C: BLACK MARKET BLUEPRINTS (SHOP CATALOG) ---
    ctx.fillStyle = '#e67e22'; // Orange for merchant/supply elements
    ctx.font = 'bold 16px Courier New';
    ctx.fillText("BLACK MARKET EQUIPMENT DOSSIER", panelX + 40, panelY + 355);

    ctx.fillStyle = 'white';
    ctx.font = '14px Arial';
    ctx.fillText("🛒 Stand near Green Counter Stalls for 3 seconds to access:", panelX + 50, panelY + 385);

    ctx.fillStyle = '#bdc3c7';
    ctx.fillText("  - Health Pack ($50) : Restores missing structural vitality (+25 HP)", panelX + 50, panelY + 410);
    ctx.fillText("  - Health Bomb ($40) : Emergency crowd clearance grid deployment", panelX + 50, panelY + 435);
    ctx.fillText("  - Ammo Upgrade ($150): Recalibrates fire velocity & payload sizing", panelX + 50, panelY + 460);

    // --- FOOTER PROMPT ---
    ctx.textAlign = 'center';
    ctx.fillStyle = '#3498db';
    ctx.font = 'bold 14px Courier New';
    ctx.fillText("<< PRESS 'H' TO FLUSH DATA AND INITIALIZE DEPLOYMENT >>", canvas.width / 2, panelY + panelH - 25);
    ctx.textAlign = 'left';

    // Return out early so game updates freeze underneath the screen window loop
    requestAnimationFrame(animate);
    return;
  }

  if (isPaused) {
    // 1. Draw a dark semi-transparent overlay
    ctx.fillStyle = 'rgba(7, 10, 15, 0.85)';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // 2. Render "PAUSED" Text
    ctx.fillStyle = '#f1c40f'; // Shiny yellow
    ctx.font = 'bold 48px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText("GAME PAUSED", canvas.width / 2, canvas.height / 2);

    // 3. Render Subtext
    ctx.fillStyle = '#a4b0be';
    ctx.font = '18px sans-serif';
    ctx.fillText("Press 'P' to Resume Execution", canvas.width / 2, canvas.height / 2 + 45);

    // Reset text alignment for the rest of your UI elements
    ctx.textAlign = 'left';

    // Loop back early so no game logic runs
    requestAnimationFrame(animate);
    return;
  }

  if (isGameOver) {
    // Translucent dark red overlay
    ctx.fillStyle = 'rgba(12, 3, 3, 0.92)';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Main "GAME OVER" Text
    ctx.fillStyle = '#ff4757'; // Vibrant Red
    ctx.font = 'bold 64px sans-serif';
    ctx.textAlign = 'center';
    ctx.shadowColor = '#ff4757';
    ctx.shadowBlur = 20;
    const text = enemies.length === 0 ? "MISSION SUCCESSFUL" : "SYSTEM FAILURE";
    ctx.fillText(text, canvas.width / 2, canvas.height / 2 - 50);

    // Stats Display (e.g., Total Money Collected)
    ctx.fillStyle = '#f1c40f'; // Gold
    ctx.font = 'bold 24px sans-serif';
    ctx.shadowBlur = 0; // Reset shadow
    ctx.fillText("Final Assets Recovered: $" + money, canvas.width / 2, canvas.height / 2 + 15);

    // Flashing Action Call (Uses timestamp to pulse visibility)
    if (Math.floor(Date.now() / 500) % 2 === 0) {
      ctx.fillStyle = '#ffffff';
      ctx.font = '16px sans-serif';
      ctx.fillText("PRESS 'R' TO REBOOT SYSTEM", canvas.width / 2, canvas.height / 2 + 80);
    }

    // Reset layout alignments back to defaults for general gameplay UI
    ctx.textAlign = 'left';

    // Loop recursively back into itself to maintain the animation pulse without updating logic
    requestAnimationFrame(animate);
    return;
  }

  if (enemies.length === 0) {
    isGameOver = true; // Set the game over flag to true
  }

  ctx.clearRect(0, 0, canvas.width, canvas.height);

  // 1. Background & Flashlight System
  ctx.save();
  ctx.globalAlpha = 0.25;
  drawGrid();
  ctx.restore();

  ctx.fillStyle = '#0a0f1d'; // Sleek dark midnight structural grid space background
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.save();
  const faceAngleRad = angle * (Math.PI / 180);
  const coneWidthRad = 60 * (Math.PI / 180);
  const startAngle = faceAngleRad - (coneWidthRad / 2);
  const endAngle = faceAngleRad + (coneWidthRad / 2);

  ctx.beginPath();
  ctx.moveTo(dx, dy);
  ctx.arc(dx, dy, 220, startAngle, endAngle);
  ctx.closePath();
  ctx.clip(); // Uncomment this line to turn on the dark room flashlight effect!

  ctx.fillStyle = '#111827';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  drawGrid();

  // 2. Enemy Updates
  enemies.forEach((enemy) => {
    enemy.update(dx, dy);
    ctx.save();

    // Smooth sci-fi neon shadow casting per enemy status
    ctx.shadowBlur = 10;
    const enemyColor = enemy.state === "ATTACK" ? '#ff9f43' : (enemy.type === "follower" ? '#9b59b6' : (enemy.type === "sniper" ? '#2980b9' : '#e74c3c'));
    ctx.shadowColor = enemyColor;

    ctx.beginPath();
    ctx.arc(enemy.x, enemy.y, enemy.radius, 0, Math.PI * 2);
    ctx.fillStyle = enemyColor;
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#ffffff';
    ctx.stroke();
    ctx.restore();

    const maxHealth = 3;

    // This will now render continuously as long as the enemy is alive
    if (enemy.health > 0) {
      const barWidth = 32;  // Total pixel width of the health bar container
      const barHeight = 4;  // Thickness of the bar
      const barX = enemy.x - (barWidth / 2); // Center horizontally over enemy
      const barY = enemy.y - enemy.radius - 12; // Position 12px above head

      // 1. Draw Background Track (Red/Dark Empty Bar)
      ctx.fillStyle = 'rgba(231, 76, 60, 0.3)';
      ctx.fillRect(barX, barY, barWidth, barHeight);

      // 2. Calculate Remaining Health Ratio
      const healthRatio = Math.max(0, enemy.health / maxHealth);
      const currentBarWidth = barWidth * healthRatio;

      // 3. Draw Foreground Track (Neon Emerald Active Bar)
      ctx.fillStyle = '#2ecc71';
      ctx.fillRect(barX, barY, currentBarWidth, barHeight);

      // 4. Draw Micro-Border Frame around the bar
      ctx.strokeStyle = 'rgba(0, 0, 0, 0.8)';
      ctx.lineWidth = 1;
      ctx.strokeRect(barX, barY, barWidth, barHeight);
    }
  });

  // 3. Bullets
  updateBullets(projectiles, true);
  updateBullets(enemyprojectiles, false);
  updateBullets(sniperprojectiles, false);

  ctx.restore(); // Restore from clipping mask

  // --- LOOT BOX LOGIC ---
  // --- LOOT BOXES DRAWING & DETECTION LOOP ---
  for (let i = lootBox.length - 1; i >= 0; i--) {
    const box = lootBox[i];

    if (box && box.active) {
      ctx.save();
      // 1. Draw the Loot Box (Shiny neon matrix gold square)
      ctx.shadowBlur = 12;
      ctx.shadowColor = '#f39c12';
      ctx.fillStyle = '#f39c12';   // Gold / Orange
      ctx.strokeStyle = '#ffffff';  // White border
      ctx.lineWidth = 2;
      ctx.fillRect(box.x - 10, box.y - 10, 20, 20);
      ctx.strokeRect(box.x - 10, box.y - 10, 20, 20);
      ctx.restore();

      // 2. Check Collision with Player (Distance calculation)
      const distToBox = Math.hypot(dx - box.x, dy - box.y);

      if (distToBox < box.radius + 10) { // 10 is player radius
        money += box.value;
        box.active = false; // Mark as inactive

        // Remove it from the array entirely
        lootBox.splice(i, 1);

        // Play sound
        if (typeof AudioEngine !== 'undefined') {
          if (typeof AudioEngine.playCoin === 'function') {
            AudioEngine.playCoin();
          } else {
            AudioEngine.playTransition();
          }
        }
      }
    }
  }

  // --- SHOP LOGIC ---
  if (shop && shop.active) {
    ctx.save();
    // 1. Draw the Shop Counter Circle
    ctx.shadowBlur = 15;
    ctx.shadowColor = '#2ecc71';
    ctx.beginPath();
    ctx.arc(shop.x, shop.y, shop.radius, 0, Math.PI * 2);
    ctx.fillStyle = '#1e272c';
    ctx.strokeStyle = '#2ecc71';
    ctx.lineWidth = 3;
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#2ecc71';
    ctx.font = 'bold 16px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText("$", shop.x, shop.y + 5);
    ctx.restore();

    // 2. Proximity Detection
    const distToShop = Math.hypot(dx - shop.x, dy - shop.y);

    if (distToShop < shop.radius + 15) {
      if (!isShopMenuOpen) {
        if (shopTimer === 0) {
          shopTimer = Date.now(); // Start the stopwatch
        }

        const elapsedSeconds = ((Date.now() - shopTimer) / 1000).toFixed(1);
        const remainingTime = Math.max(0, (3.0 - elapsedSeconds).toFixed(1));

        // Draw modern digital countdown bubble above the player/stall
        ctx.fillStyle = '#ffffff';
        ctx.font = 'bold 13px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(`Accessing Database: ${remainingTime}s`, shop.x, shop.y - 25);

        // ⏱️ TRIGGER SEPARATE MENU WINDOW (After 3 seconds)
        if (Date.now() - shopTimer >= 3000) {
          isShopMenuOpen = true;
        }
      }
    } else {
      shopTimer = 0; // Reset timer instantly if player walks away
    }
    ctx.textAlign = 'left';
  }

  // --- 🪟 SEPARATE SHOP WINDOW MENU OVERLAY ---
  if (isShopMenuOpen) {
    // Dark tint over the background action board
    ctx.fillStyle = 'rgba(10, 15, 20, 0.9)';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Centered Modale Box Window
    const winW = 420;
    const winH = 480;
    const winX = (canvas.width - winW) / 2;
    const winY = (canvas.height - winH) / 2;

    // Glassmorphic shop menu display container
    ctx.fillStyle = '#111827';
    ctx.strokeStyle = '#2ecc71';
    ctx.lineWidth = 3;
    ctx.fillRect(winX, winY, winW, winH);
    ctx.strokeRect(winX, winY, winW, winH);

    // Header Title Text
    ctx.fillStyle = '#2ecc71';
    ctx.font = 'bold 24px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText("BLACK MARKET EMPOSTUM", canvas.width / 2, winY + 45);

    ctx.fillStyle = '#f1c40f';
    ctx.font = 'bold 15px sans-serif';
    ctx.fillText(`CREDITS AVAILABLE: $${money}`, canvas.width / 2, winY + 75);

    // Menu Options Line Entries
    ctx.textAlign = 'left';
    ctx.font = 'bold 15px sans-serif';

    // Option 1: Health Bomb
    ctx.fillStyle = money >= 40 ? '#ffffff' : '#4b5563';
    ctx.fillText("[1] Purchase Disruption Core ($40)", winX + 40, winY + 140);
    ctx.fillStyle = '#9ca3af';
    ctx.font = '13px sans-serif';
    ctx.fillText(`Clears local cells. Inventory: ${bombCount}`, winX + 60, winY + 162);

    // Option 2: Ammo Upgrade
    ctx.font = 'bold 15px sans-serif';
    if (bulletdamage === 3) {
      ctx.fillStyle = '#27ae60';
      ctx.fillText("[2] Kinetic Upgrade (MAX LEVEL)", winX + 40, winY + 210);
    } else {
      ctx.fillStyle = money >= 150 ? '#ffffff' : '#4b5563';
      ctx.fillText("[2] Purchase Kinetic Upgrade ($150)", winX + 40, winY + 210);
    }
    ctx.fillStyle = '#9ca3af';
    ctx.font = '13px sans-serif';
    ctx.fillText("Amplifies projectile raw structural yield output", winX + 60, winY + 232);

    // Option 3: Health
    ctx.font = 'bold 15px sans-serif';
    ctx.fillStyle = money >= 50 ? '#ffffff' : '#4b5563';
    ctx.fillText("[3] Purchase Nanite Restoration Kit ($50)", winX + 40, winY + 280);
    ctx.fillStyle = '#9ca3af';
    ctx.font = '13px sans-serif';
    ctx.fillText(`Recharges player vitals track status matrix`, winX + 60, winY + 302);

    // Exit Prompt Footer
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ff4757';
    ctx.font = 'bold 13px sans-serif';
    ctx.fillText("PRESS 'ESC' OR 'E' TO DISCONNECT", canvas.width / 2, winY + winH - 30);
    ctx.textAlign = 'left';
  }
  // --- 💥 EXPLOSION PARTICLES ANIMATION CORE ---
  for (let i = explosionParticles.length - 1; i >= 0; i--) {
    const p = explosionParticles[i];

    ctx.save();
    if (p.type === 'shockwave') {
      // Expand the shockwave circle line
      p.radius += p.speed;
      p.alpha -= 0.04; // Fade out linearly

      ctx.beginPath();
      ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(231, 76, 60, ${p.alpha})`; // Translucent Red
      ctx.lineWidth = 6;
      ctx.stroke();

      // Remove shockwave once expanded and invisible
      if (p.alpha <= 0 || p.radius >= p.maxRadius) {
        explosionParticles.splice(i, 1);
      }
    }
    else if (p.type === 'spark') {
      // Move shrapnel particles outwards
      p.x += p.vx;
      p.y += p.vy;
      p.alpha -= p.decay;

      ctx.beginPath();
      ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
      ctx.fillStyle = p.color;
      ctx.globalAlpha = Math.max(0, p.alpha);
      ctx.fill();

      // Remove individual spark when it fully fades out
      if (p.alpha <= 0) {
        explosionParticles.splice(i, 1);
      }
    }
    ctx.restore();
  }
  // 4. Final Logic
  drawPlayer(dx, dy);
  checkEnemyCollision();
  checkPlayerCollision();

  // Draw Health & Money HUD System Top Bar
  ctx.fillStyle = 'rgba(17, 24, 39, 0.8)';
  ctx.fillRect(10, 15, 200, 75);
  ctx.strokeStyle = '#00ffff';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(10, 15, 200, 75);

  ctx.fillStyle = '#ff4757';
  ctx.font = 'bold 16px sans-serif';
  ctx.fillText("VITALS: " + playerHealth + "%", 25, 42);

  ctx.fillStyle = '#f1c40f';
  ctx.font = 'bold 16px sans-serif';
  ctx.fillText("CREDITS: $" + money, 25, 68); // 👈 ADD THIS LINE
  ; // Ensure a loot box is always present in the game world
  requestAnimationFrame(animate);
}
spawnShop(); // Spawn the shop at the start of the game
// Start Game
animate();

function triggerGameOver() {
  isGameOver = true;
  if (typeof AudioEngine !== 'undefined') {
    AudioEngine.playPlayerDeath(); // 🔊 Play death theme
  }
}

// Rename or modify your existing reset logic to handle the actual rebuild
function resetGame() {
  enemies = [];
  projectiles = [];
  enemyprojectiles = [];
  sniperprojectiles = [];
  grid.length = 0;

  playerHealth = 100;
  money = 0; // If using the loot box mechanic
  dx = 100;
  dy = 100;
  angle = 0;
  playerIsInvincible = false;
  isPaused = false;
  isGameOver = false; // 👈 Lower the flag
  lootBox = []; // Reset loot box state
  explosionParticles = [];
  spawnLootBox(); // Spawn a new loot box for the new game
  createGrid();
  initEnemies();

}

function spawnLootBox() {
  if (grid.length === 0) return;

  // Pick a random room cell from the grid
  const randomCell = grid[Math.floor(Math.random() * grid.length)];

  // Center it in the 150x150 room (cell.x + 75, cell.y + 75)
  console.log('s')
  lootBox.push({
    x: randomCell.x + 75,
    y: randomCell.y + 75,
    radius: 12,
    value: Math.floor(Math.random() * 50) + 50, // Rewards between 50 and 100 money
    active: true
  });
}

function spawnShop() {
  if (grid.length === 0) return;

  // Pick a random room cell from the grid
  const randomCell = grid[Math.floor(Math.random() * grid.length)];

  shop = {
    x: randomCell.x + 75, // Centered in the 150x150 room
    y: randomCell.y + 75,
    radius: 20,           // Slightly larger than enemies/loot boxes
    active: true,
    itemCost: 50,         // Cost to buy a health pack
    healAmount: 25        // Health restored per purchase
  };
}