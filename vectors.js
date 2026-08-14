class Vector2D {
  constructor(x = 0, y = 0) {
    this.x = x;
    this.y = y;
  }

  // Add another vector to this vector (e.g., pos + vel)
  add(v) {
    this.x += v.x;
    this.y += v.y;
    return this; // Allows method chaining if needed
  }

  // Multiply by a scalar (e.g., scale velocity by time dt)
  mult(n) {
    this.x *= n;
    this.y *= n;
    return this;
  }

  // Calculate the magnitude (length) of the vector
  mag() {
    return Math.hypot(this.x, this.y);
  }

  // Return a normalized (unit) vector of length 1
  normalize() {
    const m = this.mag();
    if (m === 0) return new Vector2D(0, 0);
    return new Vector2D(this.x / m, this.y / m);
  }
}