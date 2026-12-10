import * as THREE from 'three';
import { RADIO_MODE_COLORS, RadioMode, RadioModeFilter, SiteTier } from '../presets/siteConfig';
import { VtrAgent } from '../systems/VtrFleet';

const modes: RadioMode[] = ['TMO', 'DMO', 'REPEATER', 'GATEWAY'];
const content = {
  TMO: {
    label: 'MODO TMO • VTR ↔ ERB',
    route: 'VTR ↔ Torre SBS ↔ Rede',
    tower: 'Sim',
    detail: 'A ERB dá cobertura ampla, acesso ao despacho central e handover automático entre estações.',
  },
  DMO: {
    label: 'MODO DMO • VTR ↔ VTR',
    route: 'VTR ↔ VTR',
    tower: 'Não',
    detail: 'Comunicação direta entre rádios. Funciona fora da cobertura da ERB e em ocorrências locais.',
  },
  REPEATER: {
    label: 'MODO REPEATER • REPETIDORA DMO',
    route: 'VTR A ↔ VTR Repetidora ↔ VTR B',
    tower: 'Não',
    detail: 'Uma viatura retransmite o DMO entre duas VTRs sem visada direta. O trecho tracejado indica o enlace direto bloqueado.',
  },
  GATEWAY: {
    label: 'MODO GATEWAY • DMO ↔ TMO',
    route: 'VTR em sombra ↔ VTR Gateway ↔ Torre SBS',
    tower: 'Apenas via Gateway',
    detail: 'Uma viatura com sinal converte o DMO local em TMO e dá às VTRs em sombra acesso à rede central.',
  },
};
const roles = {
  TMO: 'Patrulha TMO',
  DMO_PAIR: 'Comboio DMO',
  REPEATER_HUB: 'VTR Repetidora',
  REPEATER_END: 'Terminal DMO',
  GATEWAY_HUB: 'VTR Gateway',
  GATEWAY_END: 'Terminal em sombra',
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
    x: number;
    y: number;
  }> = [];
  private readonly modeButtons = new Map<RadioModeFilter, HTMLButtonElement>();
  private width = window.innerWidth;
  private height = window.innerHeight;
  private mode: RadioModeFilter = 'ALL';
  private followed: VtrAgent | null = null;
  private lastTower: SiteTier | undefined;
  private lastConnectedTower: SiteTier | undefined;
  private handoverFrom: SiteTier | undefined;
  private handoverUntil = 0;
  private towerStatusReady = false;
  private elapsed = 0;
  private visible = false;

  constructor(agents: readonly VtrAgent[], private readonly actions: RadioModeHudActions) {
    this.root.className = 'radio-hud';
    this.root.setAttribute('aria-label', 'Modos operacionais TETRA');
    this.overlay.className = 'radio-labels';
    this.nav.className = 'radio-nav';
    this.nav.setAttribute('role', 'group');
    this.nav.setAttribute('aria-label', 'Filtrar ligações TETRA');

    const title = document.createElement('span');
    title.className = 'radio-nav-title';
    title.textContent = 'TETRA';
    this.nav.append(title);
    for (const mode of ['ALL', ...modes] as const) {
      const button = document.createElement('button');
      button.type = 'button';
      button.dataset.radioMode = mode;
      button.textContent = mode === 'ALL' ? 'TODOS' : mode;
      if (mode !== 'ALL') button.style.setProperty('--radio-accent', color(mode));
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
    this.stop.textContent = '← Parar de seguir e voltar à SBS';
    this.stop.addEventListener('click', actions.onStop);
    const dependency = document.createElement('p');
    dependency.className = 'radio-dependency';
    dependency.append('Depende da torre (ERB)? ', this.tower);
    this.card.append(this.modeHeading, this.route, dependency, this.detail, this.units, this.status);
    this.root.append(this.stop, this.nav, this.card);

    const represented = new Set<string>();
    for (const agent of agents) {
      const label = document.createElement('button');
      label.type = 'button';
      label.hidden = true;
      label.className = 'radio-label';
      label.style.setProperty('--radio-accent', color(agent.radioMode));
      label.textContent = content[agent.radioMode].label;
      label.setAttribute('aria-label', `Acompanhar VTR ${agent.id} · ${roles[agent.role]}`);
      label.dataset.vtrId = agent.id;
      const select = () => actions.onSelectVtr(agent.id);
      label.addEventListener('click', select);
      this.overlay.append(label);

      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'radio-unit';
      button.dataset.vtrId = agent.id;
      button.textContent = agent.id;
      button.title = roles[agent.role];
      button.setAttribute('aria-label', `Acompanhar VTR ${agent.id} · ${roles[agent.role]}`);
      button.addEventListener('click', select);
      this.units.append(button);

      const representative = agent.role === 'REPEATER_HUB' || agent.role === 'GATEWAY_HUB' ||
        (agent.role !== 'REPEATER_END' && agent.role !== 'GATEWAY_END' && !represented.has(agent.pairGroupId));
      if (representative) represented.add(agent.pairGroupId);
      this.entries.push({ agent, button, label, representative, x: -1, y: -1 });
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
    this.overlay.hidden = !visible;
  }

  setMode(mode: RadioModeFilter): void {
    this.mode = mode;
    for (const [id, button] of this.modeButtons) {
      button.setAttribute('aria-pressed', String(id === mode));
    }
    this.card.hidden = mode === 'ALL';
    if (mode === 'ALL') return;
    const info = content[mode];
    this.card.style.setProperty('--radio-accent', color(mode));
    this.modeHeading.textContent = `Modo ${mode}`;
    this.route.textContent = info.route;
    this.tower.textContent = info.tower;
    this.detail.textContent = info.detail;
    for (const entry of this.entries) entry.button.hidden = entry.agent.radioMode !== mode;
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
    const local = contacts.length ? ` · Enlace local com ${contacts.join(' e ')}` : '';
    this.status.textContent = `${agent.id} · ${roles[agent.role]}${local}`;
  }

  update(camera: THREE.Camera, elapsed: number): void {
    this.elapsed = elapsed;
    if (!this.visible) return;
    camera.updateMatrixWorld();
    for (const entry of this.entries) {
      const agent = entry.agent;
      const position = agent.position;
      const distanceLimit = this.mode === 'ALL' ? 115 : 220;
      if ((this.mode !== 'ALL' && this.mode !== agent.radioMode) ||
          (this.mode === 'ALL' && !entry.representative) ||
          camera.position.distanceToSquared(position) > distanceLimit * distanceLimit) {
        entry.label.hidden = true;
        continue;
      }
      this.projected.set(position.x, position.y + 3.2, position.z).project(camera);
      const x = Math.round((this.projected.x + 1) * this.width * 0.5);
      const y = Math.round((1 - this.projected.y) * this.height * 0.5);
      entry.label.hidden = this.projected.z < -1 || this.projected.z > 1 ||
        x < 75 || x > this.width - 75 || y < 68 || y > this.height - 28;
      if (entry.label.hidden || (entry.x === x && entry.y === y)) continue;
      entry.x = x;
      entry.y = y;
      entry.label.style.transform = `translate3d(${x}px, ${y}px, 0) translate(-50%, -100%)`;
    }
    const agent = this.followed;
    if (!agent || (agent.radioMode !== 'TMO' && agent.radioMode !== 'GATEWAY')) return;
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
    const network = tower
      ? this.handoverFrom ? `Handover ERB ${this.handoverFrom} → ${tower}` : `ERB ${tower} conectada`
      : 'Fora da cobertura da ERB';
    const gateway = agent.role === 'GATEWAY_END' ? ' · Via VTR Gateway' : '';
    this.status.textContent = `${agent.id} · ${network}${gateway}`;
  }

  dispose(): void {
    window.removeEventListener('resize', this.resize);
    this.overlay.remove();
    this.root.remove();
  }
}
