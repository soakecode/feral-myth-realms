/** A push for the hands: the heavy motor, the light one, both 0 to 1, for so many milliseconds and after so many seconds. */
interface Pulse { s: number; w: number; ms: number; wait: number }

/** What the hands feel of a blow, on a gamepad or on a phone. Of several things at once, the strongest is felt. */
export class Haptics {
  private readonly line: Pulse[] = []; private left = 0; private force = 0;
  give(s: number, w: number, ms: number, wait = 0) { if (this.line.length > 7) this.line.shift(); this.line.push({ s: Math.min(1, s), w: Math.min(1, w), ms, wait }); }
  hush() { this.line.length = 0; this.left = 0; }
  update(real: number, pad: Gamepad | null, phone: boolean) {
    this.left -= real * 1000; let b: Pulse | null = null;
    for (let i = this.line.length - 1; i >= 0; i--) { const p = this.line[i]; if ((p.wait -= real) > 0) continue; this.line.splice(i, 1); if (!b || p.s + p.w > b.s + b.w) b = p; }
    if (!b || (this.left > 0 && b.s + b.w < this.force * 0.8)) return; this.left = b.ms; this.force = b.s + b.w;
    const m = pad?.vibrationActuator; if (m?.playEffect) void m.playEffect('dual-rumble', { duration: b.ms, strongMagnitude: b.s, weakMagnitude: b.w }).catch(() => undefined);
    else if (phone) navigator.vibrate?.(Math.round(Math.min(160, b.ms * (0.2 + 0.5 * Math.max(b.s, b.w * 0.7)))));
  }
}
