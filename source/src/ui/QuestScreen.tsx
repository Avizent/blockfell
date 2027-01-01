import { useStore } from '../core/store';
import { ui } from './uiStore';
import { Button, Title } from './widgets';
import { engine } from '../engine/Engine';

/** 2.42: talking to a villager about a quest. */
export function QuestScreen() {
  const q = useStore(ui, (s) => s.quest), g = engine.game;
  if (!q || !g) return null;
  const trade = () => { const v = g.quests.talking; engine.closeOverlay(); if (v) engine.openTrade(v); };
  return (
    <div className="screen" data-testid="quest">
      <div className="overlay-dim" />
      <div className="col quest-page" style={{ position: 'relative' }}>
        <Title style={{ marginBottom: '2rem' }}>{q.name}</Title>
        <div className="shadow quest-text" data-testid="quest-text">{q.text}</div>
        {q.progress && <div className="shadow yellow" data-testid="quest-progress">{q.progress}</div>}
        <div className="shadow quest-reward" data-testid="quest-reward">Reward: {q.reward}</div>
        {q.state === 'offer' && <Button size="wide" testId="quest-accept" onClick={() => { g.quests.accept(); engine.closeOverlay(); }}>I'll do it!</Button>}
        {q.state === 'ready' && <Button size="wide" testId="quest-finish" onClick={() => { g.quests.finish(); engine.closeOverlay(); }}>Here you are</Button>}
        {q.trade && <Button size="wide" testId="quest-trade" onClick={trade}>Trade instead</Button>}
        {q.state === 'offer' ? <Button size="wide" testId="quest-decline" onClick={() => { g.quests.decline(); engine.closeOverlay(); }}>Not today</Button>
          : <Button size="wide" testId="quest-close" onClick={() => engine.closeOverlay()}>{q.state === 'ready' ? 'Later' : 'I\'m on it'}</Button>}
      </div>
    </div>
  );
}

/** Your quests, from the game menu. */
export function QuestLog() {
  const list = useStore(ui, (s) => s.quests), g = engine.game;
  const done = g?.progress.stats.quests_done ?? 0;
  return (
    <div className="screen" data-testid="quest-log">
      <div className="overlay-dim" />
      <div className="menu-header" style={{ position: 'relative' }}><Title>Quests</Title></div>
      <div className="col" style={{ position: 'relative', gap: '5rem', overflowY: 'auto' }}>
        {!list.length && <div className="shadow" style={{ textAlign: 'center', maxWidth: '260rem' }}>You have no quests. Look for a villager with a gold "!" over their head and use them, as you would to trade.</div>}
        {list.map((q) => (
          <div key={q.id} className="quest-row" data-testid={`quest-row-${q.id}`}>
            <div className="shadow yellow">{q.giver}{q.place ? `, ${q.place}` : ''}</div>
            <div className="shadow">{q.ask}</div>
            <div className="shadow" style={{ color: q.ready ? '#8be07a' : undefined }}>{q.line}</div>
            <div className="shadow quest-reward">Reward: {q.reward}</div>
            <Button size="small" testId={`quest-drop-${q.id}`} onClick={() => g?.quests.abandon(q.id)}>Give up this quest</Button>
          </div>
        ))}
        <div className="shadow" style={{ textAlign: 'center' }}>Quests done: {done}</div>
      </div>
      <div style={{ flex: 1 }} />
      <div className="menu-footer" style={{ position: 'relative' }}><Button testId="quest-log-done" onClick={() => ui.set({ overlay: 'pause' })}>Done</Button></div>
    </div>
  );
}

/** What you are in the middle of, down the side of the screen. */
export function QuestTrack() {
  const list = useStore(ui, (s) => s.quests), map = useStore(ui, (s) => !!s.mapHud);
  if (!list.length) return null;
  return (
    <div className="quest-track" data-testid="quest-track" style={{ top: map ? '32rem' : '6rem' }}>
      {list.map((q) => <div key={q.id} className={q.ready ? 'ready' : undefined}>{q.ready ? '? ' : '- '}{q.line}</div>)}
    </div>
  );
}
