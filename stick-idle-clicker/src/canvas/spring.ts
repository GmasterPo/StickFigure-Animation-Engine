/** Maximum spring step (seconds) so frame drops and hitstop never explode integration. */
export const MAX_SPRING_DT = 0.033;

/**
 * Lightweight 1D angular spring-damper.
 * Angles are in degrees; `current` and `velocity` are relative offsets from the
 * rest target so callers can apply the result at the final angle stage.
 */
export class SpringAngle {
  current: number;
  velocity: number;
  stiffness: number;
  damping: number;

  constructor(stiffness: number, damping: number, current = 0, velocity = 0) {
    this.stiffness = stiffness;
    this.damping = damping;
    this.current = current;
    this.velocity = velocity;
  }

  /** Return to rest without touching the spring constants. */
  reset(): void {
    this.current = 0;
    this.velocity = 0;
  }

  /** Add a sharp velocity impulse (degrees per second). */
  impulse(deltaVelocity: number): void {
    if (Number.isFinite(deltaVelocity)) this.velocity += deltaVelocity;
  }

  /**
   * Advance one frame toward `target`.
   * force = (target - current) * stiffness
   * velocity = (velocity + force * dt) * exp(-damping * dt)
   * current += velocity * dt
   */
  update(target: number, dt: number): number {
    const step = Number.isFinite(dt) ? Math.min(Math.max(dt, 0), MAX_SPRING_DT) : 0;
    if (step <= 0) return this.current;
    const force = (target - this.current) * this.stiffness;
    this.velocity = (this.velocity + force * step) * Math.exp(-this.damping * step);
    this.current += this.velocity * step;
    return this.current;
  }
}
