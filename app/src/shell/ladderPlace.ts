import { LADDER, ladderStatus } from "../../../src/ai/ladder";
import type { LadderBot } from "../../../src/ai/ladder";
import { LADDER_SIZE } from "../../../src/ai/skill";
import type { GameMode } from "../../../src/domain/index";
import { renderArtById } from "../board/face";
import { formatNumber } from "./labels";
import type { LadderOutcome } from "./playerData";

export interface LadderPlaceOptions {
  /** Maior nível já vencido (0 a 10). */
  readonly cleared: number;
  readonly mode: GameMode;
  readonly onMode: (mode: GameMode) => void;
  readonly onChallenge: (level: number) => void;
  /** Quando o deck não serve pra batalhar, o motivo (os botões Desafiar ficam desabilitados). */
  readonly blocked: string | null;
  readonly note: string | null;
}

export function renderLadderPlace(options: LadderPlaceOptions): HTMLElement {
  const page = document.createElement("div");
  page.className = "ladder-page";
  const hero = document.createElement("header");
  hero.className = "shop-hero";
  const heading = document.createElement("h2");
  heading.textContent = "Escada de Oponentes";
  const tagline = document.createElement("p");
  tagline.className = "shop-tagline";
  tagline.textContent = "Dez rivais, cada um mais afiado que o anterior. Vença um para abrir o próximo.";
  hero.append(heading, tagline);

  const progress = document.createElement("div");
  progress.className = "ladder-progress";
  const label = document.createElement("p");
  label.className = "ladder-progress-label";
  label.textContent = options.cleared >= LADDER_SIZE
    ? "Escada completa! Você venceu todos os oponentes."
    : `Vencidos: ${options.cleared} de ${LADDER_SIZE}`;
  const bar = document.createElement("div");
  bar.className = "ladder-bar";
  bar.setAttribute("role", "progressbar");
  bar.setAttribute("aria-valuemin", "0");
  bar.setAttribute("aria-valuemax", String(LADDER_SIZE));
  bar.setAttribute("aria-valuenow", String(options.cleared));
  bar.setAttribute("aria-label", "Progresso na escada");
  const fill = document.createElement("span");
  fill.style.width = `${(options.cleared / LADDER_SIZE) * 100}%`;
  bar.append(fill);
  progress.append(label, bar);

  const modes = document.createElement("div");
  modes.className = "segment shop-tabs";
  modes.setAttribute("role", "group");
  modes.setAttribute("aria-label", "Modo do duelo");
  for (const mode of [["classic", "Clássico"], ["blitz", "Blitz (3 slots)"]] as const) {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = mode[1];
    button.setAttribute("aria-pressed", options.mode === mode[0] ? "true" : "false");
    button.addEventListener("click", () => options.onMode(mode[0]));
    modes.append(button);
  }
  page.append(hero, progress, modes);

  if (options.blocked !== null) {
    const why = document.createElement("p");
    why.className = "soon ladder-note";
    why.setAttribute("role", "alert");
    why.textContent = options.blocked;
    page.append(why);
  }
  if (options.note !== null) {
    const note = document.createElement("p");
    note.className = "soon ladder-note";
    note.setAttribute("role", "alert");
    note.textContent = options.note;
    page.append(note);
  }

  const grid = document.createElement("div");
  grid.className = "ladder-grid";
  for (const bot of LADDER) {
    grid.append(ladderCard(bot, options));
  }
  page.append(grid);
  return page;
}

function rewardText(bot: LadderBot): string {
  const parts: string[] = [`${formatNumber(bot.reward.crystals)} Cristais`];
  if (bot.reward.essence > 0) {
    parts.push(`${formatNumber(bot.reward.essence)} Essência`);
  }
  return parts.join(" + ");
}

function ladderCard(bot: LadderBot, options: LadderPlaceOptions): HTMLElement {
  const status = ladderStatus(options.cleared, bot.level);
  const article = document.createElement("article");
  article.className = `ladder-card is-${status}`;
  const stateText = status === "locked" ? "trancado" : status === "cleared" ? "vencido" : "próximo desafio";
  article.setAttribute("aria-label", `Nível ${bot.level}: ${bot.name}, ${stateText}`);

  const badge = document.createElement("span");
  badge.className = "ladder-level";
  badge.setAttribute("aria-hidden", "true");
  badge.textContent = "Nível ";
  const number = document.createElement("b");
  number.textContent = String(bot.level);
  badge.append(number);

  const portrait = document.createElement("div");
  portrait.className = "ladder-portrait";
  portrait.append(renderArtById(bot.portraitCardId));
  if (status === "locked") {
    const lock = document.createElement("span");
    lock.className = "ladder-lock";
    lock.setAttribute("aria-hidden", "true");
    portrait.append(lock);
  }
  if (status === "cleared") {
    const seal = document.createElement("span");
    seal.className = "ladder-seal";
    seal.setAttribute("aria-hidden", "true");
    seal.textContent = "Vencido";
    portrait.append(seal);
  }

  const name = document.createElement("h3");
  name.textContent = bot.name;
  const title = document.createElement("p");
  title.className = "ladder-title";
  title.textContent = bot.title;

  const power = document.createElement("div");
  power.className = "ladder-power";
  power.setAttribute("role", "img");
  power.setAttribute("aria-label", `Dificuldade ${bot.level} de ${LADDER_SIZE}`);
  for (let pip = 1; pip <= LADDER_SIZE; pip += 1) {
    const dot = document.createElement("i");
    if (pip <= bot.level) {
      dot.className = "on";
    }
    power.append(dot);
  }

  const reward = document.createElement("p");
  reward.className = "ladder-reward";
  const gem = document.createElement("span");
  gem.className = "balance-icon crystal";
  gem.setAttribute("aria-hidden", "true");
  const rewardLabel = document.createElement("span");
  rewardLabel.textContent = status === "cleared" ? `Recompensa recebida: ${rewardText(bot)}` : `Recompensa: ${rewardText(bot)}`;
  reward.append(gem, rewardLabel);

  const button = document.createElement("button");
  button.type = "button";
  button.className = "ladder-go";
  if (status === "locked") {
    button.textContent = "Trancado";
    button.disabled = true;
    const hint = document.createElement("span");
    hint.className = "sr-only";
    hint.id = `ladder-hint-${bot.level}`;
    hint.textContent = `Vença o nível ${bot.level - 1} para abrir.`;
    button.setAttribute("aria-describedby", hint.id);
    article.append(badge, portrait, name, title, power, reward, button, hint);
    const need = document.createElement("p");
    need.className = "ladder-need";
    need.setAttribute("aria-hidden", "true");
    need.textContent = `Vença o nível ${bot.level - 1}`;
    article.insertBefore(need, button);
    return article;
  }
  button.textContent = status === "cleared" ? "Desafiar de novo" : "Desafiar";
  button.disabled = options.blocked !== null;
  button.addEventListener("click", () => options.onChallenge(bot.level));
  article.append(badge, portrait, name, title, power, reward, button);
  return article;
}

/** Faixa de resultado que aparece sobre o duelo quando ele termina na escada. */
export function renderLadderResult(options: {
  readonly level: number;
  readonly won: boolean;
  readonly outcome: LadderOutcome | null;
  readonly botName: string;
  readonly onRetry: () => void;
  readonly onNext: (() => void) | null;
  readonly onLadder: () => void;
}): HTMLElement {
  const panel = document.createElement("section");
  panel.className = options.won ? "ladder-result is-win" : "ladder-result is-loss";
  panel.setAttribute("role", "alertdialog");
  panel.setAttribute("aria-label", options.won ? "Vitória" : "Derrota");
  const heading = document.createElement("h2");
  heading.textContent = options.won ? "Vitória!" : "Derrota";
  const line = document.createElement("p");
  if (!options.won) {
    line.textContent = `${options.botName} levou a melhor. Ajuste o deck e tente de novo.`;
  } else if (options.outcome !== null && options.outcome.firstClear) {
    line.textContent = options.outcome.unlocked === null
      ? `Você derrotou ${options.botName} e completou a escada!`
      : `Você derrotou ${options.botName}. O nível ${options.outcome.unlocked} está liberado.`;
  } else {
    line.textContent = `Você derrotou ${options.botName} de novo.`;
  }
  panel.append(heading, line);
  const reward = options.outcome?.reward ?? null;
  if (options.won && reward !== null) {
    const prize = document.createElement("p");
    prize.className = "ladder-prize";
    const parts = [`${formatNumber(reward.crystals)} Cristais`];
    if (reward.essence > 0) {
      parts.push(`${formatNumber(reward.essence)} Essência`);
    }
    prize.textContent = `Recompensa: ${parts.join(" + ")}`;
    panel.append(prize);
  }
  const buttons = document.createElement("div");
  buttons.className = "ladder-result-actions";
  const make = (text: string, onClick: () => void, primary: boolean): HTMLButtonElement => {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = text;
    if (primary) {
      button.classList.add("is-primary");
    }
    button.addEventListener("click", onClick);
    return button;
  };
  if (options.won && options.onNext !== null) {
    buttons.append(make(`Próximo: nível ${options.level + 1}`, options.onNext, true));
  }
  if (!options.won) {
    buttons.append(make("Tentar de novo", options.onRetry, true));
  }
  buttons.append(make("Voltar à escada", options.onLadder, options.won && options.onNext === null));
  panel.append(buttons);
  return panel;
}