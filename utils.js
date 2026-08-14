// utils.js

// Helper to create 2D vector safely
function createVec(x, y) {
  return typeof Vector2D === 'function' ? new Vector2D(x, y) : { x, y };
}

const getDistance = (p1, p2) =>
  Math.hypot(
    (p1.x ?? p1.pos?.x ?? 0) - (p2.x ?? p2.pos?.x ?? 0),
    (p1.y ?? p1.pos?.y ?? 0) - (p2.y ?? p2.pos?.y ?? 0)
  );

function isPointNearLine(p, a, b, maxDist) {
  const ax = a.x ?? a.pos?.x ?? 0, ay = a.y ?? a.pos?.y ?? 0;
  const bx = b.x ?? b.pos?.x ?? 0, by = b.y ?? b.pos?.y ?? 0;
  const dx = bx - ax, dy = by - ay, lenSq = dx * dx + dy * dy;
  if (!lenSq) return false;
  const t = Math.max(0, Math.min(1, ((p.x - ax) * dx + (p.y - ay) * dy) / lenSq));
  return Math.hypot(p.x - (ax + t * dx), p.y - (ay + t * dy)) <= maxDist;
}

const getControlNodePos = (node) => node?.pos || (typeof node?.x === 'number' ? node : null);

function hitTest(mousePos, item, type, threshold = 0.4) {
  if (!item) return false;
  const pos = getControlNodePos(item);
  if (!pos) return false;

  if (type === 'box') {
    return (
      Math.abs(mousePos.x - pos.x) <= (item.width || 0.8) / 2 &&
      Math.abs(mousePos.y - pos.y) <= (item.height || 0.5) / 2
    );
  }
  if (type === 'particle' || type === 'pulley') {
    return getDistance(mousePos, pos) <= Math.max(item.radius || 0, threshold);
  }
  if (type === 'spring' || type === 'string') {
    const posA = getControlNodePos(item.nodeA);
    const posB = getControlNodePos(item.nodeB);
    return posA && posB ? isPointNearLine(mousePos, posA, posB, threshold) : false;
  }
  return false;
}