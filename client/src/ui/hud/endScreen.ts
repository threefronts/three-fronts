import { endMatch, newMedalsHtml } from '../career';
import type { Ctx } from '../ctx';
import { showReport } from '../report';
import { backToMenu, playAgain } from '../session';
import { watchReplay } from '../saves';

export class EndScreen {
  constructor(private ctx: Ctx) {}

  show(win: boolean) {
    const c = this.ctx, medals = c.spectate ? [] : endMatch(c.client, c.me, win);
    void showReport(c, { title: win ? 'Victory' : 'Defeat', color: win ? '#6cf29a' : '#ff6b5a', sub: `After-action report · ${c.client.mapName} · ${Math.floor(c.client.time / 60)}m ${Math.floor(c.client.time % 60)}s` }, [
      { id: 'watch', label: 'Keep watching', run: () => (document.getElementById('screen')!.style.display = 'none') },
      { id: 'mmenu', label: 'Main menu', run: backToMenu },
      { id: 'replay', label: 'Watch replay', run: () => void watchReplay() },
      { id: 'again', label: 'Play again', cta: true, run: playAgain },
    ], newMedalsHtml(medals));
  }
}
