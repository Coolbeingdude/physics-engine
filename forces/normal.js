// forces/normal.js

/**
 * Calculates the Normal Force when a body is touching a horizontal floor.
 * Works for both Particles (which have `.radius`) and Boxes (which have
 * `.height` instead) — previously this only ever read `.radius`, so for
 * a Box that was `undefined`, `bottomEdge` came out `NaN`, and the floor
 * contact check silently failed for every box.
 * @param {Particle|Box} body
 * @param {number} surfaceY - The Y position of the floor
 * @returns {Vector2D} Normal force vector (pushing up)
 */
function getNormalForce(obj, groundY) {
  if (!obj || !obj.pos) return new Vector2D(0, 0);

  let bottomY = obj.pos.y;

  if (obj.isBox) {
    // Account for box rotation angle theta when calculating lowest vertex
    const angle = obj.angle || 0;
    const halfW = (obj.width || 0.4) / 2;
    const halfH = (obj.height || 0.4) / 2;
    
    // Projected half-height of a rotated bounding box
    const rotatedHalfH = Math.abs(halfW * Math.sin(angle)) + Math.abs(halfH * Math.cos(angle));
    bottomY += rotatedHalfH;
  } else {
    // Circle radius
    const r = obj.radius || 0.2;
    bottomY += r;
  }

  // 0.05m tolerance threshold to detect resting contact cleanly
  if (bottomY >= groundY - 0.05) {
    const g = parseFloat(document.getElementById('gravity-slider')?.value ?? 9.81);
    const mass = obj.mass || 1;
    return new Vector2D(0, -mass * g);
  }

  return new Vector2D(0, 0);
}

// 2. Compute normal vector between two colliding circles/boxes
function getCollisionNormal(posA, posB) {
  const dx = posB.x - posA.x;
  const dy = posB.y - posA.y;
  const dist = Math.sqrt(dx * dx + dy * dy);
  
  if (dist === 0) return { x: 1, y: 0 }; // Default fallback if overlapping dead-center
  return { x: dx / dist, y: dy / dist };
}