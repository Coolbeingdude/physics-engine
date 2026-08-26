// forces/wind.js - Global Wind & External Forces System

// Global wind state
const windState = {
  x: 0,
  y: 0,
  enabled: true,
  magnitude: 0,
  airResistance: 0.08,
  viscosity: 0
};

/**
 * Set the wind force vector
 * @param {number} x - Horizontal wind force (m/s²)
 * @param {number} y - Vertical wind force (m/s²)
 */
function setWindForce(x, y) {
  windState.x = x;
  windState.y = y;
  windState.magnitude = Math.hypot(x, y);
}

/**
 * Set wind by direction and magnitude
 * @param {number} angle - Direction in radians (0 = right, PI/2 = down)
 * @param {number} magnitude - Force magnitude in m/s²
 */
function setWindByAngle(angle, magnitude) {
  windState.x = Math.cos(angle) * magnitude;
  windState.y = Math.sin(angle) * magnitude;
  windState.magnitude = magnitude;
}

/**
 * Toggle wind on/off
 * @param {boolean} enabled 
 */
function setWindEnabled(enabled) {
  windState.enabled = enabled;
}

function setAirResistance(value) {
  windState.airResistance = Math.max(0, Number(value) || 0);
}

function setFluidViscosity(value) {
  windState.viscosity = Math.max(0, Number(value) || 0);
}

/**
 * Get current wind vector
 * @returns {{x: number, y: number, magnitude: number}}
 */
function getWindForce() {
  return windState.enabled 
    ? { x: windState.x, y: windState.y, magnitude: windState.magnitude }
    : { x: 0, y: 0, magnitude: 0 };
}

/**
 * Apply wind force to an object (affected by surface area/drag coefficient)
 * @param {Object} body - Physics body (particle or box)
 * @param {number} dragCoefficient - How affected by wind (default 1.0)
 * @returns {Object} Force vector applied
 */
function applyWindToBody(body, dragCoefficient = 1.0) {
  if (!body || !windState.enabled) return { x: 0, y: 0 };

  const wind = getWindForce();
  
  // Calculate surface area relative to object size
  let surfaceArea = 1.0;
  if (body.radius) {
    // Particle: area = πr² normalized
    surfaceArea = Math.max(0.5, Math.PI * body.radius * body.radius * 2.0);
  } else if (body.width && body.height) {
    // Box: area = width * height normalized
    surfaceArea = Math.max(0.5, body.width * body.height * 1.5);
  }
  
  // Apply wind with much higher effective force (no hard cap)
  const effectiveForce = surfaceArea * dragCoefficient * 2.5; // Increased multiplier for noticeable effect
  
  return {
    x: wind.x * effectiveForce,
    y: wind.y * effectiveForce
  };
}

/**
 * Apply wind to all bodies in a collection
 * @param {Array} bodies - Array of particles/boxes
 * @param {number} dragCoefficient - Default drag coefficient
 */
function applyWindToAll(bodies, dragCoefficient = 1.0) {
  if (!Array.isArray(bodies) || !windState.enabled) return;
  
  for (let body of bodies) {
    if (!body || body.isAnchored || body.isDragging) continue;
    
    const windForce = applyWindToBody(body, dragCoefficient);
    if (body.force) {
      body.force.x += windForce.x;
      body.force.y += windForce.y;
    }
  }
}

function applyResistanceToBody(body) {
  if (!body || body.isAnchored || body.isDragging || !body.force || !body.vel) {
    return;
  }

  const speed = Math.hypot(body.vel.x, body.vel.y);
  if (speed === 0) return;

  let area = 1;
  if (body.radius) {
    area = Math.max(0.5, Math.PI * body.radius * body.radius * 2);
  } else if (body.width && body.height) {
    area = Math.max(0.5, body.width * body.height);
  }

  // Air drag grows with speed squared; viscosity remains proportional to speed.
  const airDrag = windState.airResistance * area * speed;
  const fluidDrag = windState.viscosity * speed;
  const drag = (airDrag + fluidDrag) / speed;

  body.force.x -= body.vel.x * drag;
  body.force.y -= body.vel.y * drag;
}

function applyResistanceToAll(bodies) {
  if (!Array.isArray(bodies)) return;
  for (const body of bodies) applyResistanceToBody(body);
}

function getResistanceForce(body) {
  if (!body || !body.vel) return { x: 0, y: 0 };
  const speed = Math.hypot(body.vel.x, body.vel.y);
  if (speed === 0) return { x: 0, y: 0 };
  let area = body.radius ? Math.max(0.5, Math.PI * body.radius * body.radius * 2) : 1;
  if (body.width && body.height) area = Math.max(0.5, body.width * body.height);
  const drag = (windState.airResistance * area * speed + windState.viscosity) / speed;
  return { x: -body.vel.x * drag, y: -body.vel.y * drag };
}
