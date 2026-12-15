import type { Ctx } from './ctx';
import { Alerts } from './hud/alerts';
import { Chat } from './hud/chat';
import { CommandCard } from './hud/commandCard';
import { EndScreen } from './hud/endScreen';
import { GeneralPanel } from './hud/generalPanel';
import { Goals } from './hud/goals';
import { PauseMenu } from './hud/pauseMenu';
import { Perf } from './hud/perf';
import { ProductionQueue } from './hud/productionQueue';
import { QuickBars } from './hud/quickBars';
import { ResourceBar } from './hud/resourceBar';
import { Roster } from './hud/roster';
import { SelectionPanel } from './hud/selection';
import { Tooltip } from './hud/tooltip';

export { buildBlock } from './hud/rules';

export class Hud {
  root = document.getElementById('hud')!; private last = 0; private ended = false;
  private alerts: Alerts; private resourceBar: ResourceBar; private roster: Roster; private goals: Goals; private selection: SelectionPanel; private quickBars: QuickBars; private commandCard: CommandCard; private general: GeneralPanel; private chat: Chat; private queue: ProductionQueue; private perf: Perf; private endScreen: EndScreen; private pauseMenu: PauseMenu;
  mmCanvas!: HTMLCanvasElement;

  constructor(private ctx: Ctx) {
    this.root.innerHTML = `
      <div id="top" class="panel"></div><button id="menuBtn" class="panel" title="Menu (Esc)"><i></i><i></i><i></i></button><div id="hint"></div><div id="stamp"><b></b><span></span></div>
      <div id="roster" class="panel"></div>
      <div id="goals" class="panel"></div><div id="ovw" class="panel"><button data-o="hq" title="Jump to HQ (H)">⌂ HQ <kbd>H</kbd></button><button data-o="idle" title="Next idle builder (I)">⚒ Idle <b>0</b> <kbd>I</kbd></button><button data-o="army" title="Select all combat units (Shift+A)">⚔ Army <b>0</b> <kbd>⇧A</kbd></button><button data-o="wounded" title="Select wounded units">✚ Wnd <b>0</b></button></div><div id="mm" class="panel"><canvas></canvas></div>
      <div id="qbar" class="panel"></div><div id="gbar" class="panel"></div>
      <div id="sel" class="panel"></div><div id="chat" class="panel"></div><div id="queue" class="panel"></div>
      <div id="prod" class="panel"></div><div id="gen" class="panel"></div><div id="gtree" class="panel"></div><div id="tip"></div><div id="perf" class="panel"><div></div><canvas width="388" height="76"></canvas></div>`;
    const g = (id: string) => this.root.querySelector('#' + id) as HTMLElement;
    const tooltip = new Tooltip(ctx, g('tip'), this.root);
    this.alerts = new Alerts(ctx, g('hint'), g('stamp'));
    this.resourceBar = new ResourceBar(ctx, g('top'));
    this.roster = new Roster(ctx, g('roster'));
    this.goals = new Goals(ctx, g('goals'));
    this.selection = new SelectionPanel(ctx, g('sel'));
    this.quickBars = new QuickBars(ctx, g('qbar'), g('gbar'), g('ovw'));
    this.chat = new Chat(ctx, g('chat'));
    this.queue = new ProductionQueue(ctx, g('queue'));
    this.commandCard = new CommandCard(ctx, g('prod'), tooltip);
    this.general = new GeneralPanel(ctx, g('gen'), g('gtree'), tooltip);
    this.perf = new Perf(ctx, g('perf'));
    this.endScreen = new EndScreen(ctx);
    this.pauseMenu = new PauseMenu(ctx);
    g('menuBtn').onclick = () => ctx.menu(true);
    this.mmCanvas = g('mm').querySelector('canvas')!;
  }

  handleEvents(events: Parameters<Alerts['handleEvents']>[0]) { this.alerts.handleEvents(events); }

  setMenu(open: boolean) { this.pauseMenu.setOpen(open); }

  update(now: number, fps: number, extra: string, frameMs: number) {
    const c = this.ctx, cl = c.client, me = cl.players[c.me]; if (!me) return;
    this.alerts.updateHint(); this.perf.sample(frameMs);
    if (now - this.last < 100) return; this.last = now;
    this.goals.update(); this.resourceBar.update(); this.roster.update(); this.commandCard.update(); this.general.update(); this.selection.update(); this.quickBars.update(); this.chat.update(); this.queue.update(); this.perf.update(extra);
    void fps;
    if (!this.ended && !cl.mission && (cl.winner !== -2 || me.defeated)) { this.ended = true; this.endScreen.show(cl.winner === me.team); }
  }
}
