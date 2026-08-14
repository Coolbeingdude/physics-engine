class Particle {
  constructor(x, y, radius = 0.2, mass = 2) {
    this.pos = new Vector2D(x, y);
    this.vel = new Vector2D(0, 0);
    this.force = new Vector2D(0, 0);
    this.radius = radius;
    this.mass = mass;

    // --- ANGULAR MECHANICS PROPERTIES ---
    this.angle = 0; // Orientation angle in radians
    this.omega = 0; // Angular velocity (spin speed)

    this.isDragging = false;
    this.isAnchored = false;
    this.collides = true;
  }

  applyForce(force) {
    if (!force || typeof force.x !== 'number' || typeof force.y !== 'number') {
      return;
    }
    this.force.x += force.x;
    this.force.y += force.y;
  }

  update(dt) {
    if (this.isDragging) return;

    // 1. Linear Motion Integration
    const ax = this.force.x / this.mass;
    const ay = this.force.y / this.mass;

    this.vel.x += ax * dt;
    this.vel.y += ay * dt;

    this.pos.x += this.vel.x * dt;
    this.pos.y += this.vel.y * dt;

    // 2. Angular Motion Integration (Rotation)
    this.angle += this.omega * dt;
    this.omega *= 0.99; // Rotational air resistance / damping

    // Reset accumulated force for next frame
    this.force.x = 0;
    this.force.y = 0;
  }

  /**
   * Render function incorporating context transformation to reveal rotation
   * @param {CanvasRenderingContext2D} ctx - HTML5 Canvas context
   * @param {number} scale - Pixel ratio per meter/unit
   */
  draw(ctx, scale = 100) {
    const screenX = this.pos.x * scale;
    const screenY = this.pos.y * scale;
    const r = this.radius * scale;

    ctx.save();

    // 1. Translate context to particle center and apply rotation angle
    ctx.translate(screenX, screenY);
    ctx.rotate(this.angle);

    // 2. Outer Circle Body
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fillStyle = '#3498db';
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#1d6fa5';
    ctx.stroke();

    // 3. VISUAL ROTATION INDICATOR (Model detail)
    // Primary Spoke Line pointing from center to edge
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(r * 0.85, 0);
    ctx.lineWidth = Math.max(2, r * 0.15);
    ctx.strokeStyle = '#ffffff';
    ctx.stroke();

    // Accent Marker Dot near the rim to accentuate spin speed
    ctx.beginPath();
    ctx.arc(r * 0.5, 0, Math.max(2, r * 0.2), 0, Math.PI * 2);
    ctx.fillStyle = '#e74c3c';
    ctx.fill();

    ctx.restore();
  }
}