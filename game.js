(() => {
  const canvas = document.querySelector("#gameCanvas");
  const ctx = canvas.getContext("2d");
  const scoreEl = document.querySelector("#score");
  const timeEl = document.querySelector("#time");
  const livesEl = document.querySelector("#lives");
  const comboEl = document.querySelector("#combo");
  const overlay = document.querySelector("#overlay");
  const overlayText = document.querySelector("#overlayText");
  const startButton = document.querySelector("#startButton");

  const latestScoreKey = "lacucaracha.scoreboard.v1.latest";
  const roundLength = 60;
  const maxLives = 3;
  const roaches = [];
  const splats = [];
  const floaters = [];

  let width = 1280;
  let height = 720;
  let dpr = 1;
  let running = false;
  let score = 0;
  let lives = maxLives;
  let combo = 1;
  let comboStreak = 0;
  let remaining = roundLength;
  let lastTime = performance.now();
  let spawnIn = 0;
  let matchSequence = 0;
  let matchId = createMatchId();
  let revision = 0;
  let status = "not_started";

  function registerOfflineCache() {
    if (!("serviceWorker" in navigator)) return;
    window.addEventListener("load", () => {
      navigator.serviceWorker.register("./sw.js").catch(() => {});
    });
  }

  function resize() {
    const rect = canvas.getBoundingClientRect();
    dpr = Math.max(1, Math.min(2, window.devicePixelRatio || 1));
    width = Math.floor(rect.width);
    height = Math.floor(rect.height);
    canvas.width = Math.floor(width * dpr);
    canvas.height = Math.floor(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function random(min, max) {
    return min + Math.random() * (max - min);
  }

  function clamp(value, min, max) {
    return Math.max(min, Math.min(max, value));
  }

  function createMatchId() {
    matchSequence += 1;
    return `demo-match-${Date.now().toString(36)}-${matchSequence}`;
  }

  function updateHud() {
    scoreEl.textContent = score;
    timeEl.textContent = Math.ceil(remaining);
    livesEl.textContent = lives;
    comboEl.textContent = `x${combo}`;
  }

  function buildSnapshot(nextStatus = status) {
    return {
      contractVersion: "1.0",
      type: "score.snapshot",
      match: {
        id: matchId,
        revision,
        status: nextStatus,
        updatedAt: new Date().toISOString(),
        competitors: [
          {
            id: "player",
            displayName: "Player",
            score,
            position: "center"
          }
        ]
      }
    };
  }

  function publishScore(nextStatus = status) {
    status = nextStatus;
    const snapshot = buildSnapshot(status);
    try {
      localStorage.setItem(latestScoreKey, JSON.stringify(snapshot));
    } catch (error) {
      // Score events still work even when browser storage is unavailable.
    }
    window.dispatchEvent(new CustomEvent("score.snapshot", { detail: snapshot }));
    revision += 1;
  }

  function resetGame() {
    running = true;
    matchId = createMatchId();
    score = 0;
    lives = maxLives;
    combo = 1;
    comboStreak = 0;
    remaining = roundLength;
    spawnIn = 0.2;
    revision = 0;
    roaches.length = 0;
    splats.length = 0;
    floaters.length = 0;
    overlay.classList.remove("is-visible");
    startButton.textContent = "Restart";
    lastTime = performance.now();
    updateHud();
    publishScore("in_progress");
  }

  function endGame() {
    if (!running) return;
    running = false;
    remaining = Math.max(0, remaining);
    updateHud();
    publishScore("final");
    overlayText.textContent = `Final score: ${score}. Tap restart for another run.`;
    overlay.classList.add("is-visible");
  }

  function spawnRoach() {
    const edge = Math.floor(random(0, 4));
    const margin = 70;
    let x;
    let y;
    if (edge === 0) {
      x = random(40, width - 40);
      y = height + margin;
    } else if (edge === 1) {
      x = width + margin;
      y = random(95, height - 40);
    } else if (edge === 2) {
      x = random(40, width - 40);
      y = 95 - margin;
    } else {
      x = -margin;
      y = random(95, height - 40);
    }

    const targetX = random(90, width - 90);
    const targetY = random(130, height - 80);
    const angle = Math.atan2(targetY - y, targetX - x);
    const size = random(25, 36);
    const speed = random(95, 170) + Math.max(0, roundLength - remaining) * 1.8;

    roaches.push({
      x,
      y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      size,
      age: 0,
      life: random(4.5, 6.5),
      turnIn: random(0.25, 0.65),
      wobble: random(0, Math.PI * 2),
      value: Math.round((40 - size) * 2),
      escaped: false
    });
  }

  function turnRoach(roach) {
    const targetX = random(80, width - 80);
    const targetY = random(120, height - 70);
    const angle = Math.atan2(targetY - roach.y, targetX - roach.x);
    const speed = Math.hypot(roach.vx, roach.vy) * random(0.9, 1.18);
    roach.vx = Math.cos(angle) * speed;
    roach.vy = Math.sin(angle) * speed;
    roach.turnIn = random(0.22, 0.78);
  }

  function addFloater(text, x, y, color = "#f8d96f") {
    floaters.push({ text, x, y, age: 0, life: 0.85, color });
  }

  function hitRoach(roach) {
    roach.dead = true;
    comboStreak += 1;
    combo = clamp(1 + Math.floor(comboStreak / 4), 1, 5);
    const points = roach.value * combo;
    score += points;
    splats.push({ x: roach.x, y: roach.y, size: roach.size, age: 0, life: 0.55 });
    addFloater(`+${points}`, roach.x, roach.y - 18);
    updateHud();
    publishScore("in_progress");
  }

  function missRoach(roach) {
    if (roach.escaped || roach.dead) return;
    roach.escaped = true;
    lives -= 1;
    combo = 1;
    comboStreak = 0;
    addFloater("-1", clamp(roach.x, 24, width - 24), clamp(roach.y, 112, height - 24), "#ff8a70");
    updateHud();
    publishScore("in_progress");
    if (lives <= 0) endGame();
  }

  function handlePointer(event) {
    if (!running) return;
    const rect = canvas.getBoundingClientRect();
    const x = event.clientX - rect.left;
    const y = event.clientY - rect.top;
    for (let index = roaches.length - 1; index >= 0; index -= 1) {
      const roach = roaches[index];
      const radius = roach.size * 1.05;
      if (Math.hypot(x - roach.x, y - roach.y) <= radius) {
        hitRoach(roach);
        return;
      }
    }
    combo = 1;
    comboStreak = 0;
    updateHud();
  }

  function drawFloor() {
    const tile = 92;
    ctx.fillStyle = "#34332b";
    ctx.fillRect(0, 0, width, height);

    ctx.strokeStyle = "rgba(255, 255, 255, 0.08)";
    ctx.lineWidth = 2;
    for (let x = -tile; x < width + tile; x += tile) {
      ctx.beginPath();
      ctx.moveTo(x, 82);
      ctx.lineTo(x + height * 0.28, height);
      ctx.stroke();
    }
    for (let y = 92; y < height + tile; y += tile) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(width, y - width * 0.08);
      ctx.stroke();
    }

    ctx.fillStyle = "#1f1f1a";
    ctx.fillRect(0, 82, width, 18);
    ctx.fillStyle = "rgba(0, 0, 0, 0.24)";
    ctx.fillRect(0, 100, width, 24);

    drawDrain(width - 130, height - 112);
    drawCrack(72, 170);
    drawCrack(width - 210, 150);
  }

  function drawDrain(x, y) {
    ctx.save();
    ctx.translate(x, y);
    ctx.fillStyle = "#20201d";
    ctx.beginPath();
    ctx.arc(0, 0, 38, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#787263";
    ctx.lineWidth = 5;
    ctx.stroke();
    ctx.strokeStyle = "rgba(255, 255, 255, 0.18)";
    ctx.lineWidth = 3;
    for (let i = -22; i <= 22; i += 11) {
      ctx.beginPath();
      ctx.moveTo(i, -26);
      ctx.lineTo(i, 26);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawCrack(x, y) {
    ctx.save();
    ctx.translate(x, y);
    ctx.strokeStyle = "rgba(0, 0, 0, 0.42)";
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(38, 16);
    ctx.lineTo(72, 5);
    ctx.lineTo(116, 28);
    ctx.stroke();
    ctx.restore();
  }

  function drawRoach(roach) {
    const angle = Math.atan2(roach.vy, roach.vx);
    const stride = Math.sin(roach.age * 32 + roach.wobble) * 4;
    ctx.save();
    ctx.translate(roach.x, roach.y);
    ctx.rotate(angle);

    ctx.strokeStyle = "#17110a";
    ctx.lineWidth = Math.max(2, roach.size * 0.08);
    for (let side of [-1, 1]) {
      for (let i = -1; i <= 1; i += 1) {
        const legX = i * roach.size * 0.2;
        const legY = side * roach.size * 0.28;
        ctx.beginPath();
        ctx.moveTo(legX, legY);
        ctx.lineTo(legX - roach.size * 0.38, side * (roach.size * 0.56 + stride * i));
        ctx.stroke();
      }
    }

    ctx.fillStyle = "#3b2011";
    ctx.beginPath();
    ctx.ellipse(0, 0, roach.size * 0.52, roach.size * 0.34, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "#5b2d16";
    ctx.beginPath();
    ctx.ellipse(roach.size * 0.16, 0, roach.size * 0.46, roach.size * 0.28, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = "rgba(245, 197, 110, 0.45)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-roach.size * 0.3, 0);
    ctx.lineTo(roach.size * 0.48, 0);
    ctx.stroke();

    ctx.strokeStyle = "#17110a";
    ctx.lineWidth = 1.5;
    for (let side of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(roach.size * 0.45, side * roach.size * 0.08);
      ctx.quadraticCurveTo(roach.size * 0.85, side * roach.size * 0.35, roach.size * 1.08, side * roach.size * 0.16);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawSplats(dt) {
    for (let i = splats.length - 1; i >= 0; i -= 1) {
      const splat = splats[i];
      splat.age += dt;
      const t = splat.age / splat.life;
      if (t >= 1) {
        splats.splice(i, 1);
        continue;
      }
      ctx.save();
      ctx.globalAlpha = 1 - t;
      ctx.fillStyle = "#7c2d1f";
      ctx.translate(splat.x, splat.y);
      for (let p = 0; p < 8; p += 1) {
        const angle = (p / 8) * Math.PI * 2;
        const radius = splat.size * random(0.3, 0.65);
        ctx.beginPath();
        ctx.ellipse(Math.cos(angle) * radius, Math.sin(angle) * radius, splat.size * 0.2, splat.size * 0.12, angle, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.beginPath();
      ctx.arc(0, 0, splat.size * 0.34, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  function drawFloaters(dt) {
    ctx.font = "800 24px Inter, system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    for (let i = floaters.length - 1; i >= 0; i -= 1) {
      const floater = floaters[i];
      floater.age += dt;
      const t = floater.age / floater.life;
      if (t >= 1) {
        floaters.splice(i, 1);
        continue;
      }
      ctx.save();
      ctx.globalAlpha = 1 - t;
      ctx.fillStyle = floater.color;
      ctx.fillText(floater.text, floater.x, floater.y - t * 38);
      ctx.restore();
    }
  }

  function updateRoaches(dt) {
    spawnIn -= dt;
    if (running && spawnIn <= 0) {
      spawnRoach();
      const pressure = 1 - remaining / roundLength;
      spawnIn = random(0.7, 1.25) - pressure * 0.42;
    }

    for (let i = roaches.length - 1; i >= 0; i -= 1) {
      const roach = roaches[i];
      if (roach.dead) {
        roaches.splice(i, 1);
        continue;
      }
      roach.age += dt;
      roach.turnIn -= dt;
      if (roach.turnIn <= 0) turnRoach(roach);

      const wiggle = Math.sin(roach.age * 16 + roach.wobble) * 24;
      const angle = Math.atan2(roach.vy, roach.vx) + Math.PI / 2;
      roach.x += (roach.vx + Math.cos(angle) * wiggle) * dt;
      roach.y += (roach.vy + Math.sin(angle) * wiggle) * dt;

      const out = roach.x < -90 || roach.x > width + 90 || roach.y < 20 || roach.y > height + 90;
      if (roach.age > roach.life || out) {
        missRoach(roach);
        roaches.splice(i, 1);
      }
    }
  }

  function frame(now) {
    const dt = Math.min(0.05, (now - lastTime) / 1000);
    lastTime = now;

    if (running) {
      remaining -= dt;
      if (remaining <= 0) endGame();
      updateRoaches(dt);
    }

    drawFloor();
    drawSplats(dt);
    roaches.forEach(drawRoach);
    drawFloaters(dt);
    updateHud();
    requestAnimationFrame(frame);
  }

  window.addEventListener("resize", resize);
  canvas.addEventListener("pointerdown", handlePointer);
  startButton.addEventListener("click", resetGame);

  registerOfflineCache();
  resize();
  updateHud();
  publishScore("not_started");
  requestAnimationFrame(frame);
})();
