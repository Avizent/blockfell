import { useStore } from '../core/store';
import { ui } from './uiStore';
import { Button, Title } from './widgets';
import { engine } from '../engine/Engine';
import { COURSES } from '../game/Races';

/** 2.41: a Race Post: choose a course. */
export function RaceScreen() {
  const r = useStore(ui, (s) => s.race), g = engine.game;
  if (!r || !g) return null;
  return (
    <div className="screen" data-testid="race">
      <div className="overlay-dim" />
      <div className="col" style={{ position: 'relative', margin: 'auto', gap: '5rem' }}>
        <Title style={{ marginBottom: '6rem' }}>Dragon Races</Title>
        {COURSES.map((c) => <Button key={c.id} size="wide" testId={`race-${c.id}`} onClick={() => { g.races.set(c.id); engine.closeOverlay(); }}>{c.name}: {c.rings} rings{r.best[c.id] ? ` (${r.best[c.id]!.time}, ${r.best[c.id]!.medal})` : ''}</Button>)}
        {r.set && <Button size="wide" testId="race-clear" onClick={() => { g.races.clear(); engine.closeOverlay(); }}>Take the rings down</Button>}
        <div className="shadow" style={{ textAlign: 'center', maxWidth: '230rem' }}>Ride a dragon (or glide) through the gold ring to start the clock. When you beat your best, its ghost flies with you next time.</div>
        <Button size="wide" testId="race-cancel" onClick={() => engine.closeOverlay()}>Cancel</Button>
      </div>
    </div>
  );
}
