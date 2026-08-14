// pulley.js

/**
 * Global helper to safely extract a position from any node object, body, or vector.
 */
function getNodePos(node) {
  if (!node) return null;
  if (node.pos) return node.pos;
  if (node.body && node.body.pos) return node.body.pos;
  if (typeof node.x === 'number' && typeof node.y === 'number') return node;
  return null;
}

/**
 * Standalone Pulley Wheel Object
 */
class Pulley {
  constructor(x, y, radius = 0.25) {
    this.pos = new Vector2D(x, y);
    this.radius = radius;
    this.isAnchored = true;
    this.type = 'pulley';
    this.collides = true; 
  }

  draw(ctx, PPM) {
    const pPos = getNodePos(this);
    if (!pPos) return;

    const px = pPos.x * PPM;
    const py = pPos.y * PPM;
    const r = this.radius * PPM;

    ctx.save();
    // Outer Wheel
    ctx.beginPath();
    ctx.arc(px, py, r, 0, Math.PI * 2);
    ctx.fillStyle = '#4a90e2';
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = '#ffffff';
    ctx.stroke();

    // Center Pin
    ctx.beginPath();
    ctx.arc(px, py, r * 0.3, 0, Math.PI * 2);
    ctx.fillStyle = '#111111';
    ctx.fill();
    ctx.restore();
  }
}

/**
 * Standalone Rope Passing Over a Pulley Chain
 * (Physics stripped out - handled exclusively by solver.js now)
 */
class PulleyRope {
  constructor(pulley, nodeA, nodeB, ropeLength = 4.0, stiffness = 800, damping = 10, pulleys = []) {
    this.pulley = pulley;
    this.nodeA = nodeA;
    this.nodeB = nodeB;
    this.pulleys = pulleys.length > 0 ? pulleys : (pulley ? [pulley] : []);
    this.length = ropeLength; // Changed from ropeLength to length to match solver.js
    this.type = 'pulleyRope';
  }

  draw(ctx, PPM) {
    const posA = getNodePos(this.nodeA);
    const posB = getNodePos(this.nodeB);
    const pulleys = this.pulleys.length > 0 ? this.pulleys : (this.pulley ? [this.pulley] : []);

    if (!posA || !posB) return;

    // Helper to calculate tangent rim attachment points
    const getRimPoint = (nodePos, pulleyPos, r) => {
      const dx = nodePos.x - pulleyPos.x;
      const dy = nodePos.y - pulleyPos.y;
      const dist = Math.hypot(dx, dy);
      if (dist === 0) return pulleyPos;
      return {
        x: pulleyPos.x + (dx / dist) * r,
        y: pulleyPos.y + (dy / dist) * r
      };
    };

    const chain = [posA];

    if (pulleys.length === 1) {
      const pPos = getNodePos(pulleys[0]);
      const r = pulleys[0].radius || 0.25;
      if (pPos) {
        chain.push(getRimPoint(posA, pPos, r));
        chain.push(getRimPoint(posB, pPos, r));
      }
    } else if (pulleys.length > 1) {
      for (let i = 0; i < pulleys.length; i++) {
        const currP = getNodePos(pulleys[i]);
        const r = pulleys[i].radius || 0.25;
        if (currP) {
          const ref = i === 0 ? posA : getNodePos(pulleys[i - 1]);
          chain.push(getRimPoint(ref, currP, r));
        }
      }
      const lastP = getNodePos(pulleys[pulleys.length - 1]);
      const lastR = pulleys[pulleys.length - 1].radius || 0.25;
      if (lastP) {
        chain.push(getRimPoint(posB, lastP, lastR));
      }
    }

    chain.push(posB);

    ctx.save();
    ctx.beginPath();
    ctx.moveTo(chain[0].x * PPM, chain[0].y * PPM);
    for (let i = 1; i < chain.length; i++) {
      ctx.lineTo(chain[i].x * PPM, chain[i].y * PPM);
    }

    ctx.strokeStyle = '#fbc531'; 
    ctx.lineWidth = 2.5;
    ctx.stroke();
    ctx.restore();
  }
}