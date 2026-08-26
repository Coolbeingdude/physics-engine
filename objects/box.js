// objects/box.js

class Box {
  constructor(x, y, width = 0.8, height = 0.5, mass = 3.0) {
    this.pos = typeof Vector2D === 'function' ? new Vector2D(x, y) : { x, y };
    this.vel = typeof Vector2D === 'function' ? new Vector2D(0, 0) : { x: 0, y: 0 };
    this.acc = typeof Vector2D === 'function' ? new Vector2D(0, 0) : { x: 0, y: 0 };
    this.force = typeof Vector2D === 'function' ? new Vector2D(0, 0) : { x: 0, y: 0 };
    this.collides = true; // Add this property to your classes
    this.isBox = true;
    this.width = width;
    this.height = height;
    this.mass = Math.max(0.1, mass);
    
    // CRITICAL: Ensure new boxes are NOT anchored by default
    this.isAnchored = false; 
    this.isDragging = false;
  }

  applyForce(f) {
    if (!f) return;
    if (!this.force) this.force = typeof Vector2D === 'function' ? new Vector2D(0, 0) : { x: 0, y: 0 };
    
    this.force.x += (f.x ?? 0);
    this.force.y += (f.y ?? 0);
  }

  update(dt) {
    // If anchored or currently dragged by cursor, don't move
    if (this.isAnchored || this.isDragging) {
      this.vel.x = 0;
      this.vel.y = 0;
      this.force.x = 0;
      this.force.y = 0;
      return;
    }

    // Acceleration = Force / Mass
    this.acc.x = this.force.x / this.mass;
    this.acc.y = this.force.y / this.mass;

    // Velocity & Position integration
    this.vel.x += this.acc.x * dt;
    this.vel.y += this.acc.y * dt;

    this.pos.x += this.vel.x * dt;
    this.pos.y += this.vel.y * dt;

    // Reset force accumulator for next frame
    this.force.x = 0;
    this.force.y = 0;
  }
}