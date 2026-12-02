import type { Card } from "../../../src/domain/index";
import { renderFieldCard } from "./fieldCard";
import type { FieldChange } from "./fieldDiff";

const CENTER_MS = 300;
const FLY_MS = 280;
const FLIP_MS = 150;
const STAGGER_MS = 420;
const CENTER_W = 132;

function reducedMotion(): boolean {
  return typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/** Slots cuja carta ainda está voando: o render seguinte os mantém escondidos até a chegada. */
const arriving = new Set<string>();

export function slotKey(change: FieldChange): string | null {
  switch (change.kind) {
    case "appear":
      return `${change.zone === "monster" ? "m" : change.zone === "spell" ? "s" : change.zone === "tower" ? "t" : "b"}:${change.player}:${change.zoneIndex}`;
    case "flip":
      return `m:${change.player}:${change.zoneIndex}`;
    case "cast":
      return null;
    default: {
      const unexpected: never = change;
      return String(unexpected);
    }
  }
}

function slotCard(root: ParentNode, key: string): HTMLElement | null {
  const slot = root.querySelector<HTMLElement>(`[data-slot="${key}"]`);
  return slot?.querySelector<HTMLElement>(".field-card") ?? null;
}

/** Esconde as cartas que ainda estão voando (render novo no meio da animação). */
export function hideArriving(root: ParentNode): void {
  for (const key of arriving) {
    const card = slotCard(root, key);
    if (card !== null) {
      card.style.visibility = "hidden";
    }
  }
}

/**
 * Anima o que mudou: carta que entra aparece grande no centro (~300 ms) e encolhe até o slot;
 * monstro revelado gira no eixo Y. Sem animação com prefers-reduced-motion.
 */
export function playFieldFx(root: HTMLElement, changes: readonly FieldChange[]): void {
  if (changes.length === 0 || typeof requestAnimationFrame !== "function") {
    return;
  }
  requestAnimationFrame(() => {
    if (!root.isConnected || reducedMotion()) {
      return;
    }
    changes.forEach((change, order) => {
      const delay = order * STAGGER_MS;
      switch (change.kind) {
        case "appear": {
          const key = slotKey(change);
          const target = key === null ? null : slotCard(root, key);
          if (key !== null && target !== null) {
            flyIn(key, target, delay);
          }
          return;
        }
        case "flip": {
          const key = slotKey(change);
          const target = key === null ? null : slotCard(root, key);
          if (target !== null) {
            flip(target, delay);
          }
          return;
        }
        case "cast": {
          const pile = root.querySelector<HTMLElement>(change.player === 0 ? ".side-you .limbo-pile" : ".side-opponent .limbo-pile");
          cast(pile, change.card, delay);
          return;
        }
        default: {
          const unexpected: never = change;
          void unexpected;
        }
      }
    });
  });
}

function flyIn(key: string, target: HTMLElement, delay: number): void {
  if (typeof target.animate !== "function") {
    return;
  }
  const to = target.getBoundingClientRect();
  if (to.width === 0 || to.height === 0) {
    return;
  }
  const flyer = target.cloneNode(true) as HTMLElement;
  flyer.classList.add("play-flyer");
  flyer.classList.remove("is-horizontal");
  flyer.style.visibility = "visible";
  const centerH = CENTER_W * (88 / 63);
  flyer.style.width = `${CENTER_W}px`;
  flyer.style.height = `${centerH}px`;
  flyer.style.left = `${window.innerWidth / 2 - CENTER_W / 2}px`;
  flyer.style.top = `${window.innerHeight / 2 - centerH / 2 - 20}px`;
  target.style.visibility = "hidden";
  arriving.add(key);
  document.body.append(flyer);
  const horizontal = target.dataset.orientation === "horizontal";
  const dx = to.left + to.width / 2 - window.innerWidth / 2;
  const dy = to.top + to.height / 2 - (window.innerHeight / 2 - 20);
  const scale = Math.max(0.15, (horizontal ? Math.max(to.width, to.height) : to.height) / centerH);
  const rotate = horizontal ? " rotate(90deg)" : "";
  const finish = (): void => {
    flyer.remove();
    arriving.delete(key);
    const current = document.querySelector<HTMLElement>(`[data-slot="${key}"] .field-card`);
    if (current !== null) {
      current.style.visibility = "";
    }
    target.style.visibility = "";
  };
  const animation = flyer.animate(
    [
      { transform: "scale(0.35)", opacity: 0, offset: 0 },
      { transform: "scale(1)", opacity: 1, offset: CENTER_MS * 0.45 / (CENTER_MS + FLY_MS) },
      { transform: "scale(1)", opacity: 1, offset: CENTER_MS / (CENTER_MS + FLY_MS) },
      { transform: `translate(${dx}px, ${dy}px) scale(${scale})${rotate}`, opacity: 1, offset: 1 },
    ],
    { duration: CENTER_MS + FLY_MS, delay, easing: "ease-in-out", fill: "backwards" },
  );
  animation.addEventListener("finish", finish);
  animation.addEventListener("cancel", finish);
}

function flip(target: HTMLElement, delay: number): void {
  if (typeof target.animate !== "function") {
    return;
  }
  const inner = target.querySelector<HTMLElement>(".fc-card");
  if (inner === null) {
    return;
  }
  const back = document.createElement("div");
  back.className = "fc-back fc-flip-back";
  inner.append(back);
  const first = inner.animate(
    [{ transform: "perspective(500px) rotateY(0deg)" }, { transform: "perspective(500px) rotateY(90deg)" }],
    { duration: FLIP_MS, delay, easing: "ease-in", fill: "backwards" },
  );
  const second = (): void => {
    back.remove();
    if (inner.isConnected) {
      inner.animate(
        [{ transform: "perspective(500px) rotateY(-90deg)" }, { transform: "perspective(500px) rotateY(0deg)" }],
        { duration: FLIP_MS, easing: "ease-out" },
      );
    }
  };
  first.addEventListener("finish", second);
  first.addEventListener("cancel", () => back.remove());
}

function cast(pile: HTMLElement | null, card: Card, delay: number): void {
  if (pile === null || typeof pile.animate !== "function") {
    return;
  }
  const to = pile.getBoundingClientRect();
  const flyer = renderFieldCard({ card, showFace: true, position: null, atk: null, def: null, level: null });
  flyer.classList.add("play-flyer", "cast-flyer");
  const centerH = CENTER_W * (88 / 63);
  flyer.style.width = `${CENTER_W}px`;
  flyer.style.height = `${centerH}px`;
  flyer.style.left = `${window.innerWidth / 2 - CENTER_W / 2}px`;
  flyer.style.top = `${window.innerHeight / 2 - centerH / 2 - 20}px`;
  document.body.append(flyer);
  const dx = to.left + to.width / 2 - window.innerWidth / 2;
  const dy = to.top + to.height / 2 - (window.innerHeight / 2 - 20);
  const animation = flyer.animate(
    [
      { transform: "scale(0.35)", opacity: 0, offset: 0 },
      { transform: "scale(1)", opacity: 1, offset: 0.25 },
      { transform: "scale(1)", opacity: 1, offset: 0.52 },
      { transform: `translate(${dx}px, ${dy}px) scale(0.2)`, opacity: 0.2, offset: 1 },
    ],
    { duration: CENTER_MS + FLY_MS, delay, easing: "ease-in-out", fill: "backwards" },
  );
  const done = (): void => flyer.remove();
  animation.addEventListener("finish", done);
  animation.addEventListener("cancel", done);
}