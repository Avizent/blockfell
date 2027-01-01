import { useStore } from '../core/store';
import { ui, type BattleFighter } from './uiStore';
import { Button } from './widgets';
import { engine } from '../engine/Engine';
import { ELEMENT_NAME, type Element, effectiveness } from '../entities/Elements';
import { getItem } from '../inventory/ItemRegistry';

const COLOR: Record<Element, string> = { fire: '#e8643c', water: '#4a90e2', grass: '#5aa63c', electric: '#e0b020', ice: '#7cc8e0', stone: '#a08c70', air: '#a4a8dc' };

function Card({ f, side }: { f: BattleFighter; side: 'mine' | 'foe' }) {
  const part = f.hp / f.max;
  return (
    <div className={`battle-card ${side}`} data-testid={`battle-${side}`}>
      <div className="battle-row"><span className="shadow">{f.name}</span><span className="shadow">Lv {f.level}</span></div>
      <div className="battle-bar"><div style={{ width: `${part * 100}%`, background: part > 0.5 ? '#58c04a' : part > 0.22 ? '#e8b83a' : '#d8483a' }} /></div>
      <div className="battle-row small"><span className="battle-el" style={{ background: COLOR[f.element as Element] }}>{ELEMENT_NAME[f.element as Element]}</span><span className="shadow">{f.hp}/{f.max}{f.braced ? '  Braced' : f.sharp ? '  Ready' : ''}</span></div>
    </div>
  );
}

/** 2.40: a Wildling battle. The creatures themselves stand in the world behind this. */
export function BattleScreen() {
  const b = useStore(ui, (s) => s.battle);
  const g = engine.game;
  if (!b || !g) return null;
  const s = effectiveness(b.mine.element as Element, b.foe.element as Element), q = g.battles, others = b.team.filter((t) => !t.out);
  return (
    <div className="screen battle" data-testid="battle">
      <div className="battle-top"><Card f={b.mine} side="mine" /><Card f={b.foe} side="foe" /></div>
      {b.foesLeft > 0 && <div className="battle-left shadow">{b.foesLeft} more to come</div>}
      <div style={{ flex: 1 }} />
      <div className="battle-box">
        <div className="battle-log" data-testid="battle-log">{b.log.map((l, i) => <div key={i} className="shadow" style={{ opacity: i === b.log.length - 1 ? 1 : 0.65 }}>{l}</div>)}</div>
        {b.over ? <div className="battle-moves"><Button testId="battle-done" onClick={() => q.run()}>Done</Button></div> : (
          <div className="battle-moves">
            <Button testId="battle-element" disabled={!b.turn} onClick={() => q.move('element')}>{b.move}{s > 1 ? ': strong' : s < 1 ? ': weak' : ''}</Button>
            <Button testId="battle-knock" disabled={!b.turn} onClick={() => q.move('knock')}>Headbutt</Button>
            <Button testId="battle-brace" disabled={!b.turn} onClick={() => q.move('brace')}>Brace</Button>
            {b.wild && <Button testId="battle-orb" disabled={!b.turn || !b.orb} onClick={() => q.throwOrb()}>{b.orb ? `Throw ${getItem(b.orb).name}` : 'No orbs'}</Button>}
            {others.map((t) => <Button key={t.i} testId={`battle-swap-${t.i}`} disabled={!b.turn || t.hp <= 0} onClick={() => q.swap(t.i)}>{t.hp > 0 ? `Swap: ${t.name} ${t.level}` : `${t.name} is resting`}</Button>)}
            <Button testId="battle-run" disabled={!b.turn} onClick={() => q.run()}>Stop</Button>
          </div>
        )}
      </div>
    </div>
  );
}
