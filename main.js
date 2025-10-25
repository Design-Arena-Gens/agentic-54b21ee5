const canvas = document.getElementById("game-canvas");
const ctx = canvas.getContext("2d");

const startScreen = document.getElementById("start-screen");
const gameOver = document.getElementById("game-over");
const finalScoreEl = document.getElementById("final-score");
const scoreEl = document.getElementById("score");
const highScoreEl = document.getElementById("high-score");
const speedEl = document.getElementById("speed");
const startBtn = document.getElementById("start-btn");
const restartBtn = document.getElementById("restart-btn");

const LANES = [0.2, 0.5, 0.8];
const PLAYER_WIDTH = 50;
const PLAYER_HEIGHT = 70;
const GROUND_Y = canvas.height - 60;
const GRAVITY = 0.7;
const JUMP_FORCE = -14;
const SAFE_ZONE = 120;

let lastTimestamp = 0;
let obstacleTimer = 0;
let score = 0;
let highScore = Number(localStorage.getItem("temple-run-high-score")) || 0;
let speed = 4;
let state = "ready";

class Player {
  constructor() {
    this.reset();
  }

  reset() {
    this.laneIndex = 1;
    this.x = this.laneToX(this.laneIndex);
    this.y = GROUND_Y;
    this.vy = 0;
    this.isJumping = false;
    this.slideTimer = 0;
  }

  laneToX(index) {
    return LANES[index] * canvas.width - PLAYER_WIDTH / 2;
  }

  move(dir) {
    this.laneIndex = Math.max(0, Math.min(LANES.length - 1, this.laneIndex + dir));
  }

  jump() {
    if (this.slideTimer > 0) return;
    if (!this.isJumping) {
      this.isJumping = true;
      this.vy = JUMP_FORCE;
    }
  }

  slide() {
    if (!this.isJumping) {
      this.slideTimer = 15;
    }
  }

  update(dt) {
    this.x += (this.laneToX(this.laneIndex) - this.x) * Math.min(1, dt * 12);

    if (this.slideTimer > 0) {
      this.slideTimer -= 1;
    }

    if (this.isJumping) {
      this.vy += GRAVITY;
      this.y += this.vy;
      if (this.y >= GROUND_Y) {
        this.y = GROUND_Y;
        this.vy = 0;
        this.isJumping = false;
      }
    }
  }

  draw() {
    const height = this.slideTimer > 0 ? PLAYER_HEIGHT * 0.5 : PLAYER_HEIGHT;
    const yOffset = this.slideTimer > 0 ? PLAYER_HEIGHT * 0.5 : 0;

    ctx.save();
    ctx.translate(this.x + PLAYER_WIDTH / 2, this.y + PLAYER_HEIGHT / 2);
    ctx.scale(1, this.isJumping ? 1.05 : 1);
    ctx.translate(-PLAYER_WIDTH / 2, -height / 2 - yOffset);

    const gradient = ctx.createLinearGradient(0, 0, PLAYER_WIDTH, height);
    gradient.addColorStop(0, "#facc15");
    gradient.addColorStop(1, "#f97316");
    ctx.fillStyle = gradient;

    ctx.beginPath();
    ctx.moveTo(PLAYER_WIDTH / 2, 0);
    ctx.lineTo(PLAYER_WIDTH, height * 0.35);
    ctx.lineTo(PLAYER_WIDTH * 0.8, height);
    ctx.lineTo(PLAYER_WIDTH * 0.2, height);
    ctx.lineTo(0, height * 0.35);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = "rgba(0,0,0,0.15)";
    ctx.fillRect(PLAYER_WIDTH * 0.25, height * 0.3, PLAYER_WIDTH * 0.5, height * 0.4);
    ctx.restore();
  }

  getBounds() {
    const height = this.slideTimer > 0 ? PLAYER_HEIGHT * 0.5 : PLAYER_HEIGHT;
    return {
      x: this.x + 12,
      y: this.y + (PLAYER_HEIGHT - height),
      width: PLAYER_WIDTH - 24,
      height: height,
    };
  }
}

class Obstacle {
  constructor(lane, type, offset = 0) {
    this.laneIndex = lane;
    this.type = type;
    this.y = -offset;
    this.width = type === "wall" ? 60 : 70;
    this.height = type === "pit" ? 30 : 60;
  }

  update(dt, currentSpeed) {
    this.y += currentSpeed * dt * 60;
  }

  draw() {
    const x = LANES[this.laneIndex] * canvas.width - this.width / 2;
    if (this.type === "pit") {
      const gradient = ctx.createLinearGradient(0, this.y, 0, this.y + this.height);
      gradient.addColorStop(0, "#082f49");
      gradient.addColorStop(1, "#020617");
      ctx.fillStyle = gradient;
      ctx.fillRect(x, this.y, this.width, this.height);
      ctx.strokeStyle = "rgba(148, 163, 184, 0.2)";
      ctx.lineWidth = 2;
      ctx.strokeRect(x - 4, this.y - 4, this.width + 8, this.height + 8);
    } else if (this.type === "wall") {
      ctx.fillStyle = "#b45309";
      ctx.fillRect(x, this.y, this.width, this.height);
      ctx.fillStyle = "rgba(0,0,0,0.2)";
      ctx.fillRect(x, this.y + this.height * 0.65, this.width, this.height * 0.35);
    } else {
      // spike
      const baseY = this.y + this.height;
      ctx.fillStyle = "#f97316";
      ctx.beginPath();
      ctx.moveTo(x, baseY);
      ctx.lineTo(x + this.width / 2, this.y);
      ctx.lineTo(x + this.width, baseY);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = "rgba(0,0,0,0.2)";
      ctx.lineWidth = 2;
      ctx.stroke();
    }
  }

  getBounds() {
    const x = LANES[this.laneIndex] * canvas.width - this.width / 2;
    if (this.type === "pit") {
      return { x, y: this.y, width: this.width, height: this.height * 0.5 };
    }
    return { x, y: this.y, width: this.width, height: this.height };
  }
}

const player = new Player();
let obstacles = [];

function resetGame() {
  obstacles = [];
  score = 0;
  speed = 4;
  obstacleTimer = 0;
  lastTimestamp = performance.now();
  player.reset();
  updateUI();
}

function spawnObstacle() {
  const lane = Math.floor(Math.random() * LANES.length);
  const typeRoll = Math.random();
  let type = "rock";
  if (typeRoll > 0.7) type = "spike";
  if (typeRoll > 0.9) type = "wall";
  if (typeRoll < 0.15) type = "pit";

  obstacles.push(new Obstacle(lane, type, 0));

  if (Math.random() < 0.25) {
    const otherLane = (lane + (Math.random() > 0.5 ? 1 : -1) + LANES.length) % LANES.length;
    obstacles.push(new Obstacle(otherLane, "rock", 130));
  }
}

function detectCollision(a, b) {
  return (
    a.x < b.x + b.width &&
    a.x + a.width > b.x &&
    a.y < b.y + b.height &&
    a.y + a.height > b.y
  );
}

function drawTrack() {
  const gradient = ctx.createLinearGradient(0, 0, 0, canvas.height);
  gradient.addColorStop(0, "rgba(8, 47, 73, 0.8)");
  gradient.addColorStop(1, "rgba(15, 23, 42, 0.95)");
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.strokeStyle = "rgba(248, 250, 252, 0.08)";
  ctx.lineWidth = 12;
  ctx.setLineDash([30, 40]);
  ctx.beginPath();
  for (const lane of LANES) {
    const x = lane * canvas.width;
    ctx.moveTo(x, 0);
    ctx.lineTo(x, canvas.height);
  }
  ctx.stroke();
  ctx.setLineDash([]);

  const depthGradient = ctx.createLinearGradient(0, SAFE_ZONE, 0, canvas.height);
  depthGradient.addColorStop(0, "rgba(17, 24, 39, 0)");
  depthGradient.addColorStop(1, "rgba(15, 23, 42, 0.8)");
  ctx.fillStyle = depthGradient;
  ctx.fillRect(0, SAFE_ZONE, canvas.width, canvas.height - SAFE_ZONE);
}

function drawScore() {
  ctx.fillStyle = "rgba(255, 255, 255, 0.09)";
  ctx.fillRect(0, 0, canvas.width, 70);
  ctx.fillStyle = "#fbbf24";
  ctx.font = "bold 26px 'Segoe UI'";
  ctx.fillText(`Score ${score}`, 18, 40);
}

function updateUI() {
  scoreEl.textContent = Math.floor(score);
  highScoreEl.textContent = Math.floor(highScore);
  speedEl.textContent = `${speed.toFixed(1)}x`;
}

function setState(nextState) {
  state = nextState;
  if (state === "running") {
    startScreen.classList.add("hidden");
    gameOver.classList.add("hidden");
  } else if (state === "ready") {
    startScreen.classList.remove("hidden");
    gameOver.classList.add("hidden");
  } else if (state === "over") {
    finalScoreEl.textContent = Math.floor(score);
    gameOver.classList.remove("hidden");
  }
}

function gameLoop(timestamp) {
  const dt = Math.min(0.06, (timestamp - lastTimestamp) / 1000);
  lastTimestamp = timestamp;

  if (state === "running") {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    drawTrack();

    obstacleTimer -= dt;
    if (obstacleTimer <= 0) {
      spawnObstacle();
      const interval = Math.max(0.55, 1.4 - speed * 0.1);
      obstacleTimer = interval;
    }

    for (const obstacle of obstacles) {
      obstacle.update(dt, speed);
      obstacle.draw();
    }

    obstacles = obstacles.filter((ob) => ob.y < canvas.height + 80);

    player.update(dt);
    player.draw();

    for (const obstacle of obstacles) {
      const obstacleBounds = obstacle.getBounds();
      const playerBounds = player.getBounds();
      if (
        obstacle.type === "pit" &&
        obstacleBounds.y + obstacleBounds.height > playerBounds.y + playerBounds.height * 0.85 &&
        playerBounds.x + playerBounds.width > obstacleBounds.x &&
        playerBounds.x < obstacleBounds.x + obstacleBounds.width &&
        !player.isJumping
      ) {
        setState("over");
      } else if (detectCollision(playerBounds, obstacleBounds)) {
        if (obstacle.type === "pit" && player.isJumping) continue;
        if (player.slideTimer > 0 && obstacle.type === "wall") continue;
        setState("over");
      }
      if (state === "over") break;
    }

    if (state === "running") {
      score += dt * 150;
      speed += dt * 0.2;
      if (score > highScore) {
        highScore = score;
        localStorage.setItem("temple-run-high-score", Math.floor(highScore));
      }
      updateUI();
      drawScore();
    }
  } else {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    drawTrack();
    player.draw();
  }

  requestAnimationFrame(gameLoop);
}

function handleKeydown(event) {
  if (state === "ready" && (event.code === "Space" || event.code === "Enter")) {
    resetGame();
    setState("running");
    return;
  }
  if (state !== "running") return;

  switch (event.code) {
    case "ArrowLeft":
    case "KeyA":
      player.move(-1);
      break;
    case "ArrowRight":
    case "KeyD":
      player.move(1);
      break;
    case "ArrowUp":
    case "Space":
    case "KeyW":
      player.jump();
      break;
    case "ArrowDown":
    case "KeyS":
      player.slide();
      break;
    default:
      break;
  }
}

startBtn.addEventListener("click", () => {
  resetGame();
  setState("running");
});

restartBtn.addEventListener("click", () => {
  resetGame();
  setState("running");
});

window.addEventListener("keydown", handleKeydown);

updateUI();
requestAnimationFrame((timestamp) => {
  lastTimestamp = timestamp;
  gameLoop(timestamp);
});
