/**
 * 2.43 fix: a tap on the game can open a page (a villager, a chest...). The browser sends the mouse click that goes
 * with that tap a moment later, and by then a button may be under the finger, which pressed itself. A click whose
 * touch began on the game itself is only let through to the game's own controls.
 */
export function stopGhostClicks(): void {
  let from: Element | null = null;
  window.addEventListener('pointerdown', (e) => { from = e.pointerType !== 'mouse' && e.target instanceof Element ? e.target : null; }, true);
  for (const t of ['mousedown', 'mouseup', 'click'] as const) {
    window.addEventListener(t, (e) => {
      if (!e.isTrusted || !from || !from.closest('.touch-controls') || !(e.target instanceof Node) || e.target.contains(from)) return;
      e.stopPropagation();
      e.preventDefault();
    }, true);
  }
}
