/**
 * Calculates Hooke's Law spring force with axis damping (SI Units)
 * Returns force vectors and scalar tension T
 */
function getSpringForce(posA, posB, velA, velB, restLength, k, damping) {
  const dx = posB.x - posA.x;
  const dy = posB.y - posA.y;
  const currentLength = Math.hypot(dx, dy);

  if (currentLength < 0.0001) {
    return { f1: new Vector2D(0, 0), f2: new Vector2D(0, 0), tension: 0 };
  }

  const nx = dx / currentLength;
  const ny = dy / currentLength;

  const deltaL = currentLength - restLength;
  const springForceMag = k * deltaL;

  const relVelX = velB.x - velA.x;
  const relVelY = velB.y - velA.y;
  const dampingForceMag = damping * (relVelX * nx + relVelY * ny);

  const totalForceMag = springForceMag + dampingForceMag;

  const f1 = new Vector2D(nx * totalForceMag, ny * totalForceMag);
  const f2 = new Vector2D(-nx * totalForceMag, -ny * totalForceMag);

  // Tension magnitude (positive when under stretch)
  const tension = Math.max(0, totalForceMag);

  return { f1, f2, tension };
}