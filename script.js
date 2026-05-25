const canvas = document.querySelector("#gameCanvas");
const ctx = canvas.getContext("2d");

const scoreEl = document.querySelector("#score");
const livesEl = document.querySelector("#lives");
const levelEl = document.querySelector("#level");
const startButton = document.querySelector("#startButton");
const resetButton = document.querySelector("#resetButton");

const game = {
  width: 900,
  height: 560,
  running: false,
  over: false,
  score: 0,
  lives: 3,
  level: 1,
  time: 0,
  spawnTimer: 0,
  keys: new Set(),
  pointerX: null,
  stars: Array.from({ length: 80 }, (_, i) => ({
    x: (i * 137) % 900,
    y: (i * 71) % 560,
    size: 1 + (i % 3)
  })),
  player: {
    x: 450,
    y: 500,
    width: 128,
    height: 42,
    speed: 520
  },
  fallingObjects: []
};

function resizeCanvas() {
  const bounds = canvas.getBoundingClientRect();
  const pixelRatio = window.devicePixelRatio || 1;
  canvas.width = Math.floor(bounds.width * pixelRatio);
  canvas.height = Math.floor(bounds.height * pixelRatio);
  ctx.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
}

function toScreen(point) {
  const bounds = canvas.getBoundingClientRect();
  return {
    x: (point.x / game.width) * bounds.width,
    y: (point.y / game.height) * bounds.height
  };
}

function scale(value) {
  const bounds = canvas.getBoundingClientRect();
  return value * Math.min(bounds.width / game.width, bounds.height / game.height);
}

function resetGame() {
  game.running = false;
  game.over = false;
  game.score = 0;
  game.lives = 3;
  game.level = 1;
  game.time = 0;
  game.spawnTimer = 0;
  game.player.x = game.width / 2;
  game.fallingObjects = [];
  startButton.textContent = "Start Game";
  updateStats();
}

function updateStats() {
  scoreEl.textContent = game.score;
  livesEl.textContent = game.lives;
  levelEl.textContent = game.level;
}

function spawnFallingObject() {
  const isEnergyCore = Math.random() > 0.25;
  game.fallingObjects.push({
    type: isEnergyCore ? "core" : "debris",
    x: 45 + Math.random() * (game.width - 90),
    y: -40,
    radius: isEnergyCore ? 18 : 22,
    rotation: Math.random() * Math.PI,
    speed: 130 + game.level * 28 + Math.random() * 80
  });
}

function rectanglesOverlap(a, b) {
  return (
    a.x < b.x + b.width &&
    a.x + a.width > b.x &&
    a.y < b.y + b.height &&
    a.y + a.height > b.y
  );
}

function updateGame(deltaTime) {
  /*
   * APPLICATION STAGE:
   * This is where the game rules happen. We read keyboard/mouse input, move
   * objects, spawn falling items, check collisions, update score/lives, and
   * change difficulty.
   */
  if (!game.running || game.over) return;

  game.time += deltaTime;
  game.level = 1 + Math.floor(game.score / 100);

  let direction = 0;
  if (game.keys.has("ArrowLeft") || game.keys.has("a")) direction -= 1;
  if (game.keys.has("ArrowRight") || game.keys.has("d")) direction += 1;

  if (game.pointerX !== null) {
    game.player.x += (game.pointerX - game.player.x) * 0.14;
  } else {
    game.player.x += direction * game.player.speed * deltaTime;
  }

  const halfPlayer = game.player.width / 2;
  game.player.x = Math.max(halfPlayer, Math.min(game.width - halfPlayer, game.player.x));

  game.spawnTimer -= deltaTime;
  if (game.spawnTimer <= 0) {
    spawnFallingObject();
    game.spawnTimer = Math.max(0.34, 0.95 - game.level * 0.07);
  }

  const basketBox = {
    x: game.player.x - game.player.width / 2,
    y: game.player.y - game.player.height / 2,
    width: game.player.width,
    height: game.player.height
  };

  game.fallingObjects = game.fallingObjects.filter((item) => {
    item.y += item.speed * deltaTime;
    item.rotation += deltaTime * (item.type === "core" ? 2.4 : -3.2);

    const itemBox = {
      x: item.x - item.radius,
      y: item.y - item.radius,
      width: item.radius * 2,
      height: item.radius * 2
    };

    if (rectanglesOverlap(basketBox, itemBox)) {
      if (item.type === "core") game.score += 10;
      else game.lives -= 1;
      if (game.lives <= 0) {
        game.over = true;
        game.running = false;
        startButton.textContent = "Play Again";
      }
      updateStats();
      return false;
    }

    if (item.y - item.radius > game.height) {
      if (item.type === "core") {
        game.lives -= 1;
        if (game.lives <= 0) {
          game.over = true;
          game.running = false;
          startButton.textContent = "Play Again";
        }
        updateStats();
      }
      return false;
    }

    return true;
  });
}

function buildGeometry() {
  /*
   * GEOMETRY STAGE:
   * Here the abstract game objects become geometric primitives: polygons for
   * the basket, circles/stars for energy cores, jagged polygons for debris,
   * and screen-positioned background points.
   */
  const basket = [
    { x: game.player.x - 64, y: game.player.y - 12 },
    { x: game.player.x + 64, y: game.player.y - 12 },
    { x: game.player.x + 48, y: game.player.y + 24 },
    { x: game.player.x - 48, y: game.player.y + 24 }
  ];

  const falling = game.fallingObjects.map((item) => ({
    ...item,
    points: item.type === "debris" ? makeDebrisPoints(item) : makeCorePoints(item)
  }));

  const stars = game.stars.map((star) => ({
    ...star,
    y: (star.y + game.time * 18) % game.height
  }));

  return { basket, falling, stars };
}

function makeCorePoints(item) {
  return Array.from({ length: 8 }, (_, i) => {
    const angle = item.rotation + (Math.PI * 2 * i) / 8;
    const radius = i % 2 === 0 ? item.radius : item.radius * 0.52;
    return {
      x: item.x + Math.cos(angle) * radius,
      y: item.y + Math.sin(angle) * radius
    };
  });
}

function makeDebrisPoints(item) {
  return Array.from({ length: 7 }, (_, i) => {
    const angle = item.rotation + (Math.PI * 2 * i) / 7;
    const radius = item.radius * (i % 2 === 0 ? 1 : 0.66);
    return {
      x: item.x + Math.cos(angle) * radius,
      y: item.y + Math.sin(angle) * radius
    };
  });
}

function drawPolygon(points, fillStyle, strokeStyle, lineWidth = 2) {
  const screenPoints = points.map(toScreen);
  ctx.beginPath();
  screenPoints.forEach((point, index) => {
    if (index === 0) ctx.moveTo(point.x, point.y);
    else ctx.lineTo(point.x, point.y);
  });
  ctx.closePath();
  ctx.fillStyle = fillStyle;
  ctx.fill();
  ctx.strokeStyle = strokeStyle;
  ctx.lineWidth = scale(lineWidth);
  ctx.stroke();
}

function drawBackground(geometry) {
  const bounds = canvas.getBoundingClientRect();
  const gradient = ctx.createLinearGradient(0, 0, 0, bounds.height);
  gradient.addColorStop(0, "#111d34");
  gradient.addColorStop(0.58, "#111625");
  gradient.addColorStop(1, "#090b10");
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, bounds.width, bounds.height);

  ctx.fillStyle = "rgba(233, 245, 255, 0.72)";
  geometry.stars.forEach((star) => {
    const point = toScreen(star);
    ctx.beginPath();
    ctx.arc(point.x, point.y, scale(star.size), 0, Math.PI * 2);
    ctx.fill();
  });
}

function drawFallingObject(item) {
  if (item.type === "core") {
    ctx.shadowColor = "#70e7ff";
    ctx.shadowBlur = scale(18);
    drawPolygon(item.points, "#72e6ff", "#e9fbff", 2);
  } else {
    ctx.shadowColor = "#ff4d5f";
    ctx.shadowBlur = scale(12);
    drawPolygon(item.points, "#ff4d5f", "#ffd0d4", 2);
  }
  ctx.shadowBlur = 0;
}

function drawBasket(points) {
  ctx.shadowColor = "#ffd166";
  ctx.shadowBlur = scale(16);
  drawPolygon(points, "#ffd166", "#5d3c00", 4);

  const center = toScreen({ x: game.player.x, y: game.player.y + 4 });
  ctx.fillStyle = "#1b2130";
  ctx.beginPath();
  ctx.arc(center.x, center.y, scale(15), 0, Math.PI * 2);
  ctx.fill();
  ctx.shadowBlur = 0;
}

function drawOverlay() {
  const bounds = canvas.getBoundingClientRect();
  ctx.fillStyle = "rgba(245, 249, 255, 0.9)";
  ctx.font = "700 18px system-ui, sans-serif";
  ctx.fillText("Application -> Geometry -> Rasterization", 18, 32);

  if (!game.running) {
    ctx.fillStyle = "rgba(5, 8, 14, 0.72)";
    ctx.fillRect(0, 0, bounds.width, bounds.height);
    ctx.fillStyle = "#f4f8ff";
    ctx.textAlign = "center";
    ctx.font = "800 42px system-ui, sans-serif";
    ctx.fillText(game.over ? "Game Over" : "Starfall Salvage", bounds.width / 2, bounds.height / 2 - 26);
    ctx.font = "600 18px system-ui, sans-serif";
    ctx.fillText("Catch blue cores. Avoid red debris.", bounds.width / 2, bounds.height / 2 + 16);
    ctx.textAlign = "left";
  }
}

function renderGame() {
  /*
   * RASTERIZATION STAGE:
   * Canvas drawing commands convert the geometry into colored pixels using
   * fills, strokes, gradients, shadows, text, arcs, and polygons.
   */
  const geometry = buildGeometry();
  drawBackground(geometry);
  geometry.falling.forEach(drawFallingObject);
  drawBasket(geometry.basket);
  drawOverlay();
}

let lastFrameTime = performance.now();
function gameLoop(currentTime) {
  const deltaTime = Math.min((currentTime - lastFrameTime) / 1000, 0.033);
  lastFrameTime = currentTime;
  updateGame(deltaTime);
  renderGame();
  requestAnimationFrame(gameLoop);
}

window.addEventListener("keydown", (event) => {
  game.keys.add(event.key);
  if (["ArrowLeft", "ArrowRight", "a", "d"].includes(event.key)) event.preventDefault();
});

window.addEventListener("keyup", (event) => {
  game.keys.delete(event.key);
});

canvas.addEventListener("pointermove", (event) => {
  const rect = canvas.getBoundingClientRect();
  game.pointerX = ((event.clientX - rect.left) / rect.width) * game.width;
});

canvas.addEventListener("pointerleave", () => {
  game.pointerX = null;
});

startButton.addEventListener("click", () => {
  if (game.over) resetGame();
  game.running = !game.running;
  startButton.textContent = game.running ? "Pause" : "Resume";
});

resetButton.addEventListener("click", resetGame);
window.addEventListener("resize", resizeCanvas);

resizeCanvas();
resetGame();
requestAnimationFrame(gameLoop);
