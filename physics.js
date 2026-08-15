// --- physics.js --- (Fixed Pulley & String Constraint Logic)

// Vector2D Fallback Guard
if (typeof Vector2D === 'undefined') {
  window.Vector2D = class Vector2D {
    constructor(x = 0, y = 0) {
      this.x = x;
      this.y = y;
    }
  };
}

/**
 * Universal Collision Body Extractor
 * Normalizes properties for both circles and boxes, including moment of inertia.
 */
function getCollisionBody(obj) {
  if (!obj || obj.collides === false) return null;
  if (!obj.pos || typeof obj.pos.x !== 'number' || typeof obj.pos.y !== 'number') return null;

  const isBox = typeof obj.width === 'number' && typeof obj.height === 'number';
  const radius = isBox ? Math.max(obj.width, obj.height) / 2 : (obj.radius || 0.2);
  
  const canMove = !obj.isDragging && !obj.isAnchored;
  const mass = obj.mass || 1;
  const invMass = canMove ? 1 / mass : 0;

  if (!obj.vel || typeof obj.vel.x !== 'number') obj.vel = { x: 0, y: 0 };
  if (typeof obj.angle !== 'number') obj.angle = 0;
  if (typeof obj.omega !== 'number') obj.omega = 0;

  // Moment of Inertia (I) calculation
  let inertia = obj.inertia;
  if (!inertia) {
    if (isBox) {
      inertia = (1 / 12) * mass * (obj.width * obj.width + obj.height * obj.height);
    } else {
      inertia = 0.5 * mass * (radius * radius); // Solid disk
    }
  }
  const invInertia = (canMove && inertia > 0) ? 1 / inertia : 0;

  return {
    raw: obj,
    pos: obj.pos,
    vel: obj.vel,
    angle: obj.angle,
    omega: obj.omega,
    isBox: isBox,
    width: obj.width || 0,
    height: obj.height || 0,
    radius: radius,
    mass: mass,
    invMass: invMass,
    inertia: inertia,
    invInertia: invInertia,
    canMove: canMove
  };
}

/**
 * Universal Collision Resolver (AABB, Circle-Box, Circle-Circle)
 * Resolves overlap, applies directional normal impulses, and converts friction into rolling torque.
 */
function resolveCollision(objA, objB) {
  try {
    const b1 = getCollisionBody(objA);
    const b2 = getCollisionBody(objB);

    if (!b1 || !b2 || (b1.invMass === 0 && b2.invMass === 0)) return;
    if (b1.pos === b2.pos) return;

    let overlap = 0, nx = 0, ny = 0;
    let contactX = 0, contactY = 0;

    // --- CASE 1: Box vs Box (AABB) ---
    if (b1.isBox && b2.isBox) {
      const dx = b2.pos.x - b1.pos.x;
      const dy = b2.pos.y - b1.pos.y;
      const overlapX = (b1.width / 2 + b2.width / 2) - Math.abs(dx);
      const overlapY = (b1.height / 2 + b2.height / 2) - Math.abs(dy);

      if (overlapX > 0 && overlapY > 0) {
        if (overlapX < overlapY) {
          overlap = overlapX;
          nx = dx > 0 ? 1 : -1;
          ny = 0;
        } else {
          overlap = overlapY;
          nx = 0;
          ny = dy > 0 ? 1 : -1;
        }
        contactX = b1.pos.x + nx * (b1.width / 2);
        contactY = b1.pos.y + ny * (b1.height / 2);
      } else {
        return;
      }
    } 
    // --- CASE 2: Circle vs Box ---
    else if (b1.isBox || b2.isBox) {
      const box = b1.isBox ? b1 : b2;
      const circ = b1.isBox ? b2 : b1;

      const halfW = box.width / 2;
      const halfH = box.height / 2;
      
      contactX = Math.max(box.pos.x - halfW, Math.min(circ.pos.x, box.pos.x + halfW));
      contactY = Math.max(box.pos.y - halfH, Math.min(circ.pos.y, box.pos.y + halfH));

      const dxCart = circ.pos.x - contactX;
      const dyCart = circ.pos.y - contactY;
      const distSq = dxCart * dxCart + dyCart * dyCart;

      if (distSq < circ.radius * circ.radius) {
        const dist = Math.sqrt(distSq);
        if (dist === 0) {
          overlap = circ.radius;
          nx = b1.isBox ? 1 : -1; 
          ny = 0;
        } else {
          overlap = circ.radius - dist;
          if (b1.isBox) {
            nx = dxCart / dist;
            ny = dyCart / dist;
          } else {
            nx = -dxCart / dist;
            ny = -dyCart / dist;
          }
        }
      } else {
        return;
      }
    } 
    // --- CASE 3: Circle vs Circle ---
    else {
      const dx = b2.pos.x - b1.pos.x;
      const dy = b2.pos.y - b1.pos.y;
      const distSq = dx * dx + dy * dy;
      const minDist = b1.radius + b2.radius;

      if (distSq < minDist * minDist && distSq > 0) {
        const dist = Math.sqrt(distSq);
        overlap = minDist - dist;
        nx = dx / dist;
        ny = dy / dist;
        contactX = b1.pos.x + nx * b1.radius;
        contactY = b1.pos.y + ny * b1.radius;
      } else {
        return;
      }
    }

    const sumInvM = b1.invMass + b2.invMass;
    if (sumInvM === 0) return;

    // --- POSITIONAL CORRECTION ---
    const percent = 0.8; 
    const slop = 0.01;
    const correctionMagnitude = Math.max(overlap - slop, 0) / sumInvM * percent;

    if (b1.canMove) {
      b1.pos.x -= nx * correctionMagnitude * b1.invMass;
      b1.pos.y -= ny * correctionMagnitude * b1.invMass;
    }
    if (b2.canMove) {
      b2.pos.x += nx * correctionMagnitude * b2.invMass;
      b2.pos.y += ny * correctionMagnitude * b2.invMass;
    }

    // --- RELATIVE VELOCITY AT CONTACT POINT ---
    const r1x = contactX - b1.pos.x;
    const r1y = contactY - b1.pos.y;
    const r2x = contactX - b2.pos.x;
    const r2y = contactY - b2.pos.y;

    const v1x = b1.vel.x - b1.omega * r1y;
    const v1y = b1.vel.y + b1.omega * r1x;
    const v2x = b2.vel.x - b2.omega * r2y;
    const v2y = b2.vel.y + b2.omega * r2x;

    const relVelX = v2x - v1x;
    const relVelY = v2y - v1y;
    const normalVel = relVelX * nx + relVelY * ny;

    if (normalVel < 0) {
      const restitution = 0.05;

      const r1xN = r1x * ny - r1y * nx;
      const r2xN = r2x * ny - r2y * nx;

      const normalDenominator = sumInvM + (r1xN * r1xN * b1.invInertia) + (r2xN * r2xN * b2.invInertia);
      const impulseScalar = -(1 + restitution) * normalVel / normalDenominator;

      if (b1.canMove) {
        b1.vel.x -= nx * impulseScalar * b1.invMass;
        b1.vel.y -= ny * impulseScalar * b1.invMass;
        b1.omega -= r1xN * impulseScalar * b1.invInertia;
      }
      if (b2.canMove) {
        b2.vel.x += nx * impulseScalar * b2.invMass;
        b2.vel.y += ny * impulseScalar * b2.invMass;
        b2.omega += r2xN * impulseScalar * b2.invInertia;
      }

      const tangentX = -ny;
      const tangentY = nx;
      const tangentVel = relVelX * tangentX + relVelY * tangentY;

      const f1 = typeof b1.raw?.friction === 'number' ? b1.raw.friction : 0.4;
      const f2 = typeof b2.raw?.friction === 'number' ? b2.raw.friction : 0.4;
      const friction = Math.sqrt(f1 * f2);

      const r1xT = r1x * tangentY - r1y * tangentX;
      const r2xT = r2x * tangentY - r2y * tangentX;

      const tangentDenominator = sumInvM + (r1xT * r1xT * b1.invInertia) + (r2xT * r2xT * b2.invInertia);

      let tangentImpulse = -tangentVel / tangentDenominator;
      const maxTangentImpulse = impulseScalar * friction;
      tangentImpulse = Math.max(-maxTangentImpulse, Math.min(tangentImpulse, maxTangentImpulse));

      if (b1.canMove) {
        b1.vel.x -= tangentX * tangentImpulse * b1.invMass;
        b1.vel.y -= tangentY * tangentImpulse * b1.invMass;
        b1.omega -= r1xT * tangentImpulse * b1.invInertia;
      }
      if (b2.canMove) {
        b2.vel.x += tangentX * tangentImpulse * b2.invMass;
        b2.vel.y += tangentY * tangentImpulse * b2.invMass;
        b2.omega += r2xT * tangentImpulse * b2.invInertia;
      }
    }

    if (b1.raw) {
      b1.raw.vel = b1.vel;
      b1.raw.omega = b1.omega;
    }
    if (b2.raw) {
      b2.raw.vel = b2.vel;
      b2.raw.omega = b2.omega;
    }

  } catch (err) {
    console.error("Collision error caught safely:", err);
  }
}

/**
 * Master Physics Sub-stepping Integrator
 * Called automatically every frame by main.js
 */
function stepPhysics(dt, ground, particles = [], springs = [], strings = [], boxes = [], pulleys = []) {
  const subSteps = 8;
  const subDt = dt / subSteps;
  const gravityAcc = parseFloat(document.getElementById('gravity-slider')?.value ?? 9.81);

  for (let s = 0; s < subSteps; s++) {
    const allDynamic = [...particles, ...boxes];

    // 1. Reset Forces & Apply Gravity Acceleration
    for (let obj of allDynamic) {
      if (!obj) continue;
      if (!obj.vel) obj.vel = { x: 0, y: 0 };
      if (!obj.force) obj.force = { x: 0, y: 0 };

      obj.force.x = 0;
      obj.force.y = 0;

      if (obj.isAnchored || obj.isDragging) continue;

      const m = obj.mass || 1;
      obj.force.y += m * gravityAcc;
    }

    // 2. Solve Spring Hooke's Law Forces
    for (let sp of springs) {
      if (!sp) continue;
      const nodeA = sp.nodeA?.body || sp.nodeA;
      const nodeB = sp.nodeB?.body || sp.nodeB;
      if (!nodeA?.pos || !nodeB?.pos) continue;

      const dx = nodeB.pos.x - nodeA.pos.x;
      const dy = nodeB.pos.y - nodeA.pos.y;
      const dist = Math.hypot(dx, dy) || 0.0001;

      const restLength = sp.restLength || 1.5;
      const k = sp.k || 50;
      const damping = sp.damping || 2;

      const delta = dist - restLength;
      const nx = dx / dist;
      const ny = dy / dist;

      const velA = nodeA.vel || { x: 0, y: 0 };
      const velB = nodeB.vel || { x: 0, y: 0 };
      const relVelX = velB.x - velA.x;
      const relVelY = velB.y - velA.y;

      const springForceMag = (k * delta) + ((relVelX * nx + relVelY * ny) * damping);

      if (!nodeA.isAnchored && !nodeA.isDragging && nodeA.force) {
        nodeA.force.x += nx * springForceMag;
        nodeA.force.y += ny * springForceMag;
      }
      if (!nodeB.isAnchored && !nodeB.isDragging && nodeB.force) {
        nodeB.force.x -= nx * springForceMag;
        nodeB.force.y -= ny * springForceMag;
      }
    }

    // --- 2.5 SOLVE STRING & PULLEY ROPE TENSION FORCES ---
    for (let str of strings) {
      if (!str) continue;
      const nodeA = str.nodeA?.body || str.nodeA;
      const nodeB = str.nodeB?.body || str.nodeB;
      const posA = nodeA?.pos || nodeA;
      const posB = nodeB?.pos || nodeB;
      if (!posA || !posB) continue;

      const velA = nodeA.vel || { x: 0, y: 0 };
      const velB = nodeB.vel || { x: 0, y: 0 };
      const restLen = str.length || str.restLength || 2.0;
      const stiffness = str.stiffness || 800;
      const damping = str.damping || 10;
      
      const pulley = str.pulley || (Array.isArray(str.pulleys) ? str.pulleys[0] : null);
      const pulPos = pulley ? (pulley.pos || pulley) : null;

      if (typeof getStringTension === 'function') {
        const tensionResult = getStringTension(posA, posB, velA, velB, restLen, stiffness, damping, pulPos);

        if (nodeA && !nodeA.isAnchored && !nodeA.isDragging && nodeA.force && tensionResult?.f1) {
          nodeA.force.x += tensionResult.f1.x;
          nodeA.force.y += tensionResult.f1.y;
        }
        if (nodeB && !nodeB.isAnchored && !nodeB.isDragging && nodeB.force && tensionResult?.f2) {
          nodeB.force.x += tensionResult.f2.x;
          nodeB.force.y += tensionResult.f2.y;
        }
      }
    }

    // --- 2.7 FIXED MULTI-SEGMENT / PULLEY-AWARE POSITION CORRECTION & SAFETY CLAMP ---
    for (let str of strings) {
      if (!str) continue;
      const nodeA = str.nodeA?.body || str.nodeA;
      const nodeB = str.nodeB?.body || str.nodeB;
      const posA = nodeA?.pos;
      const posB = nodeB?.pos;
      if (!posA || !posB) continue;

      const restLen = str.length || str.restLength || 2.0;
      const pulley = str.pulley || (Array.isArray(str.pulleys) ? str.pulleys[0] : null);
      const pulPos = pulley ? (pulley.pos || pulley) : null;

      let currentLen = 0;
      let d1x = 0, d1y = 0, len1 = 0;
      let d2x = 0, d2y = 0, len2 = 0;

      if (pulPos) {
        // Pulley path: NodeA -> Pulley -> NodeB
        d1x = pulPos.x - posA.x;
        d1y = pulPos.y - posA.y;
        len1 = Math.hypot(d1x, d1y) || 0.0001;

        d2x = posB.x - pulPos.x;
        d2y = posB.y - pulPos.y;
        len2 = Math.hypot(d2x, d2y) || 0.0001;

        currentLen = len1 + len2;
      } else {
        // Direct string path: NodeA -> NodeB
        d1x = posB.x - posA.x;
        d1y = posB.y - posA.y;
        currentLen = Math.hypot(d1x, d1y) || 0.0001;
      }

      // **FIX: Only correct if the rope stretches past its total rest length (preventing the infinite explosion)**
      if (currentLen > restLen) {
        const error = currentLen - restLen;
        const invMassA = (!nodeA.isAnchored && !nodeA.isDragging) ? (1 / (nodeA.mass || 1)) : 0;
        const invMassB = (!nodeB.isAnchored && !nodeB.isDragging) ? (1 / (nodeB.mass || 1)) : 0;
        const totalInvMass = invMassA + invMassB;

        if (totalInvMass > 0) {
          if (pulPos) {
            // Apply correct vector displacement along rope segments over pulley
            const n1x = d1x / len1;
            const n1y = d1y / len1;
            const n2x = d2x / len2;
            const n2y = d2y / len2;

            if (invMassA > 0) {
              const oldX = posA.x, oldY = posA.y;
              posA.x += n1x * error * (invMassA / totalInvMass);
              posA.y += n1y * error * (invMassA / totalInvMass);
              if (nodeA.vel) {
                nodeA.vel.x += (posA.x - oldX) / subDt;
                nodeA.vel.y += (posA.y - oldY) / subDt;
              }
            }
            if (invMassB > 0) {
              const oldX = posB.x, oldY = posB.y;
              posB.x += n2x * error * (invMassB / totalInvMass);
              posB.y += n2y * error * (invMassB / totalInvMass);
              if (nodeB.vel) {
                nodeB.vel.x += (posB.x - oldX) / subDt;
                nodeB.vel.y += (posB.y - oldY) / subDt;
              }
            }
          } else {
            const nx = d1x / currentLen;
            const ny = d1y / currentLen;

            if (invMassA > 0) {
              const oldX = posA.x, oldY = posA.y;
              posA.x += nx * error * (invMassA / totalInvMass);
              posA.y += ny * error * (invMassA / totalInvMass);
              if (nodeA.vel) {
                nodeA.vel.x += (posA.x - oldX) / subDt;
                nodeA.vel.y += (posA.y - oldY) / subDt;
              }
            }
            if (invMassB > 0) {
              const oldX = posB.x, oldY = posB.y;
              posB.x -= nx * error * (invMassB / totalInvMass);
              posB.y -= ny * error * (invMassB / totalInvMass);
              if (nodeB.vel) {
                nodeB.vel.x += (posB.x - oldX) / subDt;
                nodeB.vel.y += (posB.y - oldY) / subDt;
              }
            }
          }
        }
      }

      // Hard safety guard: Clamp maximum velocities to prevent runaway explosions
      [nodeA, nodeB].forEach(node => {
        if (node && node.vel) {
          const maxSpeed = 40.0;
          const speed = Math.hypot(node.vel.x, node.vel.y);
          if (speed > maxSpeed || isNaN(speed)) {
            node.vel.x = isNaN(speed) ? 0 : (node.vel.x / speed) * maxSpeed;
            node.vel.y = isNaN(speed) ? 0 : (node.vel.y / speed) * maxSpeed;
          }
        }
      });
    }

    // 3. Euler Integration & Ground Collision
    for (let obj of allDynamic) {
      if (!obj || obj.isAnchored || obj.isDragging) continue;

      const m = obj.mass || 1;
      const ax = obj.force.x / m;
      const ay = obj.force.y / m;

      obj.vel.x += ax * subDt;
      obj.vel.y += ay * subDt;

      obj.pos.x += obj.vel.x * subDt;
      obj.pos.y += obj.vel.y * subDt;

      if (typeof obj.omega === 'number') {
        if (typeof obj.angle !== 'number') obj.angle = 0;
        obj.angle += obj.omega * subDt;
        obj.omega *= 0.995;
      }

      if (ground && ground.y !== undefined) {
        let halfH = obj.radius || 0.2;
        const isBox = typeof obj.width === 'number' && typeof obj.height === 'number';

        if (isBox) {
          const angle = obj.angle || 0;
          const halfW = obj.width / 2;
          const hH = obj.height / 2;
          halfH = Math.abs(halfW * Math.sin(angle)) + Math.abs(hH * Math.cos(angle));
        }

        if (obj.pos.y + halfH >= ground.y) {
          obj.pos.y = ground.y - halfH;

          if (obj.vel.y > 0) {
            obj.vel.y = -obj.vel.y * (ground.restitution ?? 0.3);
            if (Math.abs(obj.vel.y) < 0.05) obj.vel.y = 0;
          }

          const friction = ground.friction ?? 0.3;
          obj.vel.x *= (1 - friction);

          if (isBox && typeof obj.omega === 'number') {
            const sinAngle = Math.sin(obj.angle || 0);
            const restoringTorque = -sinAngle * 25.0; 
            
            obj.omega += restoringTorque * subDt;
            obj.omega *= 0.85;

            if (Math.abs(obj.angle) < 0.05) {
              obj.angle = 0;
              obj.omega = 0;
            }
          } else if (typeof obj.omega === 'number') {
            const r = obj.radius || halfH;
            obj.omega += (obj.vel.x / r) * (ground.rollingFriction ?? 0.1);
            obj.omega *= (1 - friction);
          }
        }
      }
    }

    // 4. Multi-body Pairwise Object Collisions
    const allColliders = [...particles, ...boxes, ...pulleys].filter(Boolean);
    for (let i = 0; i < allColliders.length; i++) {
      for (let j = i + 1; j < allColliders.length; j++) {
        resolveCollision(allColliders[i], allColliders[j]);
      }
    }
  }
}
// --- physics.js --- (Comprehensive NaN Safeguard Patch)

// 1. Safe Hypotenuse Helper to prevent 0-length or NaN vector dimensions
function safeHypot(dx, dy) {
  const dist = Math.hypot(dx, dy);
  return (isNaN(dist) || dist === 0) ? 0.0001 : dist;
}

// 2. Comprehensive NaN Object Sanitizer (Place at the beginning of stepPhysics or inside body updates)
function sanitizeBody(obj) {
  if (!obj) return;
  if (!obj.pos || isNaN(obj.pos.x) || isNaN(obj.pos.y)) {
    obj.pos = { x: 100, y: 100 };
  }
  if (!obj.vel || isNaN(obj.vel.x) || isNaN(obj.vel.y)) {
    obj.vel = { x: 0, y: 0 };
  }
  if (!obj.force || isNaN(obj.force.x) || isNaN(obj.force.y)) {
    obj.force = { x: 0, y: 0 };
  }
  if (isNaN(obj.mass) || obj.mass <= 0) obj.mass = 1;
  if (isNaN(obj.angle)) obj.angle = 0;
  if (isNaN(obj.omega)) obj.omega = 0;
}