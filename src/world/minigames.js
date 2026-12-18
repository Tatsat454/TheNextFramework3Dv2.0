// Playable arcade-cabinet mini-games shown when zooming into a machine.
// 4 classic, pure retro arcade games (uncorrelated to resume projects):
//   astro  -> ASTRO BLASTER (Classic space retro arcade shooter)
//   brick  -> BRICK SMASH   (Classic paddle & bouncing ball breakout)
//   racer  -> TURBO DRIFT   (Classic 80s top-down highway speed racer)
//   hopper -> PIXEL HOPPER  (Classic side-scrolling endless jumper)

const W = 640;
const H = 480;
const HUD_H = 44;

const rand = (n) => Math.floor(Math.random() * n);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function gridBackground(ctx, color, t = 0) {
  ctx.fillStyle = "#121026";
  ctx.fillRect(0, 0, W, H);
  ctx.strokeStyle = color;
  ctx.globalAlpha = 0.08;
  ctx.lineWidth = 1;
  for (let x = 0; x <= W; x += 32) {
    ctx.beginPath();
    ctx.moveTo(x, HUD_H);
    ctx.lineTo(x, H);
    ctx.stroke();
  }
  const off = (t * 40) % 32;
  for (let y = HUD_H + off; y <= H; y += 32) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(W, y);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
}

// ---------------------------------------------------------------------------
// 1. ASTRO BLASTER — Classic Retro Space Invaders Shooter
// ---------------------------------------------------------------------------
function astroBlaster() {
  let player, bullets, aliens, bombs, particles, ufo, wave, score, dead, t, alienDir, alienStepTimer, shootTimer;

  const spawnFleet = () => {
    aliens = [];
    const rows = 4;
    const cols = 8;
    const startX = 60;
    const startY = HUD_H + 40;
    const colors = ["#ff5b4a", "#ff7a32", "#ffd23f", "#4fc3f7"];
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        aliens.push({
          x: startX + c * 58,
          y: startY + r * 38,
          w: 32,
          h: 22,
          color: colors[r],
          pts: (rows - r) * 10,
          alive: true,
          frame: 0,
        });
      }
    }
    alienDir = 1;
    alienStepTimer = 0;
  };

  return {
    title: "ASTRO BLASTER",
    help: "Left / Right (A / D) steer · Space fire lasers · Clear the alien invasion",
    reset() {
      player = { x: W / 2 - 18, y: H - 42, w: 36, h: 22, speed: 280, lives: 3 };
      bullets = [];
      bombs = [];
      particles = [];
      ufo = null;
      wave = 1;
      score = 0;
      dead = false;
      t = 0;
      shootTimer = 0;
      spawnFleet();
    },
    update(dt, input) {
      if (dead) return;
      t += dt;
      shootTimer -= dt;

      // Player move
      if (input.left) player.x -= player.speed * dt;
      if (input.right) player.x += player.speed * dt;
      player.x = clamp(player.x, 16, W - player.w - 16);

      // Player shoot
      if ((input.action || input.tap?.action) && shootTimer <= 0) {
        bullets.push({ x: player.x + player.w / 2 - 2, y: player.y - 8, w: 4, h: 14, speed: 460 });
        shootTimer = 0.22;
      }

      // Update bullets
      for (let i = bullets.length - 1; i >= 0; i--) {
        const b = bullets[i];
        b.y -= b.speed * dt;
        if (b.y < HUD_H) {
          bullets.splice(i, 1);
          continue;
        }
        // Hit UFO
        if (ufo && b.x > ufo.x && b.x < ufo.x + ufo.w && b.y > ufo.y && b.y < ufo.y + ufo.h) {
          score += 150;
          for (let k = 0; k < 16; k++) {
            particles.push({ x: ufo.x + 20, y: ufo.y + 10, vx: (Math.random() - 0.5) * 180, vy: (Math.random() - 0.5) * 180, c: "#ffd23f", life: 0.5 });
          }
          ufo = null;
          bullets.splice(i, 1);
          continue;
        }
        // Hit alien
        let hit = false;
        for (const a of aliens) {
          if (!a.alive) continue;
          if (b.x > a.x && b.x < a.x + a.w && b.y > a.y && b.y < a.y + a.h) {
            a.alive = false;
            hit = true;
            score += a.pts;
            for (let k = 0; k < 12; k++) {
              particles.push({ x: a.x + a.w / 2, y: a.y + a.h / 2, vx: (Math.random() - 0.5) * 160, vy: (Math.random() - 0.5) * 160, c: a.color, life: 0.45 });
            }
            break;
          }
        }
        if (hit) bullets.splice(i, 1);
      }

      // Update Aliens
      const aliveAliens = aliens.filter((a) => a.alive);
      if (aliveAliens.length === 0) {
        wave++;
        score += 200;
        spawnFleet();
        return;
      }

      const fleetSpeed = Math.max(0.12, 0.65 - (1 - aliveAliens.length / aliens.length) * 0.5 - wave * 0.05);
      alienStepTimer += dt;
      if (alienStepTimer >= fleetSpeed) {
        alienStepTimer = 0;
        let edgeHit = false;
        for (const a of aliveAliens) {
          if ((alienDir > 0 && a.x + a.w >= W - 24) || (alienDir < 0 && a.x <= 24)) {
            edgeHit = true;
            break;
          }
        }
        if (edgeHit) {
          alienDir = -alienDir;
          for (const a of aliveAliens) {
            a.y += 18;
            if (a.y + a.h >= player.y) dead = true;
          }
        } else {
          for (const a of aliveAliens) {
            a.x += alienDir * 14;
            a.frame = 1 - a.frame;
          }
        }

        // Alien bombs
        if (Math.random() < 0.45 && bombs.length < 4) {
          const shooter = aliveAliens[rand(aliveAliens.length)];
          bombs.push({ x: shooter.x + shooter.w / 2 - 2, y: shooter.y + shooter.h, w: 4, h: 10, speed: 200 + wave * 20 });
        }
      }

      // Update Bombs
      for (let i = bombs.length - 1; i >= 0; i--) {
        const bm = bombs[i];
        bm.y += bm.speed * dt;
        if (bm.y > H) {
          bombs.splice(i, 1);
          continue;
        }
        if (bm.x > player.x && bm.x < player.x + player.w && bm.y > player.y && bm.y < player.y + player.h) {
          bombs.splice(i, 1);
          player.lives--;
          for (let k = 0; k < 20; k++) {
            particles.push({ x: player.x + player.w / 2, y: player.y + 10, vx: (Math.random() - 0.5) * 220, vy: (Math.random() - 0.5) * 220, c: "#ff5b4a", life: 0.6 });
          }
          if (player.lives <= 0) dead = true;
        }
      }

      // Mystery UFO
      if (!ufo && Math.random() < 0.003) {
        ufo = { x: -48, y: HUD_H + 12, w: 44, h: 18, speed: 120 };
      }
      if (ufo) {
        ufo.x += ufo.speed * dt;
        if (ufo.x > W + 20) ufo = null;
      }

      // Particles
      for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.life -= dt;
        if (p.life <= 0) particles.splice(i, 1);
      }
    },
    draw(ctx, color) {
      gridBackground(ctx, color, t);

      // Mystery UFO
      if (ufo) {
        ctx.fillStyle = "#ffd23f";
        rr(ctx, ufo.x, ufo.y + 4, ufo.w, ufo.h - 4, 6);
        ctx.fill();
        ctx.fillStyle = "#ff5b4a";
        rr(ctx, ufo.x + 10, ufo.y, ufo.w - 20, 8, 4);
        ctx.fill();
      }

      // Aliens
      for (const a of aliens) {
        if (!a.alive) continue;
        ctx.fillStyle = a.color;
        const ax = a.x;
        const ay = a.y;
        // Pixel-like arcade invader shape
        ctx.fillRect(ax + 6, ay, 20, 6);
        ctx.fillRect(ax + 2, ay + 6, 28, 8);
        ctx.fillRect(ax, ay + 14, 32, 6);
        if (a.frame === 0) {
          ctx.fillRect(ax + 2, ay + 20, 6, 4);
          ctx.fillRect(ax + 24, ay + 20, 6, 4);
        } else {
          ctx.fillRect(ax + 8, ay + 20, 6, 4);
          ctx.fillRect(ax + 18, ay + 20, 6, 4);
        }
        // Eyes
        ctx.fillStyle = "#121026";
        ctx.fillRect(ax + 8, ay + 8, 4, 4);
        ctx.fillRect(ax + 20, ay + 8, 4, 4);
      }

      // Bullets
      ctx.fillStyle = "#4fc3f7";
      for (const b of bullets) {
        ctx.fillRect(b.x, b.y, b.w, b.h);
      }

      // Bombs
      ctx.fillStyle = "#ff5b4a";
      for (const bm of bombs) {
        ctx.fillRect(bm.x, bm.y, bm.w, bm.h);
      }

      // Player Ship
      ctx.fillStyle = "#fff1dc";
      ctx.fillRect(player.x + player.w / 2 - 3, player.y - 4, 6, 6); // cannon tip
      ctx.fillStyle = "#4fc3f7";
      rr(ctx, player.x + 6, player.y, player.w - 12, player.h, 4);
      ctx.fill();
      ctx.fillStyle = "#ff5b4a";
      ctx.fillRect(player.x, player.y + 10, 8, 12);
      ctx.fillRect(player.x + player.w - 8, player.y + 10, 8, 12);

      // Lives indicator
      for (let l = 0; l < player.lives; l++) {
        ctx.fillStyle = "#4fc3f7";
        ctx.fillRect(W - 32 - l * 20, H - 18, 14, 10);
      }

      // Particles
      for (const p of particles) {
        ctx.fillStyle = p.c;
        ctx.fillRect(p.x, p.y, 3, 3);
      }
    },
    get score() {
      return score;
    },
    get dead() {
      return dead;
    },
  };
}

// ---------------------------------------------------------------------------
// 2. BRICK SMASH — Classic Retro Breakout
// ---------------------------------------------------------------------------
function brickSmash() {
  let paddle, ball, bricks, particles, score, dead, started, t;

  const initBricks = () => {
    bricks = [];
    const rows = 5;
    const cols = 9;
    const bw = 58;
    const bh = 18;
    const pad = 8;
    const startX = (W - (cols * (bw + pad) - pad)) / 2;
    const startY = HUD_H + 40;
    const colors = ["#ff5b4a", "#ff7a32", "#ffd23f", "#a9d66b", "#4fc3f7"];
    const pts = [50, 40, 30, 20, 10];
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        bricks.push({
          x: startX + c * (bw + pad),
          y: startY + r * (bh + pad),
          w: bw,
          h: bh,
          color: colors[r],
          pts: pts[r],
          alive: true,
        });
      }
    }
  };

  return {
    title: "BRICK SMASH",
    help: "Left / Right (A / D) move paddle · Space launch ball · Smash all bricks!",
    reset() {
      paddle = { x: W / 2 - 50, y: H - 36, w: 100, h: 14, speed: 440 };
      ball = { x: W / 2, y: H - 52, r: 7, vx: 220, vy: -260 };
      particles = [];
      score = 0;
      dead = false;
      started = false;
      t = 0;
      initBricks();
    },
    update(dt, input) {
      if (dead) return;
      t += dt;

      // Paddle move
      if (input.left) paddle.x -= paddle.speed * dt;
      if (input.right) paddle.x += paddle.speed * dt;
      paddle.x = clamp(paddle.x, 16, W - paddle.w - 16);

      if (!started) {
        ball.x = paddle.x + paddle.w / 2;
        ball.y = paddle.y - ball.r - 2;
        if (input.action || input.tap?.action || input.up) started = true;
        return;
      }

      // Ball move
      ball.x += ball.vx * dt;
      ball.y += ball.vy * dt;

      // Wall bounce
      if (ball.x - ball.r < 12) {
        ball.x = 12 + ball.r;
        ball.vx = Math.abs(ball.vx);
      } else if (ball.x + ball.r > W - 12) {
        ball.x = W - 12 - ball.r;
        ball.vx = -Math.abs(ball.vx);
      }
      if (ball.y - ball.r < HUD_H + 4) {
        ball.y = HUD_H + 4 + ball.r;
        ball.vy = Math.abs(ball.vy);
      } else if (ball.y > H + 20) {
        dead = true;
      }

      // Paddle hit
      if (
        ball.vy > 0 &&
        ball.x >= paddle.x - 4 &&
        ball.x <= paddle.x + paddle.w + 4 &&
        ball.y + ball.r >= paddle.y &&
        ball.y - ball.r <= paddle.y + paddle.h
      ) {
        ball.y = paddle.y - ball.r;
        const hitNorm = (ball.x - (paddle.x + paddle.w / 2)) / (paddle.w / 2);
        const speed = Math.hypot(ball.vx, ball.vy) * 1.02;
        const maxAngle = Math.PI * 0.42;
        const angle = hitNorm * maxAngle;
        ball.vx = Math.sin(angle) * speed;
        ball.vy = -Math.cos(angle) * speed;
      }

      // Brick hit
      for (const b of bricks) {
        if (!b.alive) continue;
        if (
          ball.x + ball.r > b.x &&
          ball.x - ball.r < b.x + b.w &&
          ball.y + ball.r > b.y &&
          ball.y - ball.r < b.y + b.h
        ) {
          b.alive = false;
          score += b.pts;
          ball.vy = -ball.vy;
          for (let k = 0; k < 12; k++) {
            particles.push({
              x: b.x + b.w / 2,
              y: b.y + b.h / 2,
              vx: (Math.random() - 0.5) * 180,
              vy: (Math.random() - 0.5) * 180,
              c: b.color,
              life: 0.4,
            });
          }
          break;
        }
      }

      // Reset bricks if all cleared
      if (bricks.every((b) => !b.alive)) {
        score += 500;
        initBricks();
        started = false;
      }

      // Particles
      for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.life -= dt;
        if (p.life <= 0) particles.splice(i, 1);
      }
    },
    draw(ctx, color) {
      gridBackground(ctx, color, t);

      // Bricks
      for (const b of bricks) {
        if (!b.alive) continue;
        ctx.fillStyle = b.color;
        rr(ctx, b.x, b.y, b.w, b.h, 4);
        ctx.fill();
        ctx.fillStyle = "rgba(255,255,255,0.3)";
        ctx.fillRect(b.x + 3, b.y + 2, b.w - 6, 3);
      }

      // Paddle
      ctx.fillStyle = "#ffd23f";
      rr(ctx, paddle.x, paddle.y, paddle.w, paddle.h, 6);
      ctx.fill();
      ctx.fillStyle = "#ff5b4a";
      ctx.fillRect(paddle.x + paddle.w / 2 - 8, paddle.y + 2, 16, paddle.h - 4);

      // Ball
      ctx.fillStyle = "#ffffff";
      ctx.beginPath();
      ctx.arc(ball.x, ball.y, ball.r, 0, Math.PI * 2);
      ctx.fill();

      // Particles
      for (const p of particles) {
        ctx.fillStyle = p.c;
        ctx.fillRect(p.x, p.y, 3, 3);
      }


    },
    get score() {
      return score;
    },
    get dead() {
      return dead;
    },
  };
}

// ---------------------------------------------------------------------------
// 3. TURBO DRIFT — Classic 80s Highway Racer
// ---------------------------------------------------------------------------
function turboDrift() {
  let player, traffic, coins, particles, score, speed, dead, t;
  const LANES = [160, 260, 360, 460];

  const spawnCar = () => {
    const lane = rand(LANES.length);
    const colors = ["#4fc3f7", "#ffd23f", "#fff1dc", "#7c6cf0"];
    traffic.push({
      x: LANES[lane] - 18,
      y: -60,
      w: 36,
      h: 58,
      speed: 120 + rand(80),
      color: colors[rand(colors.length)],
    });
  };

  const spawnCoin = () => {
    const lane = rand(LANES.length);
    coins.push({
      x: LANES[lane],
      y: -40,
      r: 10,
    });
  };

  return {
    title: "TURBO DRIFT",
    help: "Left / Right (A / D) steer · Space / Up for Turbo Nitro · Dodge traffic!",
    reset() {
      player = { laneX: LANES[1] - 18, x: LANES[1] - 18, y: H - 90, w: 36, h: 60 };
      traffic = [];
      coins = [];
      particles = [];
      score = 0;
      speed = 280;
      dead = false;
      t = 0;
    },
    update(dt, input) {
      if (dead) return;
      t += dt;

      // Turbo boost
      const boosting = input.action || input.up;
      const targetSpeed = boosting ? 460 : 280;
      speed += (targetSpeed - speed) * 4 * dt;
      score += speed * dt * 0.2;

      // Steer
      if (input.left) player.x -= 340 * dt;
      if (input.right) player.x += 340 * dt;
      player.x = clamp(player.x, LANES[0] - 32, LANES[LANES.length - 1] + 12);

      // Spawn traffic & coins
      if (Math.random() < 0.035 && traffic.length < 5) spawnCar();
      if (Math.random() < 0.02 && coins.length < 3) spawnCoin();

      // Update traffic
      for (let i = traffic.length - 1; i >= 0; i--) {
        const c = traffic[i];
        c.y += (speed - c.speed) * dt;
        if (c.y > H + 80) {
          traffic.splice(i, 1);
          continue;
        }
        // Collision
        if (
          player.x < c.x + c.w - 4 &&
          player.x + player.w > c.x + 4 &&
          player.y < c.y + c.h - 6 &&
          player.y + player.h > c.y + 6
        ) {
          dead = true;
          for (let k = 0; k < 25; k++) {
            particles.push({
              x: player.x + player.w / 2,
              y: player.y + player.h / 2,
              vx: (Math.random() - 0.5) * 260,
              vy: (Math.random() - 0.5) * 260,
              c: "#ff5b4a",
              life: 0.6,
            });
          }
        }
      }

      // Update coins
      for (let i = coins.length - 1; i >= 0; i--) {
        const cn = coins[i];
        cn.y += speed * dt;
        if (cn.y > H + 40) {
          coins.splice(i, 1);
          continue;
        }
        if (Math.hypot(player.x + player.w / 2 - cn.x, player.y + player.h / 2 - cn.y) < 28) {
          score += 50;
          coins.splice(i, 1);
          for (let k = 0; k < 10; k++) {
            particles.push({
              x: cn.x,
              y: cn.y,
              vx: (Math.random() - 0.5) * 140,
              vy: (Math.random() - 0.5) * 140,
              c: "#ffd23f",
              life: 0.4,
            });
          }
        }
      }

      // Exhaust particles
      if (Math.random() < 0.6) {
        particles.push({
          x: player.x + (Math.random() > 0.5 ? 8 : 28),
          y: player.y + player.h,
          vx: (Math.random() - 0.5) * 20,
          vy: 80,
          c: boosting ? "#4fc3f7" : "#ff5b4a",
          life: 0.3,
        });
      }

      for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.life -= dt;
        if (p.life <= 0) particles.splice(i, 1);
      }
    },
    draw(ctx, color) {
      // Road background
      ctx.fillStyle = "#151228";
      ctx.fillRect(0, 0, W, H);

      // Road shoulder & asphalt
      const roadLeft = LANES[0] - 50;
      const roadWidth = LANES[LANES.length - 1] - LANES[0] + 100;
      ctx.fillStyle = "#201c38";
      ctx.fillRect(roadLeft, HUD_H, roadWidth, H - HUD_H);

      // Reflective barriers and bay lights slide past at the current road speed.
      for (const x of [roadLeft-36, roadLeft+roadWidth+18]) {
        for (let j=-1; j<10; j++) {
          const y=HUD_H + j*54 + (t*240)%54;
          ctx.fillStyle = "#5c3166";
          ctx.fillRect(x,y,18,41);
          ctx.fillStyle = "#ffae62";
          ctx.fillRect(x+3,y+5,12,6);
        }
      }
      // Road curbs
      ctx.fillStyle = "#ff5b4a";
      ctx.fillRect(roadLeft - 8, HUD_H, 8, H - HUD_H);
      ctx.fillRect(roadLeft + roadWidth, HUD_H, 8, H - HUD_H);

      // Moving lane markers
      ctx.strokeStyle = "rgba(255,255,255,0.4)";
      ctx.lineWidth = 4;
      ctx.setLineDash([24, 20]);
      ctx.lineDashOffset = -(t * speed) % 44;
      for (let i = 0; i < LANES.length - 1; i++) {
        const lx = (LANES[i] + LANES[i + 1]) / 2;
        ctx.beginPath();
        ctx.moveTo(lx, HUD_H);
        ctx.lineTo(lx, H);
        ctx.stroke();
      }
      ctx.setLineDash([]);

      // Coins
      for (const cn of coins) {
        ctx.fillStyle = "#ffd23f";
        ctx.beginPath();
        ctx.arc(cn.x, cn.y, cn.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#ffffff";
        ctx.beginPath();
        ctx.arc(cn.x, cn.y, cn.r * 0.45, 0, Math.PI * 2);
        ctx.fill();
      }

      // Traffic cars
      for (const c of traffic) {
        ctx.fillStyle = c.color;
        rr(ctx, c.x, c.y, c.w, c.h, 6);
        ctx.fill();
        ctx.fillStyle = "#121026";
        ctx.fillRect(c.x + 4, c.y + 12, c.w - 8, 14); // windshield
        ctx.fillStyle = "#ff5b4a";
        ctx.fillRect(c.x + 4, c.y + c.h - 4, 6, 4); // taillights
        ctx.fillRect(c.x + c.w - 10, c.y + c.h - 4, 6, 4);
      }

      // Player car
      ctx.fillStyle = "#ff5b4a";
      rr(ctx, player.x, player.y, player.w, player.h, 7);
      ctx.fill();
      // Racing stripes
      ctx.fillStyle = "#fff1dc";
      ctx.fillRect(player.x + player.w / 2 - 3, player.y, 6, player.h);
      // Windshield
      ctx.fillStyle = "#121026";
      ctx.fillRect(player.x + 5, player.y + 16, player.w - 10, 16);
      // Headlights
      ctx.fillStyle = "#ffd23f";
      ctx.fillRect(player.x + 4, player.y, 6, 4);
      ctx.fillRect(player.x + player.w - 10, player.y, 6, 4);

      // Particles
      for (const p of particles) {
        ctx.fillStyle = p.c;
        ctx.fillRect(p.x, p.y, 3, 3);
      }
    },
    get score() {
      return Math.floor(score + 1e-7);
    },
    get dead() {
      return dead;
    },
  };
}

// ---------------------------------------------------------------------------
// 4. PIXEL HOPPER — Classic Infinite Jumper Runner
// ---------------------------------------------------------------------------
function pixelHopper() {
  let player, obstacles, gems, particles, score, dead, t, scrollX, spawnTimer;

  const spawnObstacle = () => {
    const isFlying = Math.random() < 0.35;
    obstacles.push({
      x: W + 20,
      y: isFlying ? H - 95 : H - 56,
      w: isFlying ? 28 : 24,
      h: isFlying ? 20 : 28,
      flying: isFlying,
      color: isFlying ? "#ff5b4a" : "#7c6cf0",
    });
  };

  const spawnGem = () => {
    gems.push({
      x: W + 20,
      y: H - 85 - rand(45),
      r: 8,
    });
  };

  return {
    title: "PIXEL HOPPER",
    help: "Space / Up / W to Jump (Tap again to Double Jump!) · Collect gold gems",
    reset() {
      player = { x: 80, y: H - 56, w: 26, h: 28, vy: 0, jumps: 2, onGround: true };
      obstacles = [];
      gems = [];
      particles = [];
      score = 0;
      dead = false;
      t = 0;
      scrollX = 0;
      spawnTimer = 1.0;
    },
    update(dt, input) {
      if (dead) return;
      t += dt;
      scrollX += 280 * dt;
      score += dt * 15;

      // Jump
      if (input.tap?.action || input.tap?.up) {
        if (player.jumps > 0) {
          player.vy = -420;
          player.jumps--;
          player.onGround = false;
          for (let k = 0; k < 6; k++) {
            particles.push({
              x: player.x + player.w / 2,
              y: player.y + player.h,
              vx: (Math.random() - 0.5) * 80,
              vy: Math.random() * 40,
              c: "#ffd23f",
              life: 0.3,
            });
          }
        }
      }

      // Gravity
      player.vy += 1100 * dt;
      player.y += player.vy * dt;

      const groundY = H - 56;
      if (player.y >= groundY) {
        player.y = groundY;
        player.vy = 0;
        player.jumps = 2;
        player.onGround = true;
      }

      // Spawning
      spawnTimer -= dt;
      if (spawnTimer <= 0) {
        spawnObstacle();
        if (Math.random() < 0.6) spawnGem();
        spawnTimer = 1.2 + Math.random() * 0.9;
      }

      // Obstacles
      for (let i = obstacles.length - 1; i >= 0; i--) {
        const ob = obstacles[i];
        ob.x -= 280 * dt;
        if (ob.x < -40) {
          obstacles.splice(i, 1);
          continue;
        }
        // Collision
        if (
          player.x + 4 < ob.x + ob.w &&
          player.x + player.w - 4 > ob.x &&
          player.y + 4 < ob.y + ob.h &&
          player.y + player.h > ob.y
        ) {
          dead = true;
          for (let k = 0; k < 20; k++) {
            particles.push({
              x: player.x + player.w / 2,
              y: player.y + player.h / 2,
              vx: (Math.random() - 0.5) * 220,
              vy: (Math.random() - 0.5) * 220,
              c: "#ff5b4a",
              life: 0.5,
            });
          }
        }
      }

      // Gems
      for (let i = gems.length - 1; i >= 0; i--) {
        const gm = gems[i];
        gm.x -= 280 * dt;
        if (gm.x < -20) {
          gems.splice(i, 1);
          continue;
        }
        if (Math.hypot(player.x + player.w / 2 - gm.x, player.y + player.h / 2 - gm.y) < 24) {
          score += 50;
          gems.splice(i, 1);
          for (let k = 0; k < 8; k++) {
            particles.push({
              x: gm.x,
              y: gm.y,
              vx: (Math.random() - 0.5) * 120,
              vy: (Math.random() - 0.5) * 120,
              c: "#ffd23f",
              life: 0.35,
            });
          }
        }
      }

      // Particles
      for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.life -= dt;
        if (p.life <= 0) particles.splice(i, 1);
      }
    },
    draw(ctx, color) {
      // A pixel sunset echoes the skyline beyond the cabinets. Dark silhouettes
      // leave a quiet band at ground level for the obstacles and gems.
      const sky = ctx.createLinearGradient(0, HUD_H, 0, H);
      sky.addColorStop(0,"#131136");
      sky.addColorStop(.41,"#593685");
      sky.addColorStop(.68,"#e55693");
      sky.addColorStop(1,"#191542");
      ctx.fillStyle=sky;
      ctx.fillRect(0,0,W,H);
      for(let i=0;i<55;i++) {
        ctx.fillStyle=i%2 ? "#9ba8eb" : "#faf3d8";
        ctx.fillRect((i*373)%W,HUD_H+(i*i*71)%151,2+i%2,2);
      }
      for(let y=-69;y<70;y+=5) {
        const half=Math.floor(Math.sqrt(70*70-y*y));
        ctx.fillStyle=y<0 ? "#ffd78c" : "#ff966c";
        ctx.fillRect(455-half,222+y,half*2,y<0?5:3);
      }
      for(let layer=0;layer<2;layer++) {
        const span=layer?64:42;
        const offset = scrollX*(layer ? .22 : .09);
        const start=Math.floor(offset/span);
        for(let i=start;i<=start+W/span+1;i++) {
          const x=Math.floor(i*span-offset);
          const y=(layer?288:216) + (i*67+i*i*29)%95;
          ctx.fillStyle=layer?"#14112f":"#36215b";
          ctx.fillRect(x,y,span+1,H-y);
          if (i%4===1) {
            ctx.fillRect(x+6,y-18,span/2,18);
            ctx.fillRect(x+9,y-39,3,25);
          }
          ctx.fillStyle=layer?"#3e336f":"#995582";
          for(let row=0;row<4;row++) for(let j=0;j<3;j++) {
            if ((i*row+j)%3) ctx.fillRect(x+6+j*10,y+10+row*10,6,4);
          }
        }
      }
      // Floor ground
      ctx.fillStyle = "#242045";
      ctx.fillRect(0, H - 28, W, 28);
      ctx.fillStyle = "#ffd23f";
      ctx.fillRect(0, H - 28, W, 3);

      // Obstacles
      for (const ob of obstacles) {
        ctx.fillStyle = ob.flying ? ob.color : "#f092ff";
        if (ob.flying) {
          // Drone
          rr(ctx, ob.x, ob.y, ob.w, ob.h, 4);
          ctx.fill();
          ctx.fillStyle = "#ffd23f";
          ctx.fillRect(ob.x + 4, ob.y + 6, 8, 4);
        } else {
          // Spike barrier
          ctx.beginPath();
          ctx.moveTo(ob.x, ob.y + ob.h);
          ctx.lineTo(ob.x + ob.w / 2, ob.y);
          ctx.lineTo(ob.x + ob.w, ob.y + ob.h);
          ctx.closePath();
          ctx.fill();
        }
      }

      // Gems
      for (const gm of gems) {
        ctx.fillStyle = "#ffd23f";
        ctx.beginPath();
        ctx.arc(gm.x, gm.y, gm.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(gm.x - 2, gm.y - 2, 4, 4);
      }

      // Player Hopper Character
      ctx.fillStyle = "#7c6cf0";
      rr(ctx, player.x, player.y, player.w, player.h, 5);
      ctx.fill();
      // Cap
      ctx.fillStyle = "#ff5b4a";
      ctx.fillRect(player.x + 2, player.y, player.w - 4, 7);
      ctx.fillRect(player.x + player.w - 4, player.y + 3, 6, 4);
      // Face eye
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(player.x + player.w - 9, player.y + 10, 5, 5);
      ctx.fillStyle = "#121026";
      ctx.fillRect(player.x + player.w - 6, player.y + 11, 3, 3);
      // Sneakers
      ctx.fillStyle = "#fff1dc";
      ctx.fillRect(player.x + 2, player.y + player.h - 4, 8, 4);
      ctx.fillRect(player.x + player.w - 10, player.y + player.h - 4, 8, 4);

      // Particles
      for (const p of particles) {
        ctx.fillStyle = p.c;
        ctx.fillRect(p.x, p.y, 3, 3);
      }
    },
    get score() {
      return Math.floor(score + 1e-7);
    },
    get dead() {
      return dead;
    },
  };
}

const GAMES = {
  astro: astroBlaster,
  brick: brickSmash,
  racer: turboDrift,
  hopper: pixelHopper,
  // backwards compatibility for old IDs
  robots: astroBlaster,
  power: brickSmash,
  taxis: turboDrift,
  stocks: pixelHopper,
};

const KEY_MAP = {
  ArrowLeft: "left",
  KeyA: "left",
  ArrowRight: "right",
  KeyD: "right",
  ArrowUp: "up",
  KeyW: "up",
  ArrowDown: "down",
  KeyS: "down",
  Space: "action",
  Enter: "action",
};

export function createCabinetGame(id) {
  const game = GAMES[id]();
  game.reset();
  return game;
}

export function bestScore(id) {
  try {
    return Number(localStorage.getItem("arcade-hi-"+id)) || 0;
  } catch {
    return 0;
  }
}

export function createArcadeGameOverlay() {
  const root = document.createElement("dialog");
  root.id = "arcade-game";
  root.setAttribute("aria-labelledby", "game-title");
  root.innerHTML = `
    <div class="game-head">
      <strong id="game-title"></strong>
      <button type="button" id="close-game" aria-label="Exit cabinet">Exit <kbd>Esc</kbd></button>
    </div>
    <canvas width="${W}" height="${H}"></canvas>
    <div class="game-pad">
      <button data-control="left" type="button" aria-label="Move left">◀</button>
      <button data-control="right" type="button" aria-label="Move right">▶</button>
      <button data-control="action" type="button"></button>
    </div>
    <p class="game-help"></p>`;
  document.body.appendChild(root);
  const canvas = root.querySelector("canvas");
  const ctx = canvas.getContext("2d");
  const titleEl = root.querySelector("#game-title");
  const helpEl = root.querySelector(".game-help");
  const closeEl = root.querySelector("#close-game");
  const actionEl = root.querySelector('[data-control="action"]');
  const held = new Map();
  const tapped = new Set();
  let game, machine, state, best, raf, last, onClose;
  let accumulated = 0;

  const press = (key, action) => {
    held.set(key, action);
    tapped.add(action);
  };
  const clear = () => {
    held.clear();
    tapped.clear();
    accumulated = 0;
  };
  const save = () => {
    if (game.score <= best) return;
    best = game.score;
    try {
      localStorage.setItem("arcade-hi-"+machine.id, String(best));
    } catch { /* Storage can be disabled in private browsing. */ }
  };

  const drawHud = () => {
    ctx.fillStyle = "#1a1638";
    ctx.fillRect(0, 0, W, HUD_H);
    ctx.fillStyle = machine.color;
    ctx.fillRect(0, HUD_H - 2, W, 2);
    ctx.font = "bold 18px monospace";
    ctx.textAlign = "left";
    ctx.fillStyle = "#ffffff";
    ctx.fillText(`SCORE ${String(game.score).padStart(5, "0")}`, 16, 28);
    ctx.textAlign = "right";
    ctx.fillStyle = machine.color;
    ctx.fillText(`HI-SCORE ${String(Math.max(best,game.score)).padStart(5, "0")}`, W - 16, 28);
  };

  const drawBanner = (big, small) => {
    ctx.fillStyle = "rgba(18, 14, 40, 0.82)";
    ctx.fillRect(0, H / 2 - 60, W, 120);
    ctx.textAlign = "center";
    ctx.fillStyle = machine.color;
    ctx.font = "bold 34px monospace";
    ctx.fillText(big, W / 2, H / 2 - 8);
    ctx.fillStyle = "#ffffff";
    ctx.font = "bold 15px monospace";
    ctx.fillText(small, W / 2, H / 2 + 28);
  };

  // The games use per-tick spawn chances. Keep physics and scoring independent
  // of the display refresh rate and consume each edge-triggered input once.
  const step = () => {
    const input = { tap:{} };
    for (const action of held.values()) input[action] = true;
    for (const action of tapped) input.tap[action] = true;
    tapped.clear();
    if (state !== "play" && (input.tap.action || input.tap.up)) {
      if (state === "over") game.reset();
      state = "play";
      actionEl.textContent = machine.action;
    }
    if (state !== "play") return;
    game.update(1/60, input);
    if (game.dead) {
      state = "over";
      actionEl.textContent = "Retry";
      save();
    }
  };
  const frame = (now) => {
    if (!root.open) return;
    accumulated += Math.min(.1, (now-last)/1000);
    last = now;
    while (accumulated >= 1/60) {
      step();
      accumulated -= 1/60;
    }
    game.draw(ctx, machine.color);
    drawHud();
    if (state === "ready") drawBanner(game.title, "PRESS SPACE OR TAP TO PLAY");
    if (state === "over") drawBanner("GAME OVER", "PRESS SPACE OR TAP TO RETRY");
    raf = requestAnimationFrame(frame);
  };
  const close = () => {
    if (!root.open) return;
    save();
    cancelAnimationFrame(raf);
    root.close();
    clear();
    onClose?.();
    onClose = null;
  };
  window.addEventListener("keydown", event => {
    if (!root.open) return;
    event.stopImmediatePropagation();
    if (event.code === "Escape") {
      event.preventDefault();
      close();
      return;
    }
    const action = KEY_MAP[event.code];
    if (!action) return;
    event.preventDefault();
    if (!event.repeat) press(event.code, action);
  }, true);
  window.addEventListener("keyup", event => held.delete(event.code), true);
  window.addEventListener("blur", clear);
  closeEl.addEventListener("click", close);
  root.addEventListener("cancel", e => { e.preventDefault(); close(); });
  canvas.dataset.control = "action";
  for (const control of root.querySelectorAll("[data-control]")) {
    control.addEventListener("pointerdown", event => {
      if (event.button !== 0) return;
      event.preventDefault();
      control.setPointerCapture(event.pointerId);
      press(event.pointerId, control.dataset.control);
    });
    for (const type of ["lostpointercapture","pointercancel","pointerup"]) {
      control.addEventListener(type, event => held.delete(event.pointerId));
    }
  }
  return {
    isOpen: () => root.open,
    close,
    open(def, closeCallback) {
      if (root.open) return;
      machine = def;
      game = createCabinetGame(def.id);
      state = "ready";
      best = bestScore(def.id);
      onClose = closeCallback;
      root.style.setProperty("--arcade-color", def.color);
      root.classList.toggle("jump-only",def.id === "hopper");
      titleEl.textContent = game.title;
      actionEl.textContent = "Start";
      helpEl.textContent = game.help;
      clear();
      root.showModal();
      last = performance.now();
      frame(last);
    },
  };
}
