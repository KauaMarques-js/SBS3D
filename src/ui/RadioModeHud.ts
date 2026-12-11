import * as THREE from 'three';
import { RADIO_MODE_COLORS, RadioMode, RadioModeFilter, SiteTier } from '../presets/siteConfig';
import { VtrAgent } from '../systems/VtrFleet';

const modes: RadioMode[] = ['TMO', 'DMO', 'REPEATER', 'GATEWAY'];
const content = {
  TMO: {
    route: 'VTR e terminal fixo ↔ Torre SBS',
    tower: 'Sim',
    detail: 'A rede conecta as viaturas e os terminais fixos das unidades à central. No SISPen, o terminal fica no posto da Polícia Penal dentro do presídio. Em deslocamento, a viatura troca de torre automaticamente.',
  },
  DMO: {
    route: 'VTR ↔ VTR',
    tower: 'Não',
    detail: 'Os rádios das viaturas se comunicam diretamente a curta distância, inclusive fora da cobertura da torre ou durante uma falha da rede.',
  },
  REPEATER: {
    route: 'Viatura A ↔ Viatura repetidora ↔ Viatura B',
    tower: 'Não',
    detail: 'A viatura repetidora recebe e retransmite o sinal em DMO para ampliar o alcance local ou contornar obstáculos, como prédios e morros. As demais viaturas continuam em DMO.',
  },
  GATEWAY: {
    route: 'Viatura sem sinal ↔ Viatura ponte ↔ Torre de rádio',
    tower: 'Sim, pela viatura ponte',
    detail: 'Na área de cobertura, a viatura ponte recebe em DMO o sinal das equipes sem acesso à torre e usa TMO para conectá-las à central. Os dois trechos funcionam nos dois sentidos.',
  },
};
const roles = {
  TMO: 'TMO • Pela torre',
  DMO_PAIR: 'DMO • Direto entre VTRs',
  REPEATER_HUB: 'REPEATER • VTR repetidora',
  REPEATER_END: 'DMO • Via repetidora',
  GATEWAY_HUB: 'GATEWAY • VTR ponte',
  GATEWAY_END: 'DMO • Via viatura ponte',
};
const color = (mode: RadioMode) => `#${RADIO_MODE_COLORS[mode].toString(16).padStart(6, '0')}`;

interface RadioModeHudActions {
  onMode(mode: RadioModeFilter): void;
  onSelectVtr(id: string): void;
  onStop(): void;
  getTower(agent: VtrAgent): SiteTier | undefined;
}

export class RadioModeHud {
  private readonly root = document.createElement('section');
  private readonly overlay = document.createElement('div');
  private readonly nav = document.createElement('div');
  private readonly card = document.createElement('article');
  private readonly modeHeading = document.createElement('h2');
  private readonly route = document.createElement('p');
  private readonly tower = document.createElement('span');
  private readonly detail = document.createElement('p');
  private readonly units = document.createElement('div');
  private readonly status = document.createElement('p');
  private readonly stop = document.createElement('button');
  private readonly projected = new THREE.Vector3();
  private readonly entries: Array<{
    agent: VtrAgent;
    label: HTMLButtonElement;
    button: HTMLButtonElement;
    representative: boolean;
    bridge: boolean;
    x: number;
    y: number;
    width: number;
    height: number;
    shown: boolean;
  }> = [];
  private readonly modeButtons = new Map<RadioModeFilter, HTMLButtonElement>();
  private width = window.innerWidth;
  private height = window.innerHeight;
  private mode: RadioModeFilter = 'ALL';
  private followed: VtrAgent | null = null;
  private followDescription = '';
  private lastTower: SiteTier | undefined;
  private lastConnectedTower: SiteTier | undefined;
  private handoverFrom: SiteTier | undefined;
  private handoverUntil = 0;
  private towerStatusReady = false;
  private elapsed = 0;
  private visible = false;
  private inspecting = false;

  constructor(agents: readonly VtrAgent[], private readonly actions: RadioModeHudActions) {
    this.root.className = 'radio-hud';
    this.root.setAttribute('aria-label', 'Modos operacionais TETRA');
    this.overlay.className = 'radio-labels';
    this.nav.className = 'radio-nav';
    this.nav.setAttribute('role', 'group');
    this.nav.setAttribute('aria-label', 'Selecionar cenário de comunicação TETRA');

    const title = document.createElement('span');
    title.className = 'radio-nav-title';
    title.textContent = 'TETRA';
    this.nav.append(title);
    for (const mode of ['ALL', ...modes] as const) {
      const button = document.createElement('button');
      button.type = 'button';
      button.dataset.radioMode = mode;
      button.classList.add('radio-mode-button');
      if (mode !== 'ALL') {
        button.style.setProperty('--radio-accent', color(mode));
        const indicator = document.createElement('span');
        indicator.className = 'radio-mode-indicator';
        indicator.setAttribute('aria-hidden', 'true');
        button.append(indicator);
      }
      button.append(document.createTextNode(({ ALL: 'Todos', TMO: 'TMO · Torre', DMO: 'DMO · Direto', REPEATER: 'Repeater · Repetidora', GATEWAY: 'Gateway · Ponte' })[mode]));
      button.addEventListener('click', () => actions.onMode(mode));
      this.modeButtons.set(mode, button);
      this.nav.append(button);
    }

    this.card.className = 'radio-card';
    this.route.className = 'radio-route';
    this.detail.className = 'radio-detail';
    this.status.className = 'radio-status';
    this.status.setAttribute('role', 'status');
    this.units.className = 'radio-units';
    this.units.setAttribute('aria-label', 'Viaturas do modo selecionado');
    this.stop.type = 'button';
    this.stop.className = 'radio-stop';
    this.stop.textContent = 'Sair do acompanhamento';
    this.stop.addEventListener('click', actions.onStop);
    const dependency = document.createElement('p');
    dependency.className = 'radio-dependency';
    dependency.append('Usa a torre? ', this.tower);
    this.card.append(this.modeHeading, this.route, dependency, this.detail, this.units, this.status);
    this.root.append(this.stop, this.nav, this.card);

    const represented = new Set<string>();
    for (const agent of agents) {
      const bridge = agent.role === 'REPEATER_HUB' || agent.role === 'GATEWAY_HUB';
      const terminal = agent.role === 'REPEATER_END' || agent.role === 'GATEWAY_END';
      const roleLabel = `${agent.id} · ${roles[agent.role]}`;
      const label = document.createElement('button');
      label.type = 'button';
      label.hidden = true;
      label.className = 'radio-label';
      label.style.setProperty('--radio-accent', color(agent.radioMode));
      label.textContent = roleLabel;
      label.setAttribute('aria-label', `Acompanhar VTR ${roleLabel}`);
      label.dataset.vtrId = agent.id;
      const select = () => actions.onSelectVtr(agent.id);
      label.addEventListener('click', select);
      this.overlay.append(label);

      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'radio-unit';
      button.dataset.vtrId = agent.id;
      button.textContent = bridge || terminal ? roleLabel : agent.id;
      button.title = roles[agent.role];
      button.setAttribute('aria-label', `Acompanhar VTR ${roleLabel}`);
      button.addEventListener('click', select);
      this.units.append(button);

      const representative = bridge || (!terminal && !represented.has(agent.pairGroupId));
      if (representative) represented.add(agent.pairGroupId);
      this.entries.push({ agent, button, label, representative, bridge, x: -1, y: -1, width: 0, height: 0, shown: false });
    }

    document.body.append(this.overlay, this.root);
    window.addEventListener('resize', this.resize);
    this.setVisible(false);
    this.setMode('ALL');
    this.setFollow(null);
  }

  private resize = () => {
    this.width = window.innerWidth;
    this.height = window.innerHeight;
  };

  setVisible(visible: boolean): void {
    this.visible = visible;
    this.root.hidden = !visible;
    this.overlay.hidden = !visible || this.inspecting;
  }

  setInspecting(inspecting: boolean): void {
    this.inspecting = inspecting;
    this.overlay.hidden = !this.visible || inspecting;
    this.card.hidden = inspecting || this.mode === 'ALL';
  }

  setMode(mode: RadioModeFilter): void {
    this.mode = mode;
    for (const [id, button] of this.modeButtons) {
      button.setAttribute('aria-pressed', String(id === mode));
    }
    this.card.hidden = this.inspecting || mode === 'ALL';
    if (mode === 'ALL') return;
    const info = content[mode];
    this.card.style.setProperty('--radio-accent', color(mode));
    this.modeHeading.textContent = ({ TMO: 'TMO — Pela torre', DMO: 'DMO — Direto entre viaturas', REPEATER: 'Repeater — Viatura repetidora', GATEWAY: 'Gateway — Viatura ponte' })[mode];
    this.route.textContent = info.route;
    this.tower.textContent = info.tower;
    this.detail.textContent = info.detail;
    for (const entry of this.entries) entry.button.hidden = entry.agent.scenario !== mode;
  }

  setFollow(agent: VtrAgent | null): void {
    this.followed = agent;
    this.towerStatusReady = false;
    this.handoverFrom = undefined;
    this.handoverUntil = 0;
    this.lastTower = undefined;
    this.lastConnectedTower = undefined;
    this.stop.hidden = !agent;
    this.status.hidden = !agent;
    for (const entry of this.entries) {
      entry.button.setAttribute('aria-pressed', String(entry.agent === agent));
    }
    if (!agent) return;
    const contacts = this.entries.filter((entry) =>
      entry.agent !== agent && entry.agent.pairGroupId === agent.pairGroupId &&
      (agent.role !== 'REPEATER_END' || entry.agent.role === 'REPEATER_HUB') &&
      (agent.role !== 'GATEWAY_END' || entry.agent.role === 'GATEWAY_HUB')
    ).map((entry) => entry.agent.id);
    const local = contacts.length ? ` · Comunicação local com ${contacts.join(' e ')}` : '';
    this.followDescription = `${agent.id} · ${roles[agent.role]}${local}`;
    this.status.textContent = `Acompanhando ${this.followDescription} · Arraste para girar a câmera`;
  }

  update(camera: THREE.Camera, elapsed: number): void {
    this.elapsed = elapsed;
    if (!this.visible || this.inspecting) return;
    camera.updateMatrixWorld();
    const distanceLimit = this.mode === 'ALL' ? 115 : 220;
    for (const entry of this.entries) entry.shown = false;
    // Mantém a ponte identificada quando os terminais e a ponte disputam espaço.
    for (const entry of this.entries) {
      if (entry.bridge) this.placeLabel(entry, camera, distanceLimit);
    }
    const followedEntry = this.followed && this.entries.find(this.isFollowed);
    if (followedEntry && !followedEntry.bridge) this.placeLabel(followedEntry, camera, distanceLimit);
    for (const entry of this.entries) {
      if (!entry.bridge && entry !== followedEntry) this.placeLabel(entry, camera, distanceLimit);
      entry.label.hidden = !entry.shown;
    }
    const agent = this.followed;
    if (!agent || (agent.scenario !== 'TMO' && agent.scenario !== 'GATEWAY')) return;
    const tower = this.actions.getTower(agent);
    const changed = !this.towerStatusReady || tower !== this.lastTower;
    if (changed && tower && this.lastConnectedTower && tower !== this.lastConnectedTower) {
      this.handoverFrom = this.lastConnectedTower;
      this.handoverUntil = this.elapsed + 4;
    }
    const expired = this.handoverFrom && this.elapsed >= this.handoverUntil;
    if (!changed && !expired) return;
    if (expired || !tower) this.handoverFrom = undefined;
    this.lastTower = tower;
    if (tower) this.lastConnectedTower = tower;
    this.towerStatusReady = true;
    const terminal = agent.role === 'GATEWAY_END';
    const network = tower
      ? this.handoverFrom ? `troca automática de torre ${this.handoverFrom} → ${tower}` : `conectada à torre ${tower}`
      : 'sem sinal da torre';
    this.status.textContent = `Acompanhando ${this.followDescription} · ${terminal ? 'Viatura ponte: ' : ''}${network} · Arraste para girar a câmera`;
  }

  private isFollowed = (entry: RadioModeHud['entries'][number]): boolean => entry.agent === this.followed;

  private placeLabel(entry: RadioModeHud['entries'][number], camera: THREE.Camera, distanceLimit: number): void {
    const { agent, label } = entry;
    if ((this.mode !== 'ALL' && this.mode !== agent.scenario) ||
        (this.mode === 'ALL' && !entry.representative && agent !== this.followed) ||
        camera.position.distanceToSquared(agent.position) > distanceLimit * distanceLimit) return;
    this.projected.copy(agent.antennaPosition);
    this.projected.y += 0.8;
    this.projected.applyMatrix4(camera.matrixWorldInverse);
    if (this.projected.z >= 0) return;
    this.projected.applyMatrix4(camera.projectionMatrix);
    if (this.projected.z < -1 || this.projected.z > 1) return;
    const x = Math.round((this.projected.x + 1) * this.width * 2) / 4;
    const y = Math.round((1 - this.projected.y) * this.height * 2) / 4;
    if (!entry.width) {
      label.hidden = false;
      entry.width = label.offsetWidth;
      entry.height = label.offsetHeight;
    }
    if (x < entry.width / 2 || x > this.width - entry.width / 2 ||
        y < 42 + entry.height || y > this.height - 16) return;
    for (const other of this.entries) {
      if (other.shown && Math.abs(x - other.x) < (entry.width + other.width) / 2 + 4 &&
          y - entry.height < other.y + 4 && y > other.y - other.height - 4) return;
    }
    entry.shown = true;
    if (entry.x === x && entry.y === y) return;
    entry.x = x;
    entry.y = y;
    label.style.transform = `translate3d(${x}px, ${y}px, 0) translate(-50%, -100%)`;
  }

  dispose(): void {
    window.removeEventListener('resize', this.resize);
    this.overlay.remove();
    this.root.remove();
  }
}
