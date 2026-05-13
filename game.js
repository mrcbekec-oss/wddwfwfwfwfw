// ===== EFUTBOL OYUN MOTORU =====

// --- GLOBAL STATE ---
let selectedTeam = null;
let gameState = null;
let animFrame = null;
let paused = false;
let msgTimeout = null;

// --- SCREEN MANAGER ---
function showScreen(id) {
  document.querySelectorAll('.screen').forEach(s => s.classList.remove('active'));
  document.getElementById(id).classList.add('active');
}

function showTeamSelect() {
  buildTeamGrid();
  showScreen('teamSelect');
}

function showHowToPlay() {
  showScreen('howToPlay');
}

// --- TEAM SELECT ---
function buildTeamGrid() {
  const grid = document.getElementById('teamsGrid');
  grid.innerHTML = '';
  TEAMS.forEach(team => {
    const card = document.createElement('div');
    card.className = 'team-card';
    card.innerHTML = `
      <span class="badge">${team.badge}</span>
      <div class="tname">${team.name}</div>
      <div class="trating">★ ${team.rating}</div>
    `;
    card.onclick = () => selectTeam(team, card);
    grid.appendChild(card);
  });
}

function selectTeam(team, card) {
  selectedTeam = team;
  document.querySelectorAll('.team-card').forEach(c => c.classList.remove('selected'));
  card.classList.add('selected');
  document.getElementById('chosenBadge').textContent = team.badge;
  document.getElementById('chosenName').textContent = team.name;
  document.getElementById('startGameBtn').disabled = false;
}

// --- GAME CONSTANTS ---
const W = 800, H = 500;
const FIELD_PAD = 40;
const GOAL_W = 10, GOAL_H = 100;
const BALL_R = 8;
const PLAYER_R = 14;
const CPU_PLAYERS = 4;
const GAME_DURATION = 90; // seconds in real time (90 sec = 90 min match)

// --- START GAME ---
function startGame() {
  if (!selectedTeam) return;

  // Set up CPU team (pick random different team)
  const others = TEAMS.filter(t => t.id !== selectedTeam.id);
  const cpuTeam = others[Math.floor(Math.random() * others.length)];

  // HUD
  document.getElementById('hudHomeBadge').textContent = selectedTeam.badge;
  document.getElementById('hudHomeName').textContent = selectedTeam.name;
  document.getElementById('scoreHome').textContent = '0';
  document.getElementById('scoreAway').textContent = '0';
  document.getElementById('gameHalf').textContent = '1. Devre';

  // Init state
  gameState = {
    homeTeam: selectedTeam,
    awayTeam: cpuTeam,
    scoreHome: 0,
    scoreAway: 0,
    timeLeft: GAME_DURATION,
    half: 1,
    paused: false,
    lastTime: null,
    shots: { home: 0, away: 0 },

    ball: { x: W/2, y: H/2, vx: 1.5, vy: 1.5, owner: null },

    // Player: the user controls player 0
    player: {
      x: W/2 - 100, y: H/2,
      vx: 0, vy: 0,
      speed: 180,
      sprint: false,
      hasBall: false,
      kickCooldown: 0,
    },

    // CPU players (defenders + attacker)
    cpuPlayers: [],
    cpuKickCooldown: 0,
    keys: {},
    goalFlash: 0,
  };

  // Spawn CPU players
  resetCpuPlayers();

  showScreen('gameScreen');
  paused = false;
  document.getElementById('pauseBtn').textContent = '⏸ Duraklat';

  // Key listeners
  document.addEventListener('keydown', onKeyDown);
  document.addEventListener('keyup', onKeyUp);

  if (animFrame) cancelAnimationFrame(animFrame);
  gameState.lastTime = performance.now();
  animFrame = requestAnimationFrame(gameLoop);
}

function resetCpuPlayers() {
  const gs = gameState;
  gs.cpuPlayers = [];
  // Goalkeeper
  gs.cpuPlayers.push({ x: W - FIELD_PAD - 20, y: H/2, role: 'gk', vx: 0, vy: 0 });
  // Defenders
  gs.cpuPlayers.push({ x: W - FIELD_PAD - 110, y: H*0.3, role: 'def', vx: 0, vy: 0 });
  gs.cpuPlayers.push({ x: W - FIELD_PAD - 110, y: H*0.7, role: 'def', vx: 0, vy: 0 });
  // Attacker
  gs.cpuPlayers.push({ x: W/2 + 80, y: H/2, role: 'att', vx: 0, vy: 0 });
}

function kickoff() {
  const gs = gameState;
  gs.ball.x = W/2; gs.ball.y = H/2;
  gs.ball.vx = (Math.random() > 0.5 ? 1 : -1) * 2;
  gs.ball.vy = (Math.random() - 0.5) * 2;
  gs.ball.owner = null;
  gs.player.x = W/2 - 120; gs.player.y = H/2;
  gs.player.vx = 0; gs.player.vy = 0;
  gs.player.hasBall = false;
  resetCpuPlayers();
}

// --- KEY HANDLING ---
function onKeyDown(e) {
  if (!gameState) return;
  gameState.keys[e.code] = true;
  if (e.code === 'Space') e.preventDefault();
  if (e.code === 'ArrowUp' || e.code === 'ArrowDown') e.preventDefault();
}
function onKeyUp(e) {
  if (!gameState) return;
  gameState.keys[e.code] = false;
}

// --- PAUSE ---
function togglePause() {
  paused = !paused;
  document.getElementById('pauseBtn').textContent = paused ? '▶ Devam' : '⏸ Duraklat';
  if (!paused) {
    gameState.lastTime = performance.now();
    animFrame = requestAnimationFrame(gameLoop);
  }
}

// --- GAME LOOP ---
function gameLoop(timestamp) {
  if (paused) return;
  const dt = Math.min((timestamp - gameState.lastTime) / 1000, 0.05);
  gameState.lastTime = timestamp;
  update(dt);
  render();
  animFrame = requestAnimationFrame(gameLoop);
}

// --- UPDATE ---
function update(dt) {
  const gs = gameState;
  const k = gs.keys;
  const p = gs.player;
  const b = gs.ball;

  // Time
  gs.timeLeft -= dt;
  if (gs.timeLeft <= 0) {
    if (gs.half === 1) {
      gs.half = 2;
      gs.timeLeft = GAME_DURATION / 2;
      document.getElementById('gameHalf').textContent = '2. Devre';
      showMsg('DEVRE!');
      kickoff();
    } else {
      endGame();
      return;
    }
  }
  updateHUD();

  // Sprint
  p.sprint = k['KeyZ'] || k['ShiftLeft'];

  // Player movement
  let spd = p.sprint ? p.speed * 1.7 : p.speed;
  let dx = 0, dy = 0;
  if (k['ArrowLeft'])  dx -= 1;
  if (k['ArrowRight']) dx += 1;
  if (k['ArrowUp'])    dy -= 1;
  if (k['ArrowDown'])  dy += 1;
  if (dx !== 0 && dy !== 0) { dx *= 0.707; dy *= 0.707; }
  p.vx = dx * spd;
  p.vy = dy * spd;

  p.x = clamp(p.x + p.vx * dt, FIELD_PAD + PLAYER_R, W - FIELD_PAD - PLAYER_R);
  p.y = clamp(p.y + p.vy * dt, FIELD_PAD + PLAYER_R, H - FIELD_PAD - PLAYER_R);

  // Ball-player proximity: auto pick up
  const distToBall = dist(p.x, p.y, b.x, b.y);
  if (!p.hasBall && !b.owner && distToBall < PLAYER_R + BALL_R + 5) {
    p.hasBall = true;
    b.owner = 'player';
    b.vx = 0; b.vy = 0;
  }

  // Ball sticks to player when has ball
  if (p.hasBall) {
    b.x = p.x + (dx || 1) * (PLAYER_R + BALL_R + 2);
    b.y = p.y + (dy || 0) * (PLAYER_R + BALL_R + 2);
    b.vx = 0; b.vy = 0;
  }

  // Kick / shoot
  if (p.kickCooldown > 0) p.kickCooldown -= dt;
  if (k['Space'] && p.kickCooldown <= 0) {
    if (p.hasBall) {
      // Shoot towards enemy goal (right side)
      const angle = Math.atan2(H/2 - p.y, W - FIELD_PAD - p.x);
      const power = 350 + Math.random() * 80;
      b.vx = Math.cos(angle) * power;
      b.vy = Math.sin(angle) * power;
      b.owner = null;
      p.hasBall = false;
      p.kickCooldown = 0.5;
      gs.shots.home++;
    } else if (distToBall < PLAYER_R * 3) {
      // Tackle: kick ball away
      const angle = Math.atan2(H/2 - b.y, W - p.x);
      b.vx = Math.cos(angle) * 250;
      b.vy = Math.sin(angle) * 250;
      b.owner = null;
      p.kickCooldown = 0.4;
    }
  }

  // CPU logic
  updateCPU(dt);

  // Ball physics
  if (!p.hasBall && b.owner !== 'cpu') {
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    b.vx *= 0.982;
    b.vy *= 0.982;
    if (Math.abs(b.vx) < 0.5 && Math.abs(b.vy) < 0.5) {
      b.vx = 0; b.vy = 0;
    }
  }

  // Wall bounce (field boundaries)
  if (b.x < FIELD_PAD + BALL_R) { b.x = FIELD_PAD + BALL_R; b.vx *= -0.7; }
  if (b.x > W - FIELD_PAD - BALL_R) { b.x = W - FIELD_PAD - BALL_R; b.vx *= -0.7; }
  if (b.y < FIELD_PAD + BALL_R) { b.y = FIELD_PAD + BALL_R; b.vy *= -0.7; }
  if (b.y > H - FIELD_PAD - BALL_R) { b.y = H - FIELD_PAD - BALL_R; b.vy *= -0.7; }

  // Goal check: HOME scores (ball hits right goal area)
  const goalTopY = H/2 - GOAL_H/2;
  const goalBotY = H/2 + GOAL_H/2;

  if (b.x > W - FIELD_PAD - BALL_R && b.y > goalTopY && b.y < goalBotY) {
    gs.scoreHome++;
    document.getElementById('scoreHome').textContent = gs.scoreHome;
    showMsg('⚽ GOL! ' + gs.homeTeam.name);
    kickoff();
  }
  if (b.x < FIELD_PAD + BALL_R && b.y > goalTopY && b.y < goalBotY) {
    gs.scoreAway++;
    document.getElementById('scoreAway').textContent = gs.scoreAway;
    showMsg('😢 Rakip Attı!');
    kickoff();
  }

  // CPU steal from player
  gs.cpuPlayers.forEach(cpu => {
    const d = dist(cpu.x, cpu.y, p.x, p.y);
    if (p.hasBall && d < PLAYER_R * 2.2 && Math.random() < 0.015) {
      p.hasBall = false;
      b.owner = null;
      b.vx = (Math.random() - 0.5) * 100;
      b.vy = (Math.random() - 0.5) * 100;
    }
  });
}

// --- CPU AI ---
function updateCPU(dt) {
  const gs = gameState;
  const b = gs.ball;

  gs.cpuKickCooldown = Math.max(0, gs.cpuKickCooldown - dt);

  // Who's closest to ball?
  let closest = null, closestDist = Infinity;
  gs.cpuPlayers.forEach(cpu => {
    const d = dist(cpu.x, cpu.y, b.x, b.y);
    if (d < closestDist) { closestDist = d; closest = cpu; }
  });

  gs.cpuPlayers.forEach(cpu => {
    let targetX, targetY;
    const spd = 130;

    if (cpu.role === 'gk') {
      // GK stays near goal, tracks ball Y
      targetX = W - FIELD_PAD - 25;
      targetY = clamp(b.y, H/2 - GOAL_H/2 + 10, H/2 + GOAL_H/2 - 10);
    } else if (cpu === closest && b.owner !== 'player') {
      // Chase ball
      targetX = b.x;
      targetY = b.y;
    } else if (cpu.role === 'att') {
      // Pressure player when has ball, else position
      if (gs.player.hasBall) {
        targetX = gs.player.x + 30;
        targetY = gs.player.y;
      } else {
        targetX = W/2 + 60;
        targetY = H/2 + (cpu.y > H/2 ? 60 : -60);
      }
    } else {
      // Defender: position defensively
      targetX = W - FIELD_PAD - 110;
      targetY = cpu.y > H/2 ? H*0.72 : H*0.28;
      if (b.x > W * 0.5) { targetX -= 40; }
    }

    const dx = targetX - cpu.x;
    const dy = targetY - cpu.y;
    const d = Math.sqrt(dx*dx + dy*dy);
    if (d > 2) {
      cpu.x += (dx/d) * spd * dt;
      cpu.y += (dy/d) * spd * dt;
    }
    cpu.x = clamp(cpu.x, FIELD_PAD + PLAYER_R, W - FIELD_PAD - PLAYER_R);
    cpu.y = clamp(cpu.y, FIELD_PAD + PLAYER_R, H - FIELD_PAD - PLAYER_R);

    // CPU picks up ball
    const db = dist(cpu.x, cpu.y, b.x, b.y);
    if (db < PLAYER_R + BALL_R + 4 && b.owner !== 'player' && !gs.player.hasBall) {
      b.owner = 'cpu';
      b.x = cpu.x - PLAYER_R - BALL_R - 2;
      b.y = cpu.y;
      b.vx = 0; b.vy = 0;

      // CPU with ball: dribble left and shoot
      if (gs.cpuKickCooldown <= 0 && cpu.role !== 'gk') {
        // Move toward player goal
        const angle = Math.atan2(H/2 - cpu.y, FIELD_PAD - cpu.x);
        const power = 280 + Math.random() * 120;
        b.vx = Math.cos(angle) * power;
        b.vy = Math.sin(angle) * power;
        b.owner = null;
        gs.cpuKickCooldown = 0.8;
        gs.shots.away++;
      }
    }
  });

  if (b.owner === 'cpu') {
    // Ball stuck on cpu — release after delay
    setTimeout(() => { if (b.owner === 'cpu') b.owner = null; }, 200);
  }
}

// --- RENDER ---
function render() {
  const gs = gameState;
  const canvas = document.getElementById('gameCanvas');
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, W, H);

  drawField(ctx);
  drawGoals(ctx);
  drawBall(ctx, gs.ball);
  drawPlayer(ctx, gs.player, gs.homeTeam, true);
  gs.cpuPlayers.forEach(cpu => drawCPU(ctx, cpu, gs.awayTeam));
}

function drawField(ctx) {
  // Grass
  ctx.fillStyle = '#2d6e2d';
  ctx.fillRect(0, 0, W, H);

  // Stripes
  for (let i = 0; i < 8; i++) {
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.04)' : 'transparent';
    ctx.fillRect(FIELD_PAD + (i * (W - FIELD_PAD*2) / 8), FIELD_PAD, (W - FIELD_PAD*2) / 8, H - FIELD_PAD*2);
  }

  // Boundary
  ctx.strokeStyle = 'rgba(255,255,255,0.8)';
  ctx.lineWidth = 2;
  ctx.strokeRect(FIELD_PAD, FIELD_PAD, W - FIELD_PAD*2, H - FIELD_PAD*2);

  // Center line
  ctx.beginPath();
  ctx.moveTo(W/2, FIELD_PAD);
  ctx.lineTo(W/2, H - FIELD_PAD);
  ctx.stroke();

  // Center circle
  ctx.beginPath();
  ctx.arc(W/2, H/2, 50, 0, Math.PI*2);
  ctx.stroke();

  // Center dot
  ctx.fillStyle = 'rgba(255,255,255,0.8)';
  ctx.beginPath();
  ctx.arc(W/2, H/2, 4, 0, Math.PI*2);
  ctx.fill();

  // Penalty areas
  const paW = 100, paH = 200;
  ctx.strokeRect(FIELD_PAD, H/2 - paH/2, paW, paH);
  ctx.strokeRect(W - FIELD_PAD - paW, H/2 - paH/2, paW, paH);

  // Goal areas
  const gaW = 45, gaH = 120;
  ctx.strokeRect(FIELD_PAD, H/2 - gaH/2, gaW, gaH);
  ctx.strokeRect(W - FIELD_PAD - gaW, H/2 - gaH/2, gaW, gaH);
}

function drawGoals(ctx) {
  const goalTopY = H/2 - GOAL_H/2;

  // Left goal (player's)
  ctx.fillStyle = 'rgba(50,50,200,0.3)';
  ctx.fillRect(FIELD_PAD - GOAL_W, goalTopY, GOAL_W, GOAL_H);
  ctx.strokeStyle = 'rgba(100,150,255,0.8)';
  ctx.lineWidth = 2;
  ctx.strokeRect(FIELD_PAD - GOAL_W, goalTopY, GOAL_W, GOAL_H);

  // Right goal (CPU's)
  ctx.fillStyle = 'rgba(200,50,50,0.3)';
  ctx.fillRect(W - FIELD_PAD, goalTopY, GOAL_W, GOAL_H);
  ctx.strokeStyle = 'rgba(255,100,100,0.8)';
  ctx.lineWidth = 2;
  ctx.strokeRect(W - FIELD_PAD, goalTopY, GOAL_W, GOAL_H);

  // Goal posts
  ctx.fillStyle = '#dddddd';
  ctx.fillRect(FIELD_PAD - 4, goalTopY - 4, 6, 8);
  ctx.fillRect(FIELD_PAD - 4, goalTopY + GOAL_H - 4, 6, 8);
  ctx.fillRect(W - FIELD_PAD - 2, goalTopY - 4, 6, 8);
  ctx.fillRect(W - FIELD_PAD - 2, goalTopY + GOAL_H - 4, 6, 8);
}

function drawPlayer(ctx, p, team, isPlayer) {
  // Shadow
  ctx.fillStyle = 'rgba(0,0,0,0.25)';
  ctx.beginPath();
  ctx.ellipse(p.x, p.y + PLAYER_R - 2, PLAYER_R * 0.8, 5, 0, 0, Math.PI*2);
  ctx.fill();

  // Body
  ctx.fillStyle = team.color || '#e8a000';
  ctx.beginPath();
  ctx.arc(p.x, p.y, PLAYER_R, 0, Math.PI*2);
  ctx.fill();

  // Border
  ctx.strokeStyle = isPlayer ? '#ffffff' : '#dddddd';
  ctx.lineWidth = isPlayer ? 2.5 : 1.5;
  ctx.stroke();

  // Sprint glow
  if (p.sprint) {
    ctx.save();
    ctx.globalAlpha = 0.3;
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(p.x, p.y, PLAYER_R + 5, 0, Math.PI*2);
    ctx.fill();
    ctx.restore();
  }

  // Number/label
  ctx.fillStyle = '#ffffff';
  ctx.font = `bold ${isPlayer ? 9 : 8}px Arial`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(isPlayer ? 'SEN' : team.abbr, p.x, p.y);
}

function drawCPU(ctx, cpu, team) {
  // Shadow
  ctx.fillStyle = 'rgba(0,0,0,0.2)';
  ctx.beginPath();
  ctx.ellipse(cpu.x, cpu.y + PLAYER_R - 2, PLAYER_R * 0.8, 4, 0, 0, Math.PI*2);
  ctx.fill();

  ctx.fillStyle = team.color2 || '#003399';
  ctx.beginPath();
  ctx.arc(cpu.x, cpu.y, PLAYER_R, 0, Math.PI*2);
  ctx.fill();
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  // Role indicator
  ctx.fillStyle = 'rgba(255,255,255,0.9)';
  ctx.font = 'bold 8px Arial';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const label = cpu.role === 'gk' ? 'GK' : cpu.role === 'def' ? 'DEF' : 'ATT';
  ctx.fillText(label, cpu.x, cpu.y);
}

function drawBall(ctx, b) {
  // Shadow
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.beginPath();
  ctx.ellipse(b.x + 2, b.y + 4, BALL_R * 0.8, 4, 0, 0, Math.PI*2);
  ctx.fill();

  // Ball
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(b.x, b.y, BALL_R, 0, Math.PI*2);
  ctx.fill();
  ctx.strokeStyle = '#333333';
  ctx.lineWidth = 1;
  ctx.stroke();

  // Pentagon pattern
  ctx.fillStyle = '#222222';
  ctx.beginPath();
  ctx.arc(b.x, b.y, BALL_R * 0.35, 0, Math.PI*2);
  ctx.fill();
}

// --- HUD ---
function updateHUD() {
  const gs = gameState;
  const elapsed = GAME_DURATION - gs.timeLeft;
  const matchMinute = Math.floor((elapsed / GAME_DURATION) * 90);
  const mm = String(Math.min(matchMinute, 90)).padStart(2, '0');
  document.getElementById('gameTime').textContent = mm + ':00';
}

// --- MSG ---
function showMsg(text) {
  const el = document.getElementById('fieldMsg');
  el.textContent = text;
  el.classList.add('show');
  if (msgTimeout) clearTimeout(msgTimeout);
  msgTimeout = setTimeout(() => el.classList.remove('show'), 2500);
}

// --- END GAME ---
function endGame() {
  if (animFrame) { cancelAnimationFrame(animFrame); animFrame = null; }
  document.removeEventListener('keydown', onKeyDown);
  document.removeEventListener('keyup', onKeyUp);

  if (!gameState) { showScreen('mainMenu'); return; }

  const gs = gameState;
  const h = gs.scoreHome, a = gs.scoreAway;

  let trophy = '🤝', title = 'Beraberlik!';
  if (h > a) { trophy = '🏆'; title = gs.homeTeam.name + ' Kazandı!'; }
  else if (a > h) { trophy = '😢'; title = 'Maalesef Kaybettin!'; }

  document.getElementById('resultTrophy').textContent = trophy;
  document.getElementById('resultTitle').textContent = title;
  document.getElementById('resultScore').textContent = h + ' - ' + a;
  document.getElementById('resultTeams').textContent = gs.homeTeam.name + ' vs CPU (' + gs.awayTeam.name + ')';
  document.getElementById('resultStats').innerHTML = `
    <div class="stat-item"><span class="stat-val">${gs.shots.home}</span>Şut</div>
    <div class="stat-item"><span class="stat-val">${gs.shots.away}</span>Rakip Şut</div>
    <div class="stat-item"><span class="stat-val">${h}</span>Golünüz</div>
  `;

  gameState = null;
  showScreen('resultScreen');
}

// --- UTILS ---
function dist(x1, y1, x2, y2) {
  const dx = x1-x2, dy = y1-y2;
  return Math.sqrt(dx*dx + dy*dy);
}
function clamp(v, mn, mx) { return Math.max(mn, Math.min(mx, v)); }
