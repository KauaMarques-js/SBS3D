import gsap from 'gsap';
import { SBS_EASES } from '../core/gsapSetup';
import { SiteTier } from '../presets/siteConfig';

/**
 * Tela de Menu Inicial cinematográfica sobre a cena 3D viva:
 * - Minimalista, responsiva, alto contraste com vinheta/desfoque leve
 * - Seletor funcional de cenários BT • MT • AT com atualização imediata da cena 3D ao fundo
 * - Acionável por clique/toque no CTA ou pela tecla Enter
 * - Desaparece por completo via GSAP Timeline deixando a tela 100% limpa após iniciar
 */
export class StartMenu {
  private readonly overlayEl: HTMLElement;
  private readonly startBtn: HTMLButtonElement;
  private readonly startBtnLabel: HTMLElement | null;
  private readonly tierCards: HTMLButtonElement[];
  private readonly q: gsap.utils.SelectorFunc;
  private readonly onStartRequest: () => void;
  private readonly onTierSelect: (tier: SiteTier) => void;
  private readonly reduceMotion: boolean;

  private activeTier: SiteTier = 'BT';
  private started = false;
  private introTl: gsap.core.Timeline | null = null;

  constructor(
    onStartRequest: () => void,
    onTierSelect: (tier: SiteTier) => void,
    initialTier: SiteTier = 'BT'
  ) {
    this.onStartRequest = onStartRequest;
    this.onTierSelect = onTierSelect;
    this.activeTier = initialTier;
    this.overlayEl = this.requireEl('start-menu');
    this.startBtn = this.requireEl('btn-start-experience') as HTMLButtonElement;
    this.startBtnLabel = this.startBtn.querySelector('span');
    this.tierCards = Array.from(this.overlayEl.querySelectorAll<HTMLButtonElement>('.tier-card'));
    this.q = gsap.utils.selector(this.overlayEl);
    this.reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    this.syncTier(initialTier);
    this.startBtn.addEventListener('click', this.handleTrigger);
    this.tierCards.forEach((card) => card.addEventListener('click', this.handleTierCardClick));
    window.addEventListener('keydown', this.handleKeyDown);
  }

  public syncTier(tier: SiteTier): void {
    this.activeTier = tier;
    this.tierCards.forEach((card) => {
      const cardTier = card.dataset.tier as SiteTier | undefined;
      const active = cardTier === tier;
      card.classList.toggle('is-selected', active);
      card.setAttribute('aria-checked', String(active));
    });
    if (this.startBtnLabel) {
      this.startBtnLabel.textContent = `Explorar estação ${tier}`;
    }
  }

  private requireEl(id: string): HTMLElement {
    const el = document.getElementById(id);
    if (!el) throw new Error(`Elemento do menu inicial ausente: #${id}`);
    return el;
  }

  private handleTierCardClick = (e: Event): void => {
    const card = e.currentTarget as HTMLButtonElement;
    const tier = card.dataset.tier as SiteTier | undefined;
    if (!tier || tier === this.activeTier) return;

    this.syncTier(tier);
    this.onTierSelect(tier);
  };

  private handleTrigger = (): void => {
    if (this.started) return;
    this.started = true;
    this.startBtn.disabled = true;
    window.removeEventListener('keydown', this.handleKeyDown);
    this.onStartRequest();
  };

  private handleKeyDown = (e: KeyboardEvent): void => {
    if (e.key === 'Enter' && !this.started) {
      e.preventDefault();
      this.handleTrigger();
    }
  };

  /**
   * Entrada elegante dos textos e CTA logo após o primeiro frame 3D renderizar.
   */
  public playIntro(): void {
    const items = this.q('.start-anim');
    if (this.reduceMotion) {
      gsap.set(items, { autoAlpha: 1, y: 0 });
      return;
    }

    this.introTl?.kill();
    this.introTl = gsap.timeline();
    this.introTl.fromTo(
      items,
      { autoAlpha: 0, y: 18 },
      {
        autoAlpha: 1,
        y: 0,
        duration: 0.65,
        stagger: 0.08,
        ease: SBS_EASES.panel,
      }
    );
  }

  /**
   * Fade-out cinematográfico (0.45s, power2.in) levantando os textos/botão (y: -16)
   * e removendo completamente o overlay do fluxo ao terminar.
   */
  public createExitTimeline(): gsap.core.Timeline {
    this.introTl?.kill();
    this.overlayEl.style.pointerEvents = 'none';

    const dur = this.reduceMotion ? 0.01 : 0.45;
    const tl = gsap.timeline({
      onComplete: () => {
        this.overlayEl.style.display = 'none';
        this.overlayEl.setAttribute('aria-hidden', 'true');
      },
    });

    tl.to(
      this.q('.start-anim'),
      {
        y: -16,
        opacity: 0,
        duration: dur * 0.88,
        stagger: 0.03,
        ease: 'power2.in',
      },
      0
    ).to(
      this.overlayEl,
      {
        opacity: 0,
        duration: dur,
        ease: 'power2.in',
      },
      0
    );

    return tl;
  }

  /**
   * Reexibe o Menu Inicial ao voltar da exploração 3D, reabilitando CTA e atalho Enter.
   */
  public createEnterTimeline(): gsap.core.Timeline {
    this.introTl?.kill();
    this.started = false;
    this.startBtn.disabled = false;
    this.overlayEl.style.display = 'flex';
    this.overlayEl.style.pointerEvents = 'auto';
    this.overlayEl.setAttribute('aria-hidden', 'false');
    window.removeEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keydown', this.handleKeyDown);

    const items = this.q('.start-anim');
    const dur = this.reduceMotion ? 0.01 : 0.48;
    const tl = gsap.timeline();

    tl.fromTo(
      this.overlayEl,
      { opacity: 0 },
      { opacity: 1, duration: dur * 0.75, ease: 'power2.out' },
      0
    ).fromTo(
      items,
      { autoAlpha: 0, y: 14 },
      {
        autoAlpha: 1,
        y: 0,
        duration: dur,
        stagger: this.reduceMotion ? 0 : 0.055,
        ease: SBS_EASES.panel,
      },
      0.06
    );

    this.introTl = tl;
    return tl;
  }

  public dispose(): void {
    this.introTl?.kill();
    this.startBtn.removeEventListener('click', this.handleTrigger);
    this.tierCards.forEach((card) => card.removeEventListener('click', this.handleTierCardClick));
    window.removeEventListener('keydown', this.handleKeyDown);
  }
}
