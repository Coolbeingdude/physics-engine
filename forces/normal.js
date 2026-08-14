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
function getNormalForce(body, floorY) {
  const halfH = body.height ? body.height / 2 : (body.radius || 0.2);
  if (body.pos.y + halfH >= floorY) {
    const mass = body.mass || 1;
    const gravity = 9.81;
    return new Vector2D(0, -mass * gravity);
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