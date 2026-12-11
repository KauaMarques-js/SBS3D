import gsap from 'gsap';
import { Observer } from 'gsap/Observer';
import { EquipmentSpec } from '../data/sbsEquipment';
import { SBS_EASES } from '../core/gsapSetup';

/**
 * Card técnico minimalista e responsivo com coreografia GSAP avançada:
 * - gsap.matchMedia() para desktop (painel lateral) vs mobile (bottom-sheet) e prefers-reduced-motion
 * - Plugin Observer para gesto tátil swipe-down no bottom-sheet mobile
 * - gsap.utils.selector() + stagger para revelação limpa da hierarquia tipográfica
 * - autoAlpha para garantir zero bloqueio de cliques quando fechado
 */
export class EquipmentModal {
  private readonly rootEl: HTMLElement;
  private readonly badgeEl: HTMLElement;
  private readonly subtitleEl: HTMLElement;
  private readonly titleEl: HTMLElement;
  private readonly bodyEl: HTMLElement;
  private readonly closeBtn: HTMLButtonElement;
  private readonly learnMoreBtn: HTMLButtonElement;
  private readonly q: gsap.utils.SelectorFunc;
  private readonly onClose: () => void;
  private readonly onLearnMore: (spec: EquipmentSpec) => void;

  private currentSpec: EquipmentSpec | null = null;
  private isOpen = false;
  private isMobile = window.innerWidth < 768;
  private reduceMotion = false;
  private activeTween: gsap.core.Timeline | null = null;
  private readonly mm: gsap.MatchMedia;
  private readonly swipeObserver: Observer;

  constructor(onClose: () => void, onLearnMore: (spec: EquipmentSpec) => void) {
    this.onClose = onClose;
    this.onLearnMore = onLearnMore;

    this.rootEl = this.requireEl('equipment-modal');
    this.badgeEl = this.requireEl('modal-badge');
    this.subtitleEl = this.requireEl('modal-subtitle');
    this.titleEl = this.requireEl('modal-title');
    this.bodyEl = this.requireEl('modal-body');
    this.closeBtn = this.requireEl('modal-close') as HTMLButtonElement;
    this.learnMoreBtn = this.requireEl('modal-learn-more') as HTMLButtonElement;
    this.q = gsap.utils.selector(this.rootEl);

    this.closeBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      this.onClose();
    });

    this.learnMoreBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      if (this.currentSpec) {
        this.onLearnMore(this.currentSpec);
      }
    });

    this.rootEl.addEventListener('pointerdown', (e) => e.stopPropagation());
    this.rootEl.addEventListener('pointerup', (e) => e.stopPropagation());

    // Plugin GSAP Observer: gesto swipe-down limpo no bottom-sheet mobile
    this.swipeObserver = Observer.create({
      target: this.rootEl,
      type: 'touch,pointer',
      tolerance: 46,
      onDown: () => {
        if (this.isOpen && this.isMobile && this.bodyEl.scrollTop <= 2) {
          this.onClose();
        }
      },
    });

    this.mm = gsap.matchMedia();
    this.mm.add(
      {
        isDesktop: '(min-width: 768px)',
        isMobile: '(max-width: 767px)',
        reduceMotion: '(prefers-reduced-motion: reduce)',
      },
      (context) => {
        const cond = context.conditions;
        this.isMobile = Boolean(cond?.isMobile);
        this.reduceMotion = Boolean(cond?.reduceMotion);

        gsap.set(this.rootEl, {
          autoAlpha: this.isOpen ? 1 : 0,
          x: !this.isOpen && !this.isMobile ? 28 : 0,
          y: !this.isOpen && this.isMobile ? 36 : 0,
          yPercent: this.isMobile ? 0 : -50,
        });
      }
    );
  }

  public isVisible(): boolean {
    return this.isOpen;
  }

  private requireEl(id: string): HTMLElement {
    const el = document.getElementById(id);
    if (!el) throw new Error(`Elemento de UI ausente: #${id}`);
    return el;
  }

  private renderContent(spec: EquipmentSpec): void {
    this.currentSpec = spec;
    this.badgeEl.textContent = spec.id;
    this.subtitleEl.textContent = spec.subtitle;
    this.titleEl.textContent = spec.name;

    this.bodyEl.replaceChildren();

    const desc = document.createElement('p');
    desc.className = 'modal-description modal-anim-item';
    desc.textContent = spec.description;
    this.bodyEl.appendChild(desc);

    if (spec.subItems && spec.subItems.length > 0) {
      const list = document.createElement('ul');
      list.className = 'modal-sublist';
      for (const item of spec.subItems) {
        const li = document.createElement('li');
        li.className = 'modal-subitem modal-anim-item';

        const dot = document.createElement('span');
        dot.className = 'modal-subdot';
        dot.setAttribute('aria-hidden', 'true');

        const content = document.createElement('div');
        const heading = document.createElement('div');
        heading.className = 'modal-subitem-title';
        heading.textContent = item.title;

        const text = document.createElement('div');
        text.className = 'modal-subitem-text';
        text.textContent = item.text;

        content.append(heading, text);
        li.append(dot, content);
        list.appendChild(li);
      }
      this.bodyEl.appendChild(list);
    }

    const integ = document.createElement('div');
    integ.className = 'modal-integration modal-anim-item';
    const integLabel = document.createElement('div');
    integLabel.className = 'modal-integration-label';
    integLabel.textContent = 'Como se liga à estação';
    const integText = document.createElement('p');
    integText.className = 'modal-integration-text';
    integText.textContent = spec.integration;
    integ.append(integLabel, integText);
    this.bodyEl.appendChild(integ);

    this.bodyEl.scrollTop = 0;
  }

  public show(spec: EquipmentSpec): void {
    this.activeTween?.kill();
    const wasOpen = this.isOpen;
    this.isOpen = true;

    this.rootEl.classList.add('is-open');
    this.rootEl.setAttribute('aria-hidden', 'false');

    const dur = this.reduceMotion ? 0.01 : 0.42;

    if (wasOpen && !this.reduceMotion) {
      this.activeTween = gsap.timeline();
      this.activeTween
        .to(this.q('.modal-anim-item'), {
          autoAlpha: 0,
          y: -6,
          duration: 0.14,
          stagger: 0.02,
          ease: 'power2.in',
        })
        .add(() => this.renderContent(spec))
        .fromTo(
          this.q('.modal-heading-group, .modal-anim-item'),
          { autoAlpha: 0, y: 10 },
          {
            autoAlpha: 1,
            y: 0,
            duration: 0.28,
            stagger: 0.04,
            ease: SBS_EASES.panel,
          }
        );
      return;
    }

    this.renderContent(spec);

    this.activeTween = gsap.timeline();
    this.activeTween.fromTo(
      this.rootEl,
      {
        autoAlpha: 0,
        x: this.isMobile ? 0 : 28,
        y: this.isMobile ? 38 : 0,
        yPercent: this.isMobile ? 0 : -50,
      },
      {
        autoAlpha: 1,
        x: 0,
        y: 0,
        yPercent: this.isMobile ? 0 : -50,
        duration: dur,
        ease: SBS_EASES.panel,
      },
      0
    );

    if (!this.reduceMotion) {
      this.activeTween.fromTo(
        this.q('.modal-anim-item'),
        { autoAlpha: 0, y: 10 },
        {
          autoAlpha: 1,
          y: 0,
          duration: 0.3,
          stagger: 0.045,
          ease: SBS_EASES.panel,
        },
        0.1
      );
    }
  }

  public hide(): void {
    if (!this.isOpen) return;
    this.isOpen = false;
    this.activeTween?.kill();

    this.rootEl.classList.remove('is-open');
    this.rootEl.setAttribute('aria-hidden', 'true');

    const dur = this.reduceMotion ? 0.01 : 0.26;
    this.activeTween = gsap.timeline();
    this.activeTween.to(this.rootEl, {
      autoAlpha: 0,
      x: this.isMobile ? 0 : 24,
      y: this.isMobile ? 32 : 0,
      yPercent: this.isMobile ? 0 : -50,
      duration: dur,
      ease: 'power2.in',
    });
  }

  public dispose(): void {
    this.activeTween?.kill();
    this.swipeObserver.kill();
    this.mm.revert();
  }
}
