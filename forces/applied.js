// External applied force state
const appliedForceVector = new Vector2D(0, 0);

/**
 * Sets the direction and magnitude of the applied force
 * @param {number} x - Horizontal force (+ for right, - for left)
 * @param {number} y - Vertical force (+ for down, - for up)
 */
function setAppliedForce(x, y) {
  appliedForceVector.x = x;
  appliedForceVector.y = y;
}

/**
 * Returns the active applied force vector
 * @returns {Vector2D}
 */
function getAppliedForce() {
  return new Vector2D(appliedForceVector.x, appliedForceVector.y);
}

function applyAppliedForceToBody(bodyOrBodies) {
  const bodies = Array.isArray(bodyOrBodies) ? bodyOrBodies : [bodyOrBodies];
  for (const body of bodies) {
    if (!body || body.isAnchored || body.isDragging || !body.force) continue;
    body.force.x += appliedForceVector.x;
    body.force.y += appliedForceVector.y;
  }
}