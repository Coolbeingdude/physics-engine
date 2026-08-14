// Acceleration due to gravity (downwards on the Y-axis)
// Standard Earth gravity is ~9.8 m/s^2
const GRAVITY_ACCELERATION = new Vector2D(0, 9.8);

/**
 * Calculates the gravitational force acting on a given particle.
 * F = m * g
 */
function getGravityForce(particle) {
  return new Vector2D(
    GRAVITY_ACCELERATION.x * particle.mass,
    GRAVITY_ACCELERATION.y * particle.mass
  );
}