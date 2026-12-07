export const court = {
  width: 1000,
  height: 620,
  floor: 550,
  netTop: 347,
  netHalfWidth: 5,
};

const gravity = 370;
const restitution = .74;
export const ballRadius = 23;
const midpoint = court.width / 2;

export function serveBall(side) {
  return { x: midpoint + side * 245, y: 390, vx: 0, vy: 0, serving: true };
}

export function strikeBall(ball, x, y) {
  const dx = x - ball.x;
  const dy = y - ball.y;
  if (Math.hypot(dx, dy) > ballRadius + 9) return false;
  const direction = ball.x < midpoint ? 1 : -1;
  ball.vx = direction * (485 - direction * dx * 3);
  ball.vy = -330 - dy * 4.5;
  ball.serving = false;
  return true;
}

// Returns the side that won the rally once the ball touches the court.
export function advanceBall(ball, dt) {
  if (ball.serving) return null;
  ball.vy += gravity * dt;
  ball.x += ball.vx * dt;
  ball.y += ball.vy * dt;

  if (ball.x < ballRadius || ball.x > court.width - ballRadius) {
    ball.x = Math.min(court.width - ballRadius, Math.max(ballRadius, ball.x));
    ball.vx *= -restitution;
  }
  if (ball.y < ballRadius) {
    ball.y = ballRadius;
    ball.vy = Math.abs(ball.vy) * restitution;
  }

  const netY = Math.max(court.netTop, Math.min(court.floor, ball.y));
  const dx = ball.x - midpoint;
  const dy = ball.y - netY;
  const distance = Math.hypot(dx, dy);
  const clearance = ballRadius + court.netHalfWidth;
  if (distance < clearance) {
    const nx = distance ? dx / distance : -Math.sign(ball.vx || 1);
    const ny = distance ? dy / distance : 0;
    ball.x = midpoint + nx * clearance;
    ball.y = netY + ny * clearance;
    const normalSpeed = ball.vx * nx + ball.vy * ny;
    if (normalSpeed < 0) {
      ball.vx -= (1 + restitution) * normalSpeed * nx;
      ball.vy -= (1 + restitution) * normalSpeed * ny;
    }
  }

  if (ball.y + ballRadius >= court.floor) {
    ball.y = court.floor - ballRadius;
    return ball.x < midpoint ? 1 : -1;
  }
  return null;
}
