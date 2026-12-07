import gsap from 'gsap';
import { EquipmentSnapshot } from '../core/EquipmentSnapshotter';
import { SBS_EASES } from '../core/gsapSetup';
import { EquipmentId, EquipmentSpec, getEquipmentById } from '../data/sbsEquipment';

export interface DetailViewCallbacks {
  onClose: () => void;
  onSelectConnected: (id: EquipmentId) => void;
}

/**
 * Ficha Técnica Expandida ("Saiba mais"):
 * - Galeria multi-ângulo (Vista Frontal, Vista Lateral, Perspectiva / Traseira) gerada do 3D real
 * - Visão detalhada, destaques construtivos, ficha técnica em grade e atalhos para peças conectadas
 * - Transições fluidas em GSAP com limpeza automática e suporte a tecla ESC
 */
export class EquipmentDetailView {
  private readonly overlayEl: HTMLElement;
  private readonly sheetEl: HTMLElement;
  private readonly badgeEl: HTMLElement;
  private readonly subtitleEl: HTMLElement;
  private readonly titleEl: HTMLElement;
  private readonly closeBtn: HTMLButtonElement;
  private readonly mainImgEl: HTMLImageElement;
  private readonly captionEl: HTMLElement;
  private readonly thumbsEl: HTMLElement;
  private readonly infoEl: HTMLElement;

  private readonly callbacks: DetailViewCallbacks;
  private readonly reduceMotion: boolean;

  private open = false;
  private activeSnapshots: EquipmentSnapshot[] = [];
  private activeViewIndex = 0;
  private modalTl: gsap.core.Timeline | null = null;
  private imgTween: gsap.core.Tween | null = null;

  constructor(callbacks: DetailViewCallbacks) {
    this.callbacks = callbacks;

    this.overlayEl = this.requireEl('detail-overlay');
    this.sheetEl = this.requireEl('detail-sheet');
    this.badgeEl = this.requireEl('detail-badge');
    this.subtitleEl = this.requireEl('detail-subtitle');
    this.titleEl = this.requireEl('detail-title');
    this.closeBtn = this.requireEl('detail-close') as HTMLButtonElement;
    this.mainImgEl = this.requireEl('detail-main-img') as HTMLImageElement;
    this.captionEl = this.requireEl('detail-view-caption');
    this.thumbsEl = this.requireEl('detail-thumbs');
    this.infoEl = this.requireEl('detail-info');

    this.reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    gsap.set(this.overlayEl, { autoAlpha: 0 });
    gsap.set(this.sheetEl, { y: 20, scale: 0.97, opacity: 0 });

    this.closeBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      this.close();
    });

    // Clicar no fundo escuro fecha o Saiba mais sem fechar a seleção no 3D
    this.overlayEl.addEventListener('click', (e) => {
      if (e.target === this.overlayEl) {
        this.close();
      }
    });

    // Evita propagação de eventos de ponteiro para o canvas 3D
    this.overlayEl.addEventListener('pointerdown', (e) => e.stopPropagation());
    this.overlayEl.addEventListener('pointerup', (e) => e.stopPropagation());

    window.addEventListener('keydown', this.onKeyDown, true);
  }

  private requireEl(id: string): HTMLElement {
    const el = document.getElementById(id);
    if (!el) throw new Error(`Elemento de detalhe ausente: #${id}`);
    return el;
  }

  public isOpen(): boolean {
    return this.open;
  }

  private selectView(index: number, animate = true): void {
    const snap = this.activeSnapshots[index];
    if (!snap) return;

    this.activeViewIndex = index;
    const buttons = this.thumbsEl.querySelectorAll<HTMLButtonElement>('.detail-thumb-btn');
    buttons.forEach((btn, idx) => {
      const isSelected = idx === index;
      btn.classList.toggle('is-active', isSelected);
      btn.setAttribute('aria-selected', String(isSelected));
    });

    this.captionEl.textContent = snap.caption;

    if (!animate || this.reduceMotion) {
      this.mainImgEl.src = snap.dataUrl;
      this.mainImgEl.alt = `${this.titleEl.textContent ?? ''} — ${snap.label}`;
      return;
    }

    this.imgTween?.kill();
    this.imgTween = gsap.to(this.mainImgEl, {
      opacity: 0,
      scale: 0.985,
      duration: 0.14,
      ease: 'power2.in',
      onComplete: () => {
        this.mainImgEl.src = snap.dataUrl;
        this.mainImgEl.alt = `${this.titleEl.textContent ?? ''} — ${snap.label}`;
        this.imgTween = gsap.to(this.mainImgEl, {
          opacity: 1,
          scale: 1,
          duration: 0.24,
          ease: SBS_EASES.panel,
        });
      },
    });
  }

  private renderDetails(spec: EquipmentSpec, snapshots: EquipmentSnapshot[]): void {
    this.badgeEl.textContent = spec.id;
    this.subtitleEl.textContent = spec.subtitle;
    this.titleEl.textContent = spec.name;

    const allViews: EquipmentSnapshot[] = [...snapshots];
    if (spec.realPhoto) {
      allViews.push({
        key: 'detail',
        label: spec.realPhoto.label,
        caption: spec.realPhoto.caption,
        dataUrl: spec.realPhoto.url,
      });
    }
    this.activeSnapshots = allViews;

    // 1. Miniaturas clicáveis (Vistas 3D + Foto Real em Campo)
    this.thumbsEl.replaceChildren();
    allViews.forEach((snap, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'detail-thumb-btn';
      btn.setAttribute('role', 'tab');
      btn.setAttribute('aria-selected', String(idx === 0));

      const img = document.createElement('img');
      img.className = 'detail-thumb-img';
      img.src = snap.dataUrl;
      img.alt = `${spec.shortName} — ${snap.label}`;

      const lbl = document.createElement('span');
      lbl.className = 'detail-thumb-label';
      lbl.textContent = snap.label;

      btn.append(img, lbl);
      btn.addEventListener('click', () => {
        if (this.activeViewIndex !== idx) {
          this.selectView(idx, true);
        }
      });
      this.thumbsEl.appendChild(btn);
    });

    this.selectView(0, false);

    // 2. Conteúdo técnico estruturado
    this.infoEl.replaceChildren();

    // Visão detalhada
    const overSec = document.createElement('div');
    const overTitle = document.createElement('h3');
    overTitle.className = 'detail-section-title';
    overTitle.textContent = 'Função na Estação Rádio Base';
    const overText = document.createElement('p');
    overText.className = 'detail-overview';
    overText.textContent = spec.detailedOverview;
    overSec.append(overTitle, overText);
    this.infoEl.appendChild(overSec);

    // Subsistemas internos (quando houver, ex: Rack 02)
    if (spec.subItems && spec.subItems.length > 0) {
      const subSec = document.createElement('div');
      const subTitle = document.createElement('h3');
      subTitle.className = 'detail-section-title';
      subTitle.textContent = 'Subsistemas Internos';
      const list = document.createElement('ul');
      list.className = 'modal-sublist';
      for (const item of spec.subItems) {
        const li = document.createElement('li');
        li.className = 'modal-subitem';
        const dot = document.createElement('span');
        dot.className = 'modal-subdot';
        const content = document.createElement('div');
        const h = document.createElement('div');
        h.className = 'modal-subitem-title';
        h.textContent = item.title;
        const t = document.createElement('div');
        t.className = 'modal-subitem-text';
        t.textContent = item.text;
        content.append(h, t);
        li.append(dot, content);
        list.appendChild(li);
      }
      subSec.append(subTitle, list);
      this.infoEl.appendChild(subSec);
    }

    // Destaques construtivos
    const hiSec = document.createElement('div');
    const hiTitle = document.createElement('h3');
    hiTitle.className = 'detail-section-title';
    hiTitle.textContent = 'Detalhes Construtivos';
    const hiList = document.createElement('ul');
    hiList.className = 'detail-highlights';
    for (const text of spec.highlights) {
      const li = document.createElement('li');
      li.className = 'detail-highlight-item';
      const bullet = document.createElement('span');
      bullet.className = 'detail-highlight-bullet';
      const span = document.createElement('span');
      span.textContent = text;
      li.append(bullet, span);
      hiList.appendChild(li);
    }
    hiSec.append(hiTitle, hiList);
    this.infoEl.appendChild(hiSec);

    // Especificações Técnicas em grade
    const specSec = document.createElement('div');
    const specTitle = document.createElement('h3');
    specTitle.className = 'detail-section-title';
    specTitle.textContent = 'Especificações Técnicas';
    const specGrid = document.createElement('div');
    specGrid.className = 'detail-specs-grid';
    for (const metric of spec.technicalSpecs) {
      const card = document.createElement('div');
      card.className = 'detail-spec-card';
      const l = document.createElement('div');
      l.className = 'detail-spec-label';
      l.textContent = metric.label;
      const v = document.createElement('div');
      v.className = 'detail-spec-value';
      v.textContent = metric.value;
      card.append(l, v);
      specGrid.appendChild(card);
    }
    specSec.append(specTitle, specGrid);
    this.infoEl.appendChild(specSec);

    // Integração + atalhos diretos para equipamentos conectados na SBS
    const connSec = document.createElement('div');
    connSec.className = 'modal-integration';
    const connLabel = document.createElement('div');
    connLabel.className = 'modal-integration-label';
    connLabel.textContent = 'Integração e Conexões na SBS';
    const connText = document.createElement('p');
    connText.className = 'modal-integration-text';
    connText.textContent = spec.integration;

    const linksRow = document.createElement('div');
    linksRow.className = 'detail-links-row';
    for (const targetId of spec.connectedTo) {
      const targetSpec = getEquipmentById(targetId);
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className = 'detail-link-chip';
      const num = document.createElement('span');
      num.className = 'detail-link-num';
      num.textContent = targetSpec.id;
      const name = document.createElement('span');
      name.textContent = targetSpec.shortName;
      chip.append(num, name);
      chip.addEventListener('click', () => {
        this.callbacks.onSelectConnected(targetId);
      });
      linksRow.appendChild(chip);
    }

    connSec.append(connLabel, connText, linksRow);
    this.infoEl.appendChild(connSec);
  }

  public show(spec: EquipmentSpec, snapshots: EquipmentSnapshot[]): void {
    this.modalTl?.kill();
    this.renderDetails(spec, snapshots);

    const wasOpen = this.open;
    this.open = true;
    this.overlayEl.classList.add('is-open');
    this.overlayEl.setAttribute('aria-hidden', 'false');

    const grid = this.sheetEl.querySelector('.detail-grid');
    if (grid) grid.scrollTop = 0;

    if (wasOpen) return;

    const dur = this.reduceMotion ? 0.01 : 0.36;
    this.modalTl = gsap.timeline();
    this.modalTl
      .to(this.overlayEl, { autoAlpha: 1, duration: dur * 0.75, ease: 'power2.out' }, 0)
      .fromTo(
        this.sheetEl,
        { y: 20, scale: 0.97, opacity: 0 },
        { y: 0, scale: 1, opacity: 1, duration: dur, ease: SBS_EASES.panel },
        0.04
      );
  }

  public close(): void {
    if (!this.open) return;
    this.open = false;
    this.modalTl?.kill();
    this.imgTween?.kill();

    this.overlayEl.classList.remove('is-open');
    this.overlayEl.setAttribute('aria-hidden', 'true');

    const dur = this.reduceMotion ? 0.01 : 0.24;
    this.modalTl = gsap.timeline({
      onComplete: () => {
        this.callbacks.onClose();
      },
    });
    this.modalTl
      .to(this.sheetEl, { y: 14, scale: 0.98, opacity: 0, duration: dur, ease: 'power2.in' }, 0)
      .to(this.overlayEl, { autoAlpha: 0, duration: dur, ease: 'power2.in' }, 0.02);
  }

  private onKeyDown = (e: KeyboardEvent): void => {
    if (e.key === 'Escape' && this.open) {
      e.preventDefault();
      e.stopImmediatePropagation();
      this.close();
    }
  };

  public dispose(): void {
    this.modalTl?.kill();
    this.imgTween?.kill();
    window.removeEventListener('keydown', this.onKeyDown, true);
  }
}
