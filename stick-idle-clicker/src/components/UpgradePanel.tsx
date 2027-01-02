import { useEffect, useState } from 'react';
import { registerDrawerBackHandler } from '../utils/backNavigation';
import { useGameState } from '../utils/useGameState';
import { ChallengeMasterTab } from './ChallengeMasterTab';
import { DojoTab } from './DojoTab';
import { LoadoutBar } from './LoadoutBar';
import { SettingsTab } from './SettingsTab';
import { StatHeader } from './StatHeader';
import { StylesTab } from './StylesTab';
import { UpgradesTab } from './UpgradesTab';
import { WeaponsTab } from './WeaponsTab';

type MenuId = 'upgrades' | 'challenge' | 'settings';
type TabId = 'upgrades' | 'styles' | 'weapons' | 'dojo';

const MENU: { id: MenuId; label: string }[] = [
  { id: 'upgrades', label: 'Upgrades' },
  { id: 'challenge', label: 'Challenge Master' },
  { id: 'settings', label: 'Settings' },
];

const TABS: { id: TabId; label: string }[] = [
  { id: 'upgrades', label: 'Upgrades' },
  { id: 'styles', label: 'Styles' },
  { id: 'weapons', label: 'Weapons' },
  { id: 'dojo', label: 'Dojo' },
];

/**
 * Bottom 60% of the screen: stats, the main menu (Upgrades sub menu with
 * Upgrades / Styles / Weapons / Dojo, Challenge Master and Settings) and the
 * scrollable idle panel.
 */
export function UpgradePanel() {
  const game = useGameState();
  const [menu, setMenu] = useState<MenuId>('upgrades');
  const [tab, setTab] = useState<TabId>('upgrades');
  const dojoUnlocked = game.isDojoUnlocked();
  // The Dojo sub tab only appears once Stage 25 or 2 Black Belts are reached.
  const tabs = TABS.filter((entry) => entry.id !== 'dojo' || dojoUnlocked);
  const badges: Record<TabId, boolean> = {
    upgrades: false,
    styles: game.hasAffordableUnlock('styles'),
    weapons: game.hasAffordableUnlock('weapons'),
    dojo: dojoUnlocked && game.hasDojoAction(),
  };
  const activeTab: TabId = tab === 'dojo' && !dojoUnlocked ? 'upgrades' : tab;
  useEffect(() => {
    return registerDrawerBackHandler(() => {
      if (menu !== 'upgrades') {
        setMenu('upgrades');
        setTab('upgrades');
        return true;
      }
      if (activeTab !== 'upgrades') {
        setTab('upgrades');
        return true;
      }
      return false;
    });
  }, [menu, activeTab]);
  const menuBadges: Record<MenuId, boolean> = {
    upgrades: badges.styles || badges.weapons || badges.dojo,
    challenge: game.getUnclaimedRewardCount() > 0 || Boolean(game.getBossFarm()?.challengeAvailable),
    settings: false,
  };

  return (
    <section className="panel">
      <StatHeader />
      <LoadoutBar />
      <nav className="tabs main-tabs" role="tablist" aria-label="Main menu">
        {MENU.map((entry) => {
          const selected = menu === entry.id;
          return (
            <button
              key={entry.id}
              type="button"
              role="tab"
              id={`menu-${entry.id}`}
              aria-selected={selected}
              aria-controls={`menu-panel-${entry.id}`}
              className={`tab ${selected ? 'tab-active' : ''}`}
              onClick={() => setMenu(entry.id)}
              data-testid={`menu-${entry.id}`}
            >
              {entry.label}
              {menuBadges[entry.id] && <span className="tab-badge" title="Something new is available" />}
            </button>
          );
        })}
      </nav>
      <div
        className="tab-body"
        role="tabpanel"
        id={`menu-panel-${menu}`}
        aria-labelledby={`menu-${menu}`}
      >
        {menu === 'upgrades' && (
          <>
            <nav className="tabs sub-tabs" role="tablist" aria-label="Upgrades menu">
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
            <div role="tabpanel" id={`panel-${activeTab}`} aria-labelledby={`tab-${activeTab}`}>
              {activeTab === 'upgrades' && <UpgradesTab />}
              {activeTab === 'styles' && <StylesTab />}
              {activeTab === 'weapons' && <WeaponsTab />}
              {activeTab === 'dojo' && <DojoTab />}
            </div>
          </>
        )}
        {menu === 'challenge' && <ChallengeMasterTab />}
        {menu === 'settings' && <SettingsTab />}
      </div>
    </section>
  );
}
