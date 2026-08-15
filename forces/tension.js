/**
 * Calculates string tension force between two points/particles
 * @param {Vector2D} posA - Position of Node A (meters)
 * @param {Vector2D} posB - Position of Node B (meters)
 * @param {Vector2D} velA - Velocity of Node A (m/s)
 * @param {Vector2D} velB - Velocity of Node B (m/s)
 * @param {number} stringLength - Unstretched length L0 (meters)
 * @param {number} stiffness - High stiffness constant for inextensible string feel (e.g. 200 - 500 N/m)
 * @param {number} damping - Damping along the string to stop jitter (e.g. 2.0 - 5.0)
 * @returns {Object} Forces { f1, f2 } acting on Node A and Node B
 */
/**
 * Calculates continuous string tension over a pulley
 */
/**
 * Calculates continuous string tension over a pulley or direct connection
 */
/**
 * Calculates continuous string or pulley-rope tension force with high damping.
 */
// --- physics.js --- (Updated getStringTension with NaN and Zero-Length Protection)

function getStringTension(posA, posB, velA, velB, totalRestLength, stiffness = 2000, damping = 35, pulPos = null) {
  const zeroForce = { f1: new Vector2D(0, 0), f2: new Vector2D(0, 0), tension: 0 };
  
  if (!posA || !posB || isNaN(posA.x) || isNaN(posA.y) || isNaN(posB.x) || isNaN(posB.y)) {
    return zeroForce;
  }

  let currentTotalLength = 0;
  let dirA = { x: 0, y: 0 };
  let dirB = { x: 0, y: 0 };
  let rateOfChange = 0;

  const vA = (velA && !isNaN(velA.x) && !isNaN(velA.y)) ? velA : { x: 0, y: 0 };
  const vB = (velB && !isNaN(velB.x) && !isNaN(velB.y)) ? velB : { x: 0, y: 0 };

  if (pulPos && !isNaN(pulPos.x) && !isNaN(pulPos.y)) {
    const dx1 = pulPos.x - posA.x;
    const dy1 = pulPos.y - posA.y;
    const len1 = Math.hypot(dx1, dy1);
    
    // **CRITICAL SAFEGUARD:** Prevent division by zero if particle overlaps pulley
    if (len1 === 0 || isNaN(len1)) return zeroForce;
    dirA = { x: dx1 / len1, y: dy1 / len1 };

    const dx2 = posB.x - pulPos.x;
    const dy2 = posB.y - pulPos.y;
    const len2 = Math.hypot(dx2, dy2);
    
    if (len2 === 0 || isNaN(len2)) return zeroForce;
    dirB = { x: -dx2 / len2, y: -dy2 / len2 };

    currentTotalLength = len1 + len2;

    const vRel1 = vA.x * dirA.x + vA.y * dirA.y;
    const vRel2 = vB.x * (-dirB.x) + vB.y * (-dirB.y);
    rateOfChange = vRel1 + vRel2;
  } else {
    const dx = posB.x - posA.x;
    const dy = posB.y - posA.y;
    const len = Math.hypot(dx, dy);
    
    if (len === 0 || isNaN(len)) return zeroForce;
    
    dirA = { x: dx / len, y: dy / len };
    dirB = { x: -dirA.x, y: -dirA.y };
    currentTotalLength = len;

    const relVx = vB.x - vA.x;
    const relVy = vB.y - vA.y;
    rateOfChange = relVx * dirA.x + relVy * dirA.y;
  }

  const deltaL = Math.max(0, currentTotalLength - totalRestLength);
  
  // High stiffness + strong damping to absorb jerky momentum changes
  const rawTension = stiffness * deltaL + damping * rateOfChange;
  const tensionMag = Math.max(0, isNaN(rawTension) ? 0 : rawTension);

  const f1 = new Vector2D(dirA.x * tensionMag, dirA.y * tensionMag);
  const f2 = new Vector2D(-dirB.x * tensionMag, -dirB.y * tensionMag);

  if (isNaN(f1.x) || isNaN(f1.y) || isNaN(f2.x) || isNaN(f2.y)) {
    return zeroForce;
  }

  return { f1, f2, tension: tensionMag };
}