// forces/gravity.js

/**
 * Calculates the gravitational force acting on a given body (Particle or Box).
 * F = m * g (dynamically respects the gravity slider)
 * @param {Object} body
 * @returns {Vector2D} Gravity force vector
 */
function getGravityForce(body) {
  if (!body) return new Vector2D(0, 0);
  
  // Read live gravity from the UI slider, falling back to 9.81
  const g = parseFloat(document.getElementById('gravity-slider')?.value ?? 9.81);
  const mass = body.mass || 1;
  
  return new Vector2D(0, -mass * g);
}