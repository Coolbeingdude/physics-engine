// --- tension.js --- Standalone Tension & Cable Dynamics Module

/**
 * Safe Hypotenuse Helper to prevent 0-length or NaN vector dimensions
 * @param {number} dx 
 * @param {number} dy 
 * @returns {number}
 */
function safeHypot(dx, dy) {
  const dist = Math.hypot(dx, dy);
  return (isNaN(dist) || dist === 0) ? 0.0001 : dist;
}

/**
 * Calculates continuous string or pulley-rope tension force with NaN protection and force clamping.
 * 
 * @param {Object} posA - Position of Node A {x, y} (meters)
 * @param {Object} posB - Position of Node B {x, y} (meters)
 * @param {Object} velA - Velocity of Node A {x, y} (m/s)
 * @param {Object} velB - Velocity of Node B {x, y} (m/s)
 * @param {number} restLen - Unstretched length L0 (meters)
 * @param {number} stiffness - Stiffness constant for inextensible feel (e.g. 200 - 800 N/m)
 * @param {number} damping - Damping along the string to stop jitter (e.g. 2.0 - 10.0)
 * @param {Object} [pulPos] - Optional position of Pulley {x, y}
 * @returns {{ f1: {x: number, y: number}, f2: {x: number, y: number} }} Forces acting on Node A and Node B
 */
function getStringTension(posA, posB, velA, velB, restLen, stiffness, damping, pulPos) {
  let d1x, d1y, len1, d2x, d2y, len2, totalLen;

  if (pulPos) {
    d1x = pulPos.x - posA.x;
    d1y = pulPos.y - posA.y;
    len1 = safeHypot(d1x, d1y);

    d2x = posB.x - pulPos.x;
    d2y = posB.y - pulPos.y;
    len2 = safeHypot(d2x, d2y);

    totalLen = len1 + len2;
  } else {
    d1x = posB.x - posA.x;
    d1y = posB.y - posA.y;
    totalLen = safeHypot(d1x, d1y);
  }

  // Slack condition: no force if cable length is less than or equal to rest length
  if (totalLen <= restLen) {
    return { f1: { x: 0, y: 0 }, f2: { x: 0, y: 0 } };
  }

  // Cap max delta stretch (2.0 meters max) and force magnitude (5000 N) to prevent exponential explosion
  const delta = Math.min(totalLen - restLen, 2.0); 
  const forceMag = Math.min(stiffness * delta, 5000);

  if (pulPos) {
    const n1x = d1x / len1;
    const n1y = d1y / len1;
    const n2x = d2x / len2;
    const n2y = d2y / len2;

    return {
      f1: { x: n1x * forceMag - velA.x * damping, y: n1y * forceMag - velA.y * damping },
      f2: { x: -n2x * forceMag - velB.x * damping, y: -n2y * forceMag - velB.y * damping }
    };
  } else {
    const nx = d1x / totalLen;
    const ny = d1y / totalLen;

    return {
      f1: { x: nx * forceMag - velA.x * damping, y: ny * forceMag - velA.y * damping },
      f2: { x: -nx * forceMag - velB.x * damping, y: -ny * forceMag - velB.y * damping }
    };
  }
}

// Module export support (Node.js / ES6 / Browser global fallback)
if (typeof module !== 'undefined' && module.exports) {
  module.exports = { getStringTension, safeHypot };
}