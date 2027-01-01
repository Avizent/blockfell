import { useEffect } from 'react';
import { useStore } from './core/store';
import { ui } from './ui/uiStore';
import { TitleScreen, WorldSelect, CreateWorld, EditWorld, LoadingScreen, QuitScreen, ImportWorld, CloudScreen } from './ui/Menus';
import { TheEnd } from './ui/TheEnd';
import { TuneEditor } from './ui/TuneEditor';
import { OptionsScreen, PauseMenu, DeathScreen, AdvancementsScreen, StatsScreen, LedgerScreen, SleepScreen, SignEditor, MapScreen, NameTagScreen } from './ui/GameMenus';
import { HUD, Toasts } from './ui/HUD';
import { SurvivalInventory, CraftingTableScreen, ChestScreen, BagScreen, TreeScreen, FurnaceScreen, BrewingScreen, CreativeScreen, RuneTableScreen, TradeScreen } from './ui/InventoryUI';
import { QuestLog, QuestScreen } from './ui/QuestScreen';
import { RaceScreen } from './ui/RaceScreen';
import { BattleScreen } from './ui/BattleScreen';
import { engine } from './engine/Engine';
import { TouchControls, RotateHint } from './ui/TouchControls';

export function App() {
  const screen = useStore(ui, (s) => s.screen);
  const overlay = useStore(ui, (s) => s.overlay);

  useEffect(() => {
    // blur the live panorama behind menus; hide it on the loading screen
    const cls = document.body.classList;
    cls.toggle('canvas-blur', screen === 'title' || screen === 'worlds' || screen === 'import' || screen === 'options' || screen === 'cloud');
    cls.toggle('canvas-hidden', screen === 'loading' || screen === 'create' || screen === 'edit' || screen === 'quit');
  }, [screen]);

  useEffect(() => { engine.updateFocus(); }, [screen, overlay]);

  return (
    <div className="ui-root">
      {screen === 'title' && <TitleScreen />}
      {screen === 'worlds' && <WorldSelect />}
      {screen === 'import' && <ImportWorld />}
      {screen === 'cloud' && <CloudScreen />}
      {screen === 'create' && <CreateWorld />}
      {screen === 'edit' && <EditWorld />}
      {screen === 'options' && <OptionsScreen />}
      {screen === 'loading' && <LoadingScreen />}
      {screen === 'quit' && <QuitScreen />}
      {screen === 'game' && (
        <>
          <HUD />
          {overlay === 'pause' && <PauseMenu />}
          {overlay === 'options' && <OptionsScreen />}
          {overlay === 'advancements' && <AdvancementsScreen />}
          {overlay === 'stats' && <StatsScreen />}
          {overlay === 'ledger' && <LedgerScreen />}
          {overlay === 'death' && <DeathScreen />}
          {overlay === 'theend' && <TheEnd onDone={() => engine.finishTheEnd()} />}
          {overlay === 'inventory' && <SurvivalInventory />}
          {overlay === 'crafting' && <CraftingTableScreen />}
          {overlay === 'chest' && <ChestScreen />}
          {overlay === 'bag' && <BagScreen />}
          {overlay === 'launcher' && <BagScreen title="Launcher" />}
          {overlay === 'quest' && <QuestScreen />}
          {overlay === 'quests' && <QuestLog />}
          {overlay === 'race' && <RaceScreen />}
          {overlay === 'battle' && <BattleScreen />}
          {overlay === 'collector' && <BagScreen title="Collector" />}
          {overlay === 'tree' && <TreeScreen />}
          {overlay === 'furnace' && <FurnaceScreen />}
          {overlay === 'brewing' && <BrewingScreen />}
          {overlay === 'creative' && <CreativeScreen />}
          {overlay === 'runes' && <RuneTableScreen />}
          {overlay === 'trade' && <TradeScreen />}
          {overlay === 'sleep' && <SleepScreen />}
          {overlay === 'sign' && <SignEditor />}
          {overlay === 'tune' && <TuneEditor />}
          {overlay === 'nametag' && <NameTagScreen />}
          {overlay === 'map' && <MapScreen />}
          <TouchControls />
        </>
      )}
      <RotateHint />
      {screen !== 'game' && <Toasts />}
    </div>
  );
}
