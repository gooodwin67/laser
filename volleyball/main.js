import { activateHostControl, activateLaserControl, hostBlocksLaserInput, isLocalLaserLab, onHostGamePause } from '../laser-ui.js?local=1';
import '../hit-marker.js?v=2';
import { advanceBall, ballRadius, court, serveBall, strikeBall } from './physics.js';

const canvas = document.querySelector('canvas');
const context = canvas.getContext('2d');
const menu = document.getElementById('menu');
const message = document.getElementById('message');
const result = document.getElementById('result');
const startButton = document.getElementById('start');
const pauseButton = document.getElementById('pause');
const marker = document.getElementById('laserDot');
const scoreLeft = document.getElementById('score-left');
const scoreRight = document.getElementById('score-right');
const embedded = window.parent !== window;
const targetScore = 7;
const step = 1 / 120;
const midpoint = court.width / 2;
const view = { x: 0, y: 0, scale: 1 };
let score = { left: 0, right: 0 };
let servingSide = -1;
let ball = serveBall(servingSide);
let active = false;
let paused = false;
let rallyBreak = 0;
let previousFrame = performance.now();
let accumulatedTime = 0;
let markerTimer;
let pixelRatio = 1;

pauseButton.hidden = embedded;
document.getElementById('exit').addEventListener('click', event => {
  if (!embedded) return;
  event.preventDefault();
  window.parent.postMessage({ type: 'laser-game-exit' }, location.origin);
});

function resize() {
  const { width, height } = canvas.getBoundingClientRect();
  pixelRatio = Math.min(devicePixelRatio || 1, 2);
  canvas.width = Math.round(width * pixelRatio);
  canvas.height = Math.round(height * pixelRatio);
  const top = height >= 320 ? 52 : 28;
  const bottom = height >= 320 ? 40 : 24;
  view.scale = Math.min(width / court.width, Math.max(1, height - top - bottom) / court.height);
  view.x = (width - court.width * view.scale) / 2;
  view.y = top + (height - top - bottom - court.height * view.scale) / 2;
}

function updateScore() {
  scoreLeft.textContent = score.left;
  scoreRight.textContent = score.right;
}

function startServe() {
  ball = serveBall(servingSide);
  message.textContent = servingSide < 0 ? 'Подача слева · попадите в мяч' : 'Подача справа · попадите в мяч';
}

startButton.addEventListener('click', () => {
  score = { left: 0, right: 0 };
  servingSide = -1;
  rallyBreak = 0;
  accumulatedTime = 0;
  active = true;
  pauseButton.disabled = false;
  marker.hidden = true;
  menu.hidden = true;
  updateScore();
  startServe();
});

function setPaused(value) {
  paused = value;
  accumulatedTime = 0;
  marker.hidden = true;
  pauseButton.textContent = paused ? 'Продолжить' : 'Пауза';
}

pauseButton.addEventListener('click', () => setPaused(!paused));
onHostGamePause(setPaused);
document.addEventListener('keydown', event => {
  if (event.key !== 'Escape' || event.repeat) return;
  if (embedded) window.parent.postMessage({ type: 'laser-game-pause-request' }, location.origin);
  else if (active) setPaused(!paused);
});

function showHitMarker(clientX, clientY) {
  marker.style.left = `${clientX}px`;
  marker.style.top = `${clientY}px`;
  marker.hidden = false;
  clearTimeout(markerTimer);
  markerTimer = setTimeout(() => { marker.hidden = true; }, 500);
}

function shoot(clientX, clientY) {
  if (!active || paused || rallyBreak > 0) return;
  const x = (clientX - view.x) / view.scale;
  const y = (clientY - view.y) / view.scale;
  if (x < 0 || x > court.width || y < 0 || y > court.floor) return;
  if (strikeBall(ball, x, y)) message.textContent = 'Перебросьте мяч через сетку';
}

canvas.addEventListener('pointerdown', event => {
  if (event.button !== 0 || paused) return;
  showHitMarker(event.clientX, event.clientY);
  shoot(event.clientX, event.clientY);
});

function receiveShot(shot) {
  if (shot?.type !== 'shot' || hostBlocksLaserInput()) return;
  const { x, y } = shot;
  if (!Number.isFinite(x) || !Number.isFinite(y) || x < 0 || x > 1 || y < 0 || y > 1) return;
  const clientX = x * document.documentElement.clientWidth;
  const clientY = y * document.documentElement.clientHeight;
  if (!embedded || !shot.previewOnHost) showHitMarker(clientX, clientY);
  const activate = shot.activateControls !== false;
  if (activateHostControl(x, y, activate) || activateLaserControl(x, y, document, activate)) return;
  shoot(clientX, clientY);
}

const detector = new BroadcastChannel('laser-lab-shots-v1');
detector.addEventListener('message', ({ data }) => {
  if (data?.source === 'web') receiveShot(data);
});
let socket;
let reconnect;
function reconnectNativeDetector() {
  reconnect = setTimeout(connectNativeDetector, 2500);
}
function connectNativeDetector() {
  try { socket = new WebSocket('ws://127.0.0.1:8765'); } catch { return; }
  socket.addEventListener('message', ({ data }) => {
    try { receiveShot(JSON.parse(data)); } catch {}
  });
  socket.addEventListener('close', reconnectNativeDetector);
}
if (isLocalLaserLab()) connectNativeDetector();
window.addEventListener('pagehide', () => {
  detector.close();
  clearTimeout(reconnect);
  socket?.removeEventListener('close', reconnectNativeDetector);
  socket?.close();
});

function awardPoint(winner) {
  const leftWon = winner < 0;
  const side = leftWon ? 'слева' : 'справа';
  const playerScore = leftWon ? ++score.left : ++score.right;
  updateScore();
  if (playerScore === targetScore) {
    active = false;
    pauseButton.disabled = true;
    menu.hidden = false;
    result.textContent = `Победил игрок ${side}. Счёт ${score.left} : ${score.right}.`;
    startButton.textContent = 'Сыграть ещё';
    message.textContent = '';
    return;
  }
  message.textContent = `Очко игроку ${side}`;
  servingSide *= -1;
  rallyBreak = 1.15;
}

function drawCourt() {
  context.fillStyle = '#101e2b';
  context.fillRect(0, 0, court.width, court.floor);
  context.fillStyle = '#132933';
  context.fillRect(0, 0, midpoint, court.floor);
  context.fillStyle = '#2c242a';
  context.fillRect(midpoint, 0, midpoint, court.floor);
  context.strokeStyle = '#ffffff10';
  context.lineWidth = 1;
  context.beginPath();
  for (let x = 50; x < court.width; x += 50) {
    context.moveTo(x, 0);
    context.lineTo(x, court.floor);
  }
  for (let y = 50; y < court.floor; y += 50) {
    context.moveTo(0, y);
    context.lineTo(court.width, y);
  }
  context.stroke();
  context.fillStyle = '#20505c';
  context.fillRect(0, court.floor, midpoint, court.height - court.floor);
  context.fillStyle = '#62463a';
  context.fillRect(midpoint, court.floor, midpoint, court.height - court.floor);
  context.fillStyle = '#74d6e0';
  context.fillRect(0, court.floor, midpoint, 3);
  context.fillStyle = '#f4af81';
  context.fillRect(midpoint, court.floor, midpoint, 3);
  context.strokeStyle = '#c1d9e160';
  context.strokeRect(.5, .5, court.width - 1, court.height - 1);
}

function drawNet() {
  const height = court.floor - court.netTop;
  context.fillStyle = '#7f9ca744';
  context.fillRect(midpoint - 22, court.netTop, 44, height);
  context.strokeStyle = '#a4bfcb87';
  context.lineWidth = 1;
  context.beginPath();
  for (let x = midpoint - 22; x <= midpoint + 22; x += 11) {
    context.moveTo(x, court.netTop);
    context.lineTo(x, court.floor);
  }
  for (let y = court.netTop + 12; y <= court.floor; y += 12) {
    context.moveTo(midpoint - 22, y);
    context.lineTo(midpoint + 22, y);
  }
  context.stroke();
  context.fillStyle = '#afc4ce';
  context.fillRect(midpoint - court.netHalfWidth, court.netTop, court.netHalfWidth * 2, height);
  context.fillStyle = '#e0edf3';
  context.fillRect(midpoint - 22, court.netTop, 44, 4);
}

function drawBall() {
  context.save();
  context.translate(ball.x, ball.y);
  const ballPaint = context.createRadialGradient(-7, -9, 2, 0, 0, ballRadius);
  ballPaint.addColorStop(0, '#fff6db');
  ballPaint.addColorStop(.63, '#edcc82');
  ballPaint.addColorStop(1, '#b67839');
  context.beginPath();
  context.arc(0, 0, ballRadius, 0, Math.PI * 2);
  context.fillStyle = ballPaint;
  context.fill();
  context.clip();
  context.strokeStyle = '#775123';
  context.lineWidth = 2;
  context.beginPath();
  context.moveTo(0, -ballRadius);
  context.bezierCurveTo(-15, -12, -9, 6, 18, 19);
  context.moveTo(-ballRadius, 2);
  context.bezierCurveTo(-9, -5, 6, -7, ballRadius, 0);
  context.stroke();
  context.restore();
}

function frame(now) {
  const elapsed = Math.min(.05, (now - previousFrame) / 1000);
  previousFrame = now;
  if (active && !paused) {
    if (rallyBreak > 0) {
      rallyBreak = Math.max(0, rallyBreak - elapsed);
      if (rallyBreak === 0) startServe();
    } else {
      accumulatedTime += elapsed;
      while (accumulatedTime >= step) {
        accumulatedTime -= step;
        const winner = advanceBall(ball, step);
        if (winner !== null) {
          accumulatedTime = 0;
          awardPoint(winner);
          break;
        }
      }
    }
  }
  context.setTransform(1, 0, 0, 1, 0, 0);
  context.clearRect(0, 0, canvas.width, canvas.height);
  const scale = view.scale * pixelRatio;
  context.setTransform(scale, 0, 0, scale, view.x * pixelRatio, view.y * pixelRatio);
  drawCourt();
  drawNet();
  drawBall();
  requestAnimationFrame(frame);
}

window.addEventListener('resize', resize);
resize();
requestAnimationFrame(frame);
