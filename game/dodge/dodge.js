import { createGameAudio } from '../audio.js';

(() => {
  const field = document.querySelector('#dodge-field');
  const ctx = field.getContext('2d');
  const hud = document.querySelector('.dodge-hud');
  const ready = document.querySelector('#dodge-ready');
  const result = document.querySelector('#dodge-result');
  const summary = document.querySelector('#dodge-summary');
  const restart = document.querySelector('#dodge-restart');
  const timeLabel = document.querySelector('#dodge-time');
  const scoreLabel = document.querySelector('#dodge-score');
  const livesLabel = document.querySelector('#dodge-lives');
  const hearts = [...livesLabel.children];
  const { width, height } = field;
  const duration = 60_000;
  const pickupLifetime = 9000;
  const pickupValue = 10;
  const feedbackDuration = 420;
  const flashDuration = 160;
  const keys = new Set();
  const movement = {
    arrowleft: [-1, 0], a: [-1, 0],
    arrowright: [1, 0], d: [1, 0],
    arrowup: [0, -1], w: [0, -1],
    arrowdown: [0, 1], s: [0, 1]
  };
  const playSound = createGameAudio();
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const player = { x: width / 2, y: height / 2, r: 13 };
  const spots = Array.from({ length: 35 }, (_, i) => ({
    x: 56 + (i % 7) * 88,
    y: 50 + Math.floor(i / 7) * 80,
    r: 11
  }));
  let active = false;
  let startTime;
  let previousTime;
  let protectedUntil;
  let score;
  let lives;
  let pickups = [];
  let hazards = [];
  let nextHazard;
  let nextPickup;
  let pointer;
  let feedback;

  function random(min, max) {
    return min + Math.random() * (max - min);
  }

  function spawnHazard(progress) {
    const r = random(15, 25);
    const edge = Math.floor(random(0, 4));
    const vertical = edge % 2 === 0;
    const x = vertical ? random(0, width) : edge === 1 ? width + r : -r;
    const y = vertical ? (edge === 0 ? -r : height + r) : random(0, height);
    const heading = Math.atan2(height / 2 - y, width / 2 - x) + random(-.35, .35);
    const speed = random(54, 85) + progress * 45;
    hazards.push({ x, y, r, vx: Math.cos(heading) * speed, vy: Math.sin(heading) * speed, angle: heading });
  }

  function touches(a, b, margin = 0) {
    return Math.hypot(a.x - b.x, a.y - b.y) < a.r + b.r + margin;
  }

  function placePickup(now) {
    const choices = spots.filter(spot => !pickups.some(pickup => pickup.spot === spot)
      && !touches(spot, player, 45)
      && hazards.every(hazard => !touches(spot, hazard, 18)));
    if (!choices.length) return;
    const spot = choices[Math.floor(Math.random() * choices.length)];
    pickups.push({ ...spot, spot, expiresAt: now + pickupLifetime });
  }

  function circle({ x, y, r }, fill, outline) {
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.strokeStyle = outline;
    ctx.lineWidth = 2;
    ctx.stroke();
  }

  function draw(now = 0) {
    ctx.clearRect(0, 0, width, height);
    const flashRemaining = feedback ? flashDuration - (now - feedback.startedAt) : 0;
    if (!reducedMotion.matches && flashRemaining > 0) {
      ctx.globalAlpha = .23 * flashRemaining / flashDuration;
      ctx.fillStyle = feedback.color;
      ctx.fillRect(0, 0, width, height);
      ctx.globalAlpha = 1;
    }
    for (const { x, y, r, angle } of hazards) {
      ctx.beginPath();
      for (let i = 0; i < 6; i++) {
        const corner = angle + i * Math.PI / 3;
        ctx.lineTo(x + Math.cos(corner) * r, y + Math.sin(corner) * r);
      }
      ctx.closePath();
      ctx.fillStyle = '#734caa';
      ctx.strokeStyle = '#dfbaff';
      ctx.lineWidth = 2;
      ctx.fill();
      ctx.stroke();
    }
    for (const { x, y, r, expiresAt } of pickups) {
      const remaining = (expiresAt - now) / pickupLifetime;
      ctx.fillStyle = '#83f1df';
      ctx.shadowColor = '#4dd5cf';
      ctx.shadowBlur = 12;
      ctx.beginPath();
      ctx.moveTo(x, y - r);
      ctx.lineTo(x + r, y);
      ctx.lineTo(x, y + r);
      ctx.lineTo(x - r, y);
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.beginPath();
      ctx.arc(x, y, r + 6, -Math.PI / 2, -Math.PI / 2 + remaining * Math.PI * 2);
      ctx.strokeStyle = remaining <= .25 ? '#f7d886' : '#83f1df';
      ctx.lineWidth = 2;
      ctx.stroke();
    }
    if (feedback && !reducedMotion.matches && now - feedback.startedAt < feedbackDuration) {
      const progress = 1 - (now - feedback.startedAt) / feedbackDuration;
      ctx.globalAlpha = progress;
      circle({ ...feedback, r: 15 + (1 - progress) * 35 }, 'transparent', feedback.color);
      ctx.globalAlpha = 1;
    }
    circle(player, now < protectedUntil ? '#ffd0ba' : '#a1baff', '#fffdf7');
    circle({ ...player, r: 4 }, '#eff7ff', '#eff7ff');
  }

  function updateHud(remaining) {
    const time = String(Math.ceil(remaining / 1000));
    const points = String(score);
    if (timeLabel.textContent !== time) timeLabel.textContent = time;
    if (scoreLabel.textContent !== points) scoreLabel.textContent = points;
    const lifeLabel = `${lives} ${lives === 1 ? 'life' : 'lives'} remaining`;
    if (livesLabel.getAttribute('aria-label') !== lifeLabel) {
      livesLabel.setAttribute('aria-label', lifeLabel);
      hearts.forEach((heart, index) => {
        heart.classList.toggle('fa-solid', index < lives);
        heart.classList.toggle('fa-regular', index >= lives);
      });
    }
  }

  function finish(message) {
    active = false;
    keys.clear();
    pointer = null;
    result.hidden = false;
    const collected = score / pickupValue;
    summary.textContent = `${message} You collected ${collected} ${collected === 1 ? 'shard' : 'shards'}. Final score: ${score}.`;
    playSound('finish');
    restart.focus();
  }

  function frame(now) {
    const elapsed = now - startTime;
    if (elapsed >= duration) {
      updateHud(0);
      finish('Time is up!');
      return;
    }

    const dt = Math.min((now - previousTime) / 1000, .035);
    previousTime = now;
    let dx = 0;
    let dy = 0;
    for (const key of keys) {
      const [x, y] = movement[key];
      dx += x;
      dy += y;
    }
    dx = Math.sign(dx);
    dy = Math.sign(dy);
    let distance = Infinity;
    if (!dx && !dy && pointer) {
      dx = pointer.x - player.x;
      dy = pointer.y - player.y;
      distance = Math.hypot(dx, dy);
    }
    const step = Math.min(230 * dt, distance) / (Math.hypot(dx, dy) || 1);
    player.x = Math.max(player.r, Math.min(width - player.r, player.x + dx * step));
    player.y = Math.max(player.r, Math.min(height - player.r, player.y + dy * step));

    const progress = elapsed / duration;
    if (now >= nextHazard) {
      spawnHazard(progress);
      nextHazard = now + 1550 - 950 * progress;
    }
    for (const hazard of hazards) {
      hazard.x += hazard.vx * dt;
      hazard.y += hazard.vy * dt;
      if (!reducedMotion.matches) hazard.angle += dt;
    }
    hazards = hazards.filter(({ x, y, r }) => x >= -r && x <= width + r && y >= -r && y <= height + r);
    pickups = pickups.filter(pickup => now < pickup.expiresAt);
    if (now >= nextPickup) {
      if (pickups.length < 4) placePickup(now);
      nextPickup = now + 900;
    }
    const hit = now >= protectedUntil ? hazards.findIndex(hazard => touches(player, hazard)) : -1;
    if (hit !== -1) {
      hazards.splice(hit, 1);
      lives--;
      protectedUntil = now + 1200;
      feedback = { ...player, startedAt: now, color: '#ff9ca2' };
      if (lives > 0) playSound('hit');
    }
    const found = lives > 0 ? pickups.findIndex(pickup => touches(player, pickup)) : -1;
    if (found !== -1) {
      const [pickup] = pickups.splice(found, 1);
      score += pickupValue;
      feedback = { ...pickup, startedAt: now, color: '#83f1df' };
      playSound('collect');
    }
    updateHud(duration - elapsed);
    draw(now);
    if (lives === 0) finish('You ran out of lives.');
    else requestAnimationFrame(frame);
  }

  function start() {
    if (active) return;
    active = true;
    keys.clear();
    pointer = feedback = null;
    startTime = previousTime = performance.now();
    protectedUntil = 0;
    player.x = width / 2;
    player.y = height / 2;
    score = 0;
    lives = 3;
    hazards = [];
    pickups = [];
    nextHazard = startTime + 550;
    nextPickup = startTime + 450;
    placePickup(startTime);
    ready.hidden = result.hidden = true;
    hud.hidden = false;
    updateHud(duration);
    draw(startTime);
    field.focus();
    requestAnimationFrame(frame);
  }

  field.addEventListener('keydown', event => {
    const key = event.key.toLowerCase();
    if (!active || !Object.hasOwn(movement, key) || event.altKey || event.metaKey || event.ctrlKey) return;
    event.preventDefault();
    keys.add(key);
  });
  field.addEventListener('keyup', event => keys.delete(event.key.toLowerCase()));
  field.addEventListener('blur', () => keys.clear());
  window.addEventListener('blur', () => {
    keys.clear();
    pointer = null;
  });
  function trackPointer(event) {
    const bounds = field.getBoundingClientRect();
    pointer = {
      id: event.pointerId,
      x: (event.clientX - bounds.left) * width / bounds.width,
      y: (event.clientY - bounds.top) * height / bounds.height
    };
  }

  field.addEventListener('pointerdown', event => {
    if (!active || pointer || event.button !== 0) return;
    trackPointer(event);
    field.setPointerCapture(event.pointerId);
  });
  field.addEventListener('pointermove', event => {
    if (pointer?.id === event.pointerId) trackPointer(event);
  });
  field.addEventListener('lostpointercapture', event => {
    if (pointer?.id === event.pointerId) pointer = null;
  });
  document.querySelector('#dodge-start').addEventListener('click', start);
  restart.addEventListener('click', start);
  draw();
})();
