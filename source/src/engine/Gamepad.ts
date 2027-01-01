import { ui, pushToast } from '../ui/uiStore';
import type { InputManager } from './InputManager';

/**
 * GAME CONTROLLERS (2.38): any pad the browser maps to the standard layout (Xbox, PlayStation and most others,
 * on a computer or an iPad). In the world it feeds the same keys, buttons, stick and look as everything else;
 * in a menu the left stick moves a pointer and the bottom button clicks.
 */
/** Full tilt on the right stick, in mouse-movement units a second. */
const LOOK = 1250;
const DEAD = 0.16;
const A = 0, B = 1, X = 2, Y = 3, LB = 4, RB = 5, LT = 6, RT = 7, START = 9, L3 = 10, R3 = 11, UP = 12, DOWN = 13, LEFT = 14, RIGHT = 15;

/** Stick travel past the dead zone, eased so small pushes are gentle. */
export function stickAxis(x: number, y: number): [number, number, number] {
  const m = Math.hypot(x, y);
  if (m < DEAD) return [0, 0, 0];
  const k = Math.min(1, (m - DEAD) / (1 - DEAD));
  return [(x / m) * k, (y / m) * k, k];
}

export class GamepadInput {
  /** A controller is being used: no captured mouse, no on-screen buttons. */
  active = false;
  private was: boolean[] = [];
  private sprint = false;
  private moving = false;
  private cx = 0;
  private cy = 0;
  private el: HTMLDivElement | null = null;
  private over: Element | null = null;
  private held: { el: Element; button: number } | null = null;
  private last = 0;
  private scroll = 0;

  constructor(private input: InputManager, private hooks: { key: (code: string) => void; mode: (on: boolean) => void; pause: () => void }) {
    const step = (t: number) => { requestAnimationFrame(step); this.poll(Math.min(0.1, (t - this.last) / 1000)); this.last = t; };
    requestAnimationFrame(step);
    window.addEventListener('gamepaddisconnected', () => { if (this.active && !this.pad()) { this.release(); this.setActive(false); this.hooks.pause(); pushToast({ kind: 'info', icon: 'lever', title: 'Controller disconnected', desc: 'The game is paused' }); } });
    // a real mouse, key or finger takes over again
    window.addEventListener('mousedown', (e) => { if (e.isTrusted) this.setActive(false); }, { capture: true });
    window.addEventListener('pointerdown', (e) => { if (e.isTrusted) this.setActive(false); }, { capture: true });
  }

  private pad(): Gamepad | null {
    const list = navigator.getGamepads?.() ?? [];
    for (const p of list) if (p && p.connected && p.buttons.length >= 12 && p.axes.length >= 4) return p;
    return null;
  }

  private setActive(on: boolean): void {
    if (this.active === on) return;
    this.active = on;
    if (!on) { this.release(); this.hide(); }
    this.hooks.mode(on);
  }

  private release(): void {
    if (this.moving) this.input.stick = null;
    this.moving = false; this.sprint = false;
    this.input.virtualKey('Space', false);
    this.input.virtualMouse(0, false); this.input.virtualMouse(2, false);
    if (this.held) this.up();
  }

  poll(dt: number): void {
    const p = this.pad();
    if (!p) return;
    const now = p.buttons.map((b, i) => (i === LT || i === RT ? b.value > 0.35 || b.pressed : b.pressed));
    const hit = (i: number) => !!now[i] && !this.was[i], let_go = (i: number) => !now[i] && !!this.was[i];
    const L = stickAxis(p.axes[0], p.axes[1]), R = stickAxis(p.axes[2], p.axes[3]);
    if (!this.active) {
      if (now.some(Boolean) || L[2] > 0.3 || R[2] > 0.3) {
        this.setActive(true);
        if (!this.was.length) pushToast({ kind: 'info', icon: 'lever', title: 'Controller ready', desc: 'Left stick moves, right stick looks' });
      } else { this.was = now; return; }
    }
    const s = ui.get(), playing = s.screen === 'game' && s.overlay === null;
    if (playing) { this.hide(); this.play(hit, let_go, L, R, dt); }
    else { if (this.moving) this.release(); this.menu(hit, let_go, L, R, dt, now); }
    this.was = now;
  }

  private play(hit: (i: number) => boolean, off: (i: number) => boolean, L: number[], R: number[], dt: number): void {
    const inp = this.input;
    if (hit(L3)) this.sprint = !this.sprint;
    if (L[2] > 0) { inp.stick = { forward: -L[1], strafe: L[0], sprint: this.sprint || L[2] > 0.97 }; this.moving = true; }
    else if (this.moving) { inp.stick = null; this.moving = false; this.sprint = false; }
    if (R[2] > 0) { const k = LOOK * dt * R[2]; inp.addLook(R[0] * k, R[1] * k * 0.75); }
    for (const [b, m] of [[RT, 0], [LT, 2]] as const) { if (hit(b)) inp.virtualMouse(m, true); if (off(b)) inp.virtualMouse(m, false); }
    if (hit(A)) inp.virtualKey('Space', true);
    if (off(A)) inp.virtualKey('Space', false);
    if (hit(B)) { inp.sneakLatch = !inp.sneakLatch; if (inp.sneakLatch) { inp.virtualKey('ShiftLeft', true); inp.virtualKey('ShiftLeft', false); } }
    const tap = (b: number, code: string) => { if (hit(b)) { inp.virtualKey(code, true); inp.virtualKey(code, false); } };
    tap(X, 'KeyF'); tap(DOWN, 'KeyQ'); tap(UP, 'KeyV'); tap(R3, 'KeyV');
    if (hit(LB) || hit(LEFT)) inp.wheel--;
    if (hit(RB) || hit(RIGHT)) inp.wheel++;
    if (hit(Y)) this.hooks.key('KeyE');
    if (hit(START)) this.hooks.key('Escape');
  }

  // ---- menus: a pointer of our own
  private menu(hit: (i: number) => boolean, off: (i: number) => boolean, L: number[], R: number[], dt: number, now: boolean[]): void {
    if (!this.el) {
      this.el = document.createElement('div');
      this.el.id = 'pad-pointer'; this.el.dataset.testid = 'pad-pointer';
      document.body.appendChild(this.el);
      this.cx = innerWidth / 2; this.cy = innerHeight / 2;
    }
    this.el.style.display = 'block';
    const d = [(now[RIGHT] ? 1 : 0) - (now[LEFT] ? 1 : 0), (now[DOWN] ? 1 : 0) - (now[UP] ? 1 : 0)];
    const v = Math.max(innerWidth, 700) * 0.62 * dt;
    this.cx = Math.max(2, Math.min(innerWidth - 2, this.cx + (L[0] * (0.25 + L[2]) + d[0] * 0.45) * v));
    this.cy = Math.max(2, Math.min(innerHeight - 2, this.cy + (L[1] * (0.25 + L[2]) + d[1] * 0.45) * v));
    this.el.style.transform = `translate(${this.cx}px, ${this.cy}px)`;
    const at = document.elementFromPoint(this.cx, this.cy);
    if (at !== this.over) {
      const old = this.over?.isConnected ? this.over : null;
      old?.dispatchEvent(this.mouse('mouseout', 0, at));
      at?.dispatchEvent(this.mouse('mouseover', 0, old));
      this.over = at;
    }
    if (L[2] || d[0] || d[1]) (at ?? window).dispatchEvent(this.mouse('mousemove', 0));
    if (R[2]) {
      this.scroll += R[1] * dt * 900;
      if (Math.abs(this.scroll) > 40) {
        at?.dispatchEvent(new WheelEvent('wheel', { bubbles: true, cancelable: true, deltaY: this.scroll, clientX: this.cx, clientY: this.cy }));
        for (let e: Element | null = at; e; e = e.parentElement) if (e.scrollHeight > e.clientHeight + 2 && /auto|scroll/.test(getComputedStyle(e).overflowY)) { e.scrollTop += this.scroll; break; }
        this.scroll = 0;
      }
    }
    for (const [b, btn] of [[A, 0], [RT, 0], [X, 2], [LT, 2]] as const) {
      if (hit(b) && at && !this.held) {
        this.held = { el: at, button: btn };
        at.dispatchEvent(new PointerEvent('pointerdown', { ...this.init(btn, now[LB] || now[RB]), pointerType: 'mouse' }));
        at.dispatchEvent(this.mouse('mousedown', btn, null, now[LB] || now[RB]));
        if (at instanceof HTMLInputElement || at instanceof HTMLTextAreaElement) at.focus();
      }
      if (off(b) && this.held?.button === btn) this.up();
    }
    if (hit(B) || hit(START)) this.hooks.key('Escape');
    if (hit(Y)) this.hooks.key('KeyE');
  }

  private up(): void {
    const h = this.held!;
    this.held = null;
    const at = document.elementFromPoint(this.cx, this.cy) ?? h.el;
    at.dispatchEvent(new PointerEvent('pointerup', { ...this.init(h.button), pointerType: 'mouse' }));
    at.dispatchEvent(this.mouse('mouseup', h.button));
    if (at === h.el && h.button === 0) at.dispatchEvent(this.mouse('click', 0));
  }

  private init(button: number, shiftKey = false): MouseEventInit {
    return { bubbles: true, cancelable: true, view: window, clientX: this.cx, clientY: this.cy, button, buttons: button === 2 ? 2 : 1, shiftKey };
  }
  private mouse(type: string, button: number, relatedTarget: Element | null = null, shift = false): MouseEvent {
    return new MouseEvent(type, { ...this.init(button, shift), relatedTarget });
  }
  private hide(): void { if (this.el) this.el.style.display = 'none'; if (this.held) this.up(); this.over = null; }
}
