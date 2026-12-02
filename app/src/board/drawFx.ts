import type { DrawCounts } from "./draw";

const FLY_MS = 480;
const FLIP_MS = 180;
const STAGGER_MS = 140;
const FLYER_W = 62;
const FLYER_H = 86;

function reducedMotion(): boolean {
  return typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/**
 * Anima a compra: um verso sai do topo da pilha e voa até a carta nova na mão, onde vira.
 * Roda depois que o duelo entrou na página; sem animação com prefers-reduced-motion.
 */
export function playDrawFx(root: HTMLElement, counts: DrawCounts): void {
  if (counts.you <= 0 && counts.opponent <= 0) {
    return;
  }
  if (typeof requestAnimationFrame !== "function") {
    return;
  }
  requestAnimationFrame(() => {
    if (!root.isConnected || reducedMotion()) {
      return;
    }
    if (counts.you > 0) {
      const targets = Array.from(root.querySelectorAll<HTMLElement>(".hand-dock .hand-card")).slice(-counts.you);
      fly(root.querySelector<HTMLElement>(".deck-stack.is-you .deck-cake"), targets, true);
    }
    if (counts.opponent > 0) {
      const backs = Array.from(root.querySelectorAll<HTMLElement>(".back-row .card-back")).slice(-counts.opponent);
      fly(root.querySelector<HTMLElement>(".deck-stack.is-opponent .deck-cake"), backs, false);
    }
  });
}

function fly(source: HTMLElement | null, targets: readonly HTMLElement[], flip: boolean): void {
  if (source === null || typeof source.animate !== "function") {
    return;
  }
  const from = source.getBoundingClientRect();
  const startX = from.left + from.width / 2;
  const startY = from.top + from.height / 2;
  targets.forEach((target, index) => {
    const to = target.getBoundingClientRect();
    if (to.width === 0 || to.height === 0) {
      return;
    }
    const delay = index * STAGGER_MS;
    target.style.visibility = "hidden";
    const flyer = document.createElement("span");
    flyer.className = "draw-flyer";
    flyer.setAttribute("aria-hidden", "true");
    flyer.style.left = `${startX - FLYER_W / 2}px`;
    flyer.style.top = `${startY - FLYER_H / 2}px`;
    document.body.append(flyer);
    const dx = to.left + to.width / 2 - startX;
    const dy = to.top + to.height / 2 - startY;
    const scale = Math.max(0.2, Math.min(to.width / FLYER_W, to.height / FLYER_H));
    const place = `translate(${dx}px, ${dy}px) scale(${scale})`;
    const animation = flyer.animate(
      [
        { transform: "perspective(600px) translate(0px, 0px) scale(0.7) rotateY(0deg)", opacity: 0.95 },
        { transform: `perspective(600px) ${place} rotateY(0deg)`, opacity: 1, offset: 0.75 },
        { transform: `perspective(600px) ${place} rotateY(90deg)`, opacity: 1 },
      ],
      { duration: FLY_MS, delay, easing: "ease-in-out", fill: "backwards" },
    );
    const reveal = (): void => {
      flyer.remove();
      target.style.visibility = "";
      if (flip && target.isConnected && typeof target.animate === "function") {
        target.animate(
          [{ transform: "perspective(600px) rotateY(-90deg)" }, { transform: "perspective(600px) rotateY(0deg)" }],
          { duration: FLIP_MS, easing: "ease-out" },
        );
      }
    };
    animation.addEventListener("finish", reveal);
    animation.addEventListener("cancel", reveal);
  });
}