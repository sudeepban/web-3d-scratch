/**
 * Touch-first controls. Left 55%: a joystick that appears under the thumb and follows it.
 * Right 45%: anywhere is DASH, so nobody has to look for the button. Each finger is tracked
 * by pointerId, so both thumbs work together. Keyboard: WASD/arrows + space.
 * With `hold`, the button is something to hold and let go: `held` is true in between, and `fresh` after every new press.
 */
const RADIUS = 52, DEAD = 0.14, FULL = 0.8;
const KEYS = { KeyW: 'u', ArrowUp: 'u', KeyS: 'd', ArrowDown: 'd', KeyA: 'l', ArrowLeft: 'l', KeyD: 'r', ArrowRight: 'r' };

export class Controls {
  constructor({ stickZone, dashZone, stick, dash, hold = false }) {
    Object.assign(this, { hold, held: false, fresh: false, finger: null, x: 0, z: 0, dashBuf: 0, enabled: false, id: null, keys: new Set(), stick, dash, knob: stick.firstElementChild });

    stickZone.addEventListener('pointerdown', (e) => {
      if (!this.enabled || this.id !== null) return;
      e.preventDefault();
      this.id = e.pointerId; this.cx = e.clientX; this.cy = e.clientY;
      try { stickZone.setPointerCapture(e.pointerId); } catch { /* synthetic pointers in tests */ }
      if (e.pointerType !== 'mouse') document.body.classList.remove('keys');
      stick.classList.add('on');
      this.draw(0, 0);
    });
    stickZone.addEventListener('pointermove', (e) => {
      if (e.pointerId !== this.id) return;
      let dx = e.clientX - this.cx, dy = e.clientY - this.cy;
      const d = Math.hypot(dx, dy);
      if (d > RADIUS) { // the base follows the thumb, so reversing direction is instant
        const over = (d - RADIUS) / d;
        this.cx += dx * over; this.cy += dy * over; dx *= 1 - over; dy *= 1 - over;
      }
      const m = Math.hypot(dx, dy), s = Math.min(1, Math.max(0, (m / RADIUS - DEAD) / (FULL - DEAD)));
      this.x = m ? (dx / m) * s : 0; this.z = m ? (dy / m) * s : 0;
      this.draw(dx, dy);
    });
    for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) stickZone.addEventListener(n, (e) => { if (e.pointerId === this.id) this.center(); });
    dashZone.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      if (hold && this.enabled) { if (this.finger !== null) return; this.finger = e.pointerId; try { dashZone.setPointerCapture(e.pointerId); } catch { /* synthetic pointers in tests */ } }
      this.press();
    });
    if (hold) for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) dashZone.addEventListener(n, (e) => { if (e.pointerId === this.finger) this.lift(); });

    addEventListener('keydown', (e) => {
      if (!this.enabled || e.target.tagName === 'INPUT') return;
      if (KEYS[e.code]) { this.keys.add(KEYS[e.code]); document.body.classList.add('keys'); e.preventDefault(); this.fromKeys(); }
      if ((e.code === 'Space' || e.code.startsWith('Shift')) && !e.repeat) { e.preventDefault(); this.press(); }
    });
    addEventListener('keyup', (e) => { if (hold && (e.code === 'Space' || e.code.startsWith('Shift'))) this.lift(); if (this.keys.delete(KEYS[e.code])) this.fromKeys(); });
    addEventListener('blur', () => this.release());
    document.addEventListener('visibilitychange', () => document.hidden && this.release());
    for (const n of ['contextmenu', 'gesturestart', 'dblclick']) document.addEventListener(n, (e) => { if (e.target.tagName !== 'INPUT') e.preventDefault(); });
  }
  fromKeys() {
    const k = this.keys;
    this.x = k.has('r') - k.has('l'); this.z = k.has('d') - k.has('u');
    const m = Math.hypot(this.x, this.z);
    if (m > 1) { this.x /= m; this.z /= m; }
  }
  press() {
    if (!this.enabled) return;
    this.dash.classList.add('hit');
    if (this.hold) { this.held = this.fresh = true; return; }
    this.dashBuf = 0.28; // a slightly early tap still fires when the cooldown ends
    setTimeout(() => this.dash.classList.remove('hit'), 90);
  }
  lift() { this.held = false; this.finger = null; this.dash.classList.remove('hit'); }
  release() {
    if (this.hold) { this.lift(); this.fresh = false; this.dropped = true; } // not let go on purpose: nothing happens
    this.center();
  }
  /** Only the left thumb let go. */
  center() {
    this.id = null; this.x = this.z = 0; this.keys.clear();
    this.stick.classList.remove('on');
    this.stick.style.left = this.stick.style.top = this.knob.style.transform = '';
  }
  draw(dx, dy) {
    this.stick.style.left = `${this.cx}px`; this.stick.style.top = `${this.cy}px`;
    this.knob.style.transform = `translate(${dx}px,${dy}px)`;
  }
  setEnabled(v) { if (this.enabled && !v) this.release(); this.enabled = v; }
}
