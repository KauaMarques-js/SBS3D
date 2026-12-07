import gsap from 'gsap';
import { SBS_EASES } from '../core/gsapSetup';

/**
 * Tela de Menu Inicial cinematográfica sobre a cena 3D viva:
 * - Minimalista, responsiva, alto contraste com vinheta/desfoque leve
 * - Acionável por clique/toque no CTA ou pela tecla Enter
 * - Desaparece por completo via GSAP Timeline deixando a tela 100% limpa após iniciar
 */
export class StartMenu {
  private readonly overlayEl: HTMLElement;
  private readonly startBtn: HTMLButtonElement;
  private readonly q: gsap.utils.SelectorFunc;
  private readonly onStartRequest: () => void;
  private readonly reduceMotion: boolean;

  private started = false;
  private introTl: gsap.core.Timeline | null = null;

  constructor(onStartRequest: () => void) {
    this.onStartRequest = onStartRequest;
    this.overlayEl = this.requireEl('start-menu');
    this.startBtn = this.requireEl('btn-start-experience') as HTMLButtonElement;
    this.q = gsap.utils.selector(this.overlayEl);
    this.reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    this.startBtn.addEventListener('click', this.handleTrigger);
    window.addEventListener('keydown', this.handleKeyDown);
  }

  private requireEl(id: string): HTMLElement {
    const el = document.getElementById(id);
    if (!el) throw new Error(`Elemento do menu inicial ausente: #${id}`);
    return el;
  }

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

  public dispose(): void {
    this.introTl?.kill();
    this.startBtn.removeEventListener('click', this.handleTrigger);
    window.removeEventListener('keydown', this.handleKeyDown);
  }
}
