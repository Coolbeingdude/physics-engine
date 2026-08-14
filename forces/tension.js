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
function getStringTension(posA, posB, velA, velB, totalRestLength, stiffness = 500, damping = 5.0, pulPos = null) {
  let currentTotalLength = 0;
  let dirA = { x: 0, y: 0 };
  let dirB = { x: 0, y: 0 };

  if (pulPos) {
    // Segment 1: Body A -> Pulley
    const dx1 = pulPos.x - posA.x;
    const dy1 = pulPos.y - posA.y;
    const len1 = Math.hypot(dx1, dy1) || 0.0001;
    dirA = { x: dx1 / len1, y: dy1 / len1 };

    // Segment 2: Pulley -> Body B
    const dx2 = posB.x - pulPos.x;
    const dy2 = posB.y - pulPos.y;
    const len2 = Math.hypot(dx2, dy2) || 0.0001;
    dirB = { x: -dx2 / len2, y: -dy2 / len2 };

    currentTotalLength = len1 + len2;
  } else {
    // Direct String: Body A -> Body B
    const dx = posB.x - posA.x;
    const dy = posB.y - posA.y;
    const len = Math.hypot(dx, dy) || 0.0001;
    
    dirA = { x: dx / len, y: dy / len };
    dirB = { x: -dirA.x, y: -dirA.y };
    currentTotalLength = len;
  }

  // Delta L: String only pulls when stretched beyond total rest length
  const deltaL = Math.max(0, currentTotalLength - totalRestLength);

  // Velocity projection along string axes
  const relVelA = (velA?.x || 0) * dirA.x + (velA?.y || 0) * dirA.y;
  const relVelB = (velB?.x || 0) * dirB.x + (velB?.y || 0) * dirB.y;
  const dampingMag = damping * (relVelA + relVelB);

  // Scalar tension magnitude
  const tensionMag = Math.max(0, stiffness * deltaL + dampingMag);

  const f1 = new Vector2D(dirA.x * tensionMag, dirA.y * tensionMag);
  const f2 = new Vector2D(dirB.x * tensionMag, dirB.y * tensionMag);

  return { f1, f2, tension: tensionMag };
}
