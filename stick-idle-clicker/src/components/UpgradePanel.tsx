import { useState } from 'react';
import { useGameState } from '../utils/useGameState';
import { DojoTab } from './DojoTab';
import { LoadoutBar } from './LoadoutBar';
import { StatHeader } from './StatHeader';
import { StylesTab } from './StylesTab';
import { UpgradesTab } from './UpgradesTab';
import { WeaponsTab } from './WeaponsTab';

type TabId = 'upgrades' | 'styles' | 'weapons' | 'dojo';

const TABS: { id: TabId; label: string }[] = [
  { id: 'upgrades', label: 'Upgrades' },
  { id: 'styles', label: 'Styles' },
  { id: 'weapons', label: 'Weapons' },
  { id: 'dojo', label: 'Dojo' },
];

/** Bottom 60% of the screen: stats, tabs and the scrollable idle panel. */
export function UpgradePanel() {
  const game = useGameState();
  const [tab, setTab] = useState<TabId>('upgrades');
  const dojoUnlocked = game.isDojoUnlocked();
  // The Dojo tab only appears once Stage 25 or 2 Black Belts are reached.
  const tabs = TABS.filter((entry) => entry.id !== 'dojo' || dojoUnlocked);
  const badges: Record<TabId, boolean> = {
    upgrades: false,
    styles: game.hasAffordableUnlock('styles'),
    weapons: game.hasAffordableUnlock('weapons'),
    dojo: dojoUnlocked && game.hasDojoAction(),
  };
  const activeTab: TabId = tab === 'dojo' && !dojoUnlocked ? 'upgrades' : tab;

  return (
    <section className="panel">
      <StatHeader />
      <LoadoutBar />
      <nav className="tabs" role="tablist" aria-label="Idle panel">
        {tabs.map((entry) => {
          const selected = activeTab === entry.id;
          return (
            <button
              key={entry.id}
              type="button"
              role="tab"
              id={`tab-${entry.id}`}
              aria-selected={selected}
              aria-controls={`panel-${entry.id}`}
              className={`tab ${selected ? 'tab-active' : ''}`}
              onClick={() => setTab(entry.id)}
              data-testid={`tab-${entry.id}`}
            >
              {entry.label}
              {badges[entry.id] && <span className="tab-badge" title="Something can be unlocked" />}
            </button>
          );
        })}
      </nav>
      <div
        className="tab-body"
        role="tabpanel"
        id={`panel-${activeTab}`}
        aria-labelledby={`tab-${activeTab}`}
      >
        {activeTab === 'upgrades' && <UpgradesTab />}
        {activeTab === 'styles' && <StylesTab />}
        {activeTab === 'weapons' && <WeaponsTab />}
        {activeTab === 'dojo' && <DojoTab />}
      </div>
    </section>
  );
}
