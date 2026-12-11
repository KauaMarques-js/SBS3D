import gsap from 'gsap';
import { SBS_EASES } from '../core/gsapSetup';

/**
 * Sistema discreto de descoberta (UX onboarding efêmero):
 * - Micro-dica inicial adaptada ao dispositivo (touch vs desktop), some definitivamente no 1º clique.
 * - Micro-dica única ao abrir o Gabinete/Abrigo (04) pela 1ª vez, some no 1º clique interno.
 * - Tooltip ultracompacto de hover no desktop com gsap.quickTo() (zero criação de tweens por frame).
 * - pointer-events: none em tudo para nunca interferir em cliques ou arrastes.
 */
export class InteractionHint {
  private readonly pillEl: HTMLElement;
  private readonly textEl: HTMLElement;
  private readonly pulseRingEl: HTMLElement | null;
  private readonly tooltipEl: HTMLElement;
  private readonly tooltipNameEl: HTMLElement;

  private readonly isCoarsePointer: boolean;
  private readonly reduceMotion: boolean;

  private initialDismissed = false;
  private interiorShownOnce = false;
  private interiorDismissed = false;
  private activeMode: 'none' | 'initial' | 'interior' = 'none';

  private pillTl: gsap.core.Timeline | null = null;
  private pulseTween: gsap.core.Tween | null = null;

  private tooltipVisible = false;
  private tooltipFadeTween: gsap.core.Tween | null = null;
  private readonly tipXTo: gsap.QuickToFunc;
  private readonly tipYTo: gsap.QuickToFunc;

  constructor() {
    this.pillEl = this.requireEl('interaction-hint');
    this.textEl = this.requireEl('interaction-hint-text');
    this.pulseRingEl = this.pillEl.querySelector('.hint-pulse-ring');
    this.tooltipEl = this.requireEl('hover-tooltip');
    this.tooltipNameEl = this.requireEl('hover-tooltip-name');

    this.isCoarsePointer = window.matchMedia('(pointer: coarse)').matches;
    this.reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    gsap.set(this.pillEl, { xPercent: -50, y: 12, autoAlpha: 0 });
    gsap.set(this.tooltipEl, { x: 0, y: 0, autoAlpha: 0 });

    // gsap.quickTo() — padrão recomendado pela skill gsap-performance para seguidores de cursor
    this.tipXTo = gsap.quickTo(this.tooltipEl, 'x', {
      duration: 0.14,
      ease: 'power3.out',
    });
    this.tipYTo = gsap.quickTo(this.tooltipEl, 'y', {
      duration: 0.14,
      ease: 'power3.out',
    });
  }

  private requireEl(id: string): HTMLElement {
    const el = document.getElementById(id);
    if (!el) throw new Error(`Elemento de onboarding ausente: #${id}`);
    return el;
  }

  private startIconPulse(): void {
    if (!this.pulseRingEl || this.reduceMotion) return;
    this.pulseTween?.kill();
    this.pulseTween = gsap.fromTo(
      this.pulseRingEl,
      { scale: 0.86, opacity: 0.85 },
      {
        scale: 1.55,
        opacity: 0,
        duration: 1.45,
        ease: 'power2.out',
        repeat: -1,
        repeatDelay: 0.25,
      }
    );
  }

  private stopIconPulse(): void {
    if (this.pulseTween) {
      this.pulseTween.kill();
      this.pulseTween = null;
    }
  }

  /**
   * Exibe a micro-dica inicial 0.6s após a cena carregar (apenas se o usuário ainda não clicou).
   */
  public showInitialHint(delaySeconds = 0.6): void {
    if (this.initialDismissed) return;

    this.activeMode = 'initial';
    this.pillEl.classList.remove('is-interior-mobile');
    this.textEl.textContent = this.isCoarsePointer
      ? 'Toque em um equipamento para ver como funciona ou em uma viatura para acompanhar'
      : 'Clique em um equipamento para ver como funciona ou em uma viatura para acompanhar';

    this.pillTl?.kill();
    this.pillEl.setAttribute('aria-hidden', 'false');

    const dur = this.reduceMotion ? 0.01 : 0.45;
    this.pillTl = gsap.timeline({ delay: this.reduceMotion ? 0 : delaySeconds });
    this.pillTl
      .fromTo(
        this.pillEl,
        { xPercent: -50, y: 12, autoAlpha: 0 },
        { xPercent: -50, y: 0, autoAlpha: 1, duration: dur, ease: SBS_EASES.panel }
      )
      .add(() => this.startIconPulse());
  }

  /**
   * Oculta definitivamente a micro-dica inicial após o primeiro clique em qualquer equipamento.
   */
  public markFirstInteraction(): void {
    if (this.initialDismissed) return;
    this.initialDismissed = true;
    if (this.activeMode === 'initial') {
      this.hidePill();
    }
  }

  /**
   * Exibe brevemente a micro-dica do interior na 1ª abertura do Gabinete (04).
   */
  public showInteriorHintOnce(
    delaySeconds = 0.48,
    text = 'Selecione o rack para ver o que há dentro'
  ): void {
    if (this.interiorShownOnce || this.interiorDismissed) return;
    this.interiorShownOnce = true;

    this.activeMode = 'interior';
    this.pillEl.classList.add('is-interior-mobile');
    this.textEl.textContent = text;

    this.pillTl?.kill();
    this.pillEl.setAttribute('aria-hidden', 'false');

    const dur = this.reduceMotion ? 0.01 : 0.42;
    this.pillTl = gsap.timeline({ delay: this.reduceMotion ? 0 : delaySeconds });
    this.pillTl
      .fromTo(
        this.pillEl,
        { xPercent: -50, y: 12, autoAlpha: 0 },
        { xPercent: -50, y: 0, autoAlpha: 1, duration: dur, ease: SBS_EASES.panel }
      )
      .add(() => this.startIconPulse());
  }

  /**
   * Some com a dica do interior no primeiro clique no Rack (02) ou Rádio (03).
   */
  public markInteriorInteraction(): void {
    this.interiorDismissed = true;
    if (this.activeMode === 'interior') {
      this.hidePill();
    }
  }

  /**
   * Caso o usuário feche o abrigo sem clicar dentro, oculta a dica de interior limpa.
   */
  public hideInteriorHintIfActive(): void {
    if (this.activeMode === 'interior') {
      this.hidePill();
    }
  }

  /**
   * Oculta qualquer dica ou tooltip ativo (ex.: ao retornar para o Menu Inicial).
   */
  public hideAll(): void {
    this.hideHoverTooltip();
    if (this.activeMode !== 'none') {
      this.hidePill();
    }
  }

  private hidePill(): void {
    this.activeMode = 'none';
    this.pillTl?.kill();
    this.stopIconPulse();
    this.pillEl.setAttribute('aria-hidden', 'true');

    const dur = this.reduceMotion ? 0.01 : 0.28;
    this.pillTl = gsap.timeline();
    this.pillTl.to(this.pillEl, {
      xPercent: -50,
      y: 8,
      autoAlpha: 0,
      duration: dur,
      ease: 'power2.in',
    });
  }

  /**
   * Tooltip ultracompacto de hover no desktop seguindo o ponteiro.
   */
  public updateHoverTooltip(label: string | null, clientX: number, clientY: number): void {
    if (this.isCoarsePointer || !label) {
      this.hideHoverTooltip();
      return;
    }

    this.tooltipNameEl.textContent = label;

    // Mantém o tooltip dentro da viewport (vira à esquerda perto da borda direita)
    const tipWidth = this.tooltipEl.offsetWidth || 190;
    const flipLeft = clientX + tipWidth + 24 > window.innerWidth;
    const targetX = flipLeft ? clientX - tipWidth - 14 : clientX + 16;
    const targetY = Math.max(12, Math.min(window.innerHeight - 40, clientY - 16));

    if (!this.tooltipVisible) {
      this.tooltipVisible = true;
      gsap.set(this.tooltipEl, { x: targetX, y: targetY });
      this.tooltipFadeTween?.kill();
      this.tooltipFadeTween = gsap.to(this.tooltipEl, {
        autoAlpha: 1,
        duration: 0.16,
        ease: 'power2.out',
      });
    } else {
      this.tipXTo(targetX);
      this.tipYTo(targetY);
    }
  }

  public hideHoverTooltip(): void {
    if (!this.tooltipVisible) return;
    this.tooltipVisible = false;
    this.tooltipFadeTween?.kill();
    this.tooltipFadeTween = gsap.to(this.tooltipEl, {
      autoAlpha: 0,
      duration: 0.14,
      ease: 'power2.out',
    });
  }

  public dispose(): void {
    this.pillTl?.kill();
    this.stopIconPulse();
    this.tooltipFadeTween?.kill();
  }
}
