import "./board.css";
import { opponentOf } from "../../../src/domain/index";
import type { BoardState, Card, Phase, PlayerIndex, PlayerState, SpellTrapCard } from "../../../src/domain/index";
import { bandFromCard, fieldMonsterBand, fieldTowerBand, monsterBand, towerBand } from "./bands";
import type { NameBand } from "./bands";
import { cardInstanceKey } from "./cardKey";
import { faceCopy } from "./catalogText";
import { duelOffers, phaseLabel } from "./duel";
import type { DuelInput, DuelOffers, DuelSelection, DuelViewState, PendingAction, SlotCue, SlotRole, ZoneCue } from "./duel";
import { deckLayers, drawPending, trackDraws } from "./draw";
import { playDrawFx } from "./drawFx";
import { renderCardFace, renderCardImage } from "./face";
import { renderFieldCard } from "./fieldCard";
import { trackField } from "./fieldDiff";
import { hideArriving, playFieldFx } from "./fieldFx";
import { fanPoses, handSpacing, stageFit } from "./handFan";
import { kindLabel, rarityLabel, zoomTarget } from "./zoom";
import type { ZoomTarget } from "./zoom";
import { fxClass } from "./fx";
import type { BoardFx } from "./fx";

export function renderDuel(options: {
  readonly state: BoardState;
  readonly viewer: PlayerIndex;
  readonly view: DuelViewState;
  readonly texts: ReadonlyMap<string, string>;
  readonly error: string | null;
  readonly fx?: readonly BoardFx[];
  readonly onMode?: (mode: string) => void;
  readonly modeId?: string;
  readonly onBack?: () => void;
  /** Nome do adversário no marcador de vida (ex.: bot da escada). Padrão: "Oponente". */
  readonly opponentName?: string;
  readonly onInput: (input: DuelInput) => void;
}): HTMLElement {
  const { state, viewer, view, texts, error, onInput } = options;
  const fx = options.fx ?? [];
  const draws = trackDraws(state, viewer);
  const changes = trackField(state);
  const waitingDraw = drawPending(state, viewer);
  const offers = duelOffers(state, viewer, view.selection);
  const zoom = zoomTarget(state, viewer, view);
  const root = document.createElement("section");
  root.className = "duel";
  root.dataset.mode = state.config.mode;
  root.style.setProperty("--monster-slots", String(state.config.monsterSlots));
  root.style.setProperty("--spell-slots", String(state.config.spellTrapSlots));

  const heading = document.createElement("h1");
  heading.className = "sr-only";
  heading.textContent = "Duelo";
  const status = document.createElement("p");
  status.className = "sr-only";
  status.textContent = offers.status;
  const summary = document.createElement("p");
  summary.className = "sr-only";
  summary.textContent = `Campo com ${state.config.monsterSlots} slots de monstro e ${state.config.spellTrapSlots} slots de magia ou armadilha.`;
  const stage = document.createElement("div");
  stage.className = "table-stage";
  const plane = document.createElement("div");
  plane.className = planeClass(state);
  const attackerAtk = attackerAttack(state, viewer, view.selection);
  const sideOptions = { state, viewer, offers, texts, view, fx, onInput, waitingDraw, attackerAtk };
  plane.append(
    renderSide({ ...sideOptions, player: state.players[opponentOf(viewer)], playerIndex: opponentOf(viewer), opponent: true }),
    renderSide({ ...sideOptions, player: state.players[viewer], playerIndex: viewer, opponent: false }),
  );
  stage.append(plane);
  const center = document.createElement("div");
  center.className = "duel-center";
  center.append(
    renderHud(state, viewer, offers, options.onBack, onInput, error, options.opponentName),
    heading,
    status,
    summary,
    stage,
    renderPositionChoice(offers, onInput),
    renderYourHand(state.players[viewer], viewer, view, texts, onInput, waitingDraw),
  );
  root.append(
    zoom === null ? emptyInspector() : renderZoomPanel(zoom, state, viewer, texts, onInput),
    center,
    renderRail(state, viewer, offers, options, waitingDraw),
  );
  const dialog = renderDialog(state, viewer, view, texts, onInput);
  if (dialog !== null) {
    root.append(dialog);
  }
  bindEscape(zoom !== null && dialog === null ? () => {
    if (root.isConnected) {
      onInput({ type: "close-zoom" });
    }
  } : null);
  installStageFit(stage, plane);
  hideArriving(root);
  playDrawFx(root, draws);
  playFieldFx(root, changes);
  return root;
}

function renderSide(options: {
  readonly state: BoardState;
  readonly player: PlayerState;
  readonly playerIndex: PlayerIndex;
  readonly viewer: PlayerIndex;
  readonly offers: DuelOffers;
  readonly texts: ReadonlyMap<string, string>;
  readonly view: DuelViewState;
  readonly fx: readonly BoardFx[];
  readonly onInput: (input: DuelInput) => void;
  readonly opponent: boolean;
  readonly waitingDraw: boolean;
  readonly attackerAtk: number | null;
}): HTMLElement {
  const section = document.createElement("section");
  section.className = options.opponent ? "side side-opponent" : "side side-you";
  section.setAttribute("aria-label", options.opponent ? "Campo do oponente" : "Seu campo");
  const name = document.createElement("h2");
  name.className = "sr-only";
  name.textContent = options.opponent ? "Oponente" : "Você";
  const resources = renderResources(options.player, options.playerIndex, options.fx, options.onInput);
  const drawClick = !options.opponent && options.waitingDraw ? () => options.onInput({ type: "draw-deck" }) : null;
  const deck = renderDeckStack(options.player.deck.length, options.opponent, drawClick);
  // O deck fica dentro do campo, logo abaixo do Bioma (o do oponente espelhado, ao lado do Bioma dele).
  const board = renderField(options, options.opponent, options.opponent ? deck : resources, options.opponent ? resources : deck);
  if (options.opponent) {
    const head = document.createElement("div");
    head.className = "opp-head";
    head.append(renderHiddenHand(options.player.hand.length));
    section.append(name, head, board);
  } else {
    section.append(name, board);
  }
  return section;
}

function planeClass(state: BoardState): string {
  const ids = new Set<string>();
  for (const player of state.players) {
    if (player.biomeZone !== null) {
      ids.add(player.biomeZone.id);
    }
  }
  const classes = ["table-plane"];
  if (ids.has("planicie-dourada")) {
    classes.push("biome-planicie");
  }
  if (ids.has("pantano-das-lapides")) {
    classes.push("biome-pantano");
  }
  if (ids.size > 0 && !ids.has("planicie-dourada") && !ids.has("pantano-das-lapides")) {
    classes.push("biome-generic");
  }
  return classes.join(" ");
}

function renderHud(
  state: BoardState,
  viewer: PlayerIndex,
  offers: DuelOffers,
  onBack: (() => void) | undefined,
  onInput: (input: DuelInput) => void,
  error: string | null,
  opponentName = "Oponente",
): HTMLElement {
  const hud = document.createElement("header");
  hud.className = "hud";
  const foe = state.players[opponentOf(viewer)];
  const you = state.players[viewer];
  const left = document.createElement("div");
  left.className = "hud-left";
  left.append(hpReadout(foe.hp, state.config.playerHp, opponentName, offers.attackPlayer?.label ?? null, () => onInput({ type: "opponent-player" })));
  if (onBack !== undefined) {
    const back = document.createElement("button");
    back.type = "button";
    back.className = "hud-back";
    back.textContent = "Voltar";
    back.addEventListener("click", onBack);
    left.append(back);
  }
  const center = document.createElement("div");
  center.className = "hud-center";
  const phase = document.createElement("p");
  phase.className = "phase-center";
  phase.textContent = offers.status;
  // A dica de fase mora no HUD (antes ficava numa faixa acima da mão).
  const hint = document.createElement("p");
  hint.className = "duel-hint";
  hint.setAttribute("aria-live", "polite");
  hint.textContent = offers.hint;
  center.append(phase, hint);
  if (error !== null && error.length > 0) {
    const alert = document.createElement("p");
    alert.className = "duel-error";
    alert.setAttribute("role", "alert");
    alert.textContent = error;
    center.append(alert);
  }
  const right = document.createElement("div");
  right.className = "hud-right";
  const hp = document.createElement("p");
  hp.className = "hp hp-you";
  hp.textContent = `Você ${you.hp}/${state.config.playerHp}`;
  right.append(hp);
  hud.append(left, center, right);
  return hud;
}

function hpReadout(
  current: number,
  max: number,
  who: string,
  attackLabel: string | null,
  onAttack: () => void,
): HTMLElement {
  const text = `${who} ${current}/${max}`;
  if (attackLabel === null) {
    const hp = document.createElement("p");
    hp.className = "hp";
    hp.textContent = text;
    return hp;
  }
  const button = document.createElement("button");
  button.type = "button";
  button.className = "hp hp-target";
  button.textContent = text;
  button.setAttribute("aria-label", `${attackLabel}. HP ${current} de ${max}`);
  button.addEventListener("click", onAttack);
  return button;
}

const PHASES: readonly Phase[] = ["draw", "main1", "battle", "main2", "end"];

/** Trilho à direita: fases, botões de fase e as pilhas do jogador com contagem. */
function renderRail(
  state: BoardState,
  viewer: PlayerIndex,
  offers: DuelOffers,
  options: { readonly onMode?: (mode: string) => void; readonly modeId?: string; readonly onInput: (input: DuelInput) => void },
  waitingDraw: boolean,
): HTMLElement {
  const { onInput } = options;
  const rail = document.createElement("aside");
  rail.className = "duel-rail";
  rail.setAttribute("aria-label", "Fases e pilhas");
  const phases = document.createElement("ol");
  phases.className = "rail-phases";
  for (const phase of PHASES) {
    const item = document.createElement("li");
    item.textContent = phaseLabel(phase);
    if (phase === state.phase) {
      item.setAttribute("aria-current", "step");
    }
    phases.append(item);
  }
  rail.append(phases, renderHudActions(offers, onInput));
  if (options.onMode !== undefined) {
    rail.append(renderModeSelect(options.onMode, options.modeId));
  }
  const you = state.players[viewer];
  const piles = document.createElement("div");
  piles.className = "rail-piles";
  piles.append(
    railPile("Deck", you.deck.length, waitingDraw ? () => onInput({ type: "draw-deck" }) : null),
    railPile("Linhagem", you.lineageDeck.length, null),
    railPile("Limbo", you.limbo.length + you.graveyard.length, () => onInput({ type: "limbo", player: viewer })),
  );
  rail.append(piles);
  return rail;
}

function railPile(name: string, count: number, onClick: (() => void) | null): HTMLElement {
  const pile = document.createElement("button");
  pile.type = "button";
  pile.className = "rail-pile";
  pile.disabled = onClick === null;
  pile.setAttribute("aria-label", `${name}: ${count} ${noun(count)}`);
  pile.append(pileCount(count), pileName(name));
  if (onClick !== null) {
    pile.addEventListener("click", onClick);
  }
  return pile;
}

function emptyInspector(): HTMLElement {
  const panel = document.createElement("aside");
  panel.className = "zoom-panel is-empty";
  const hint = document.createElement("p");
  hint.textContent = "Selecione uma carta para ver os detalhes.";
  panel.append(hint);
  return panel;
}

/** ATK do monstro selecionado para atacar (prévia da Torre), ou `null`. */
function attackerAttack(state: BoardState, viewer: PlayerIndex, selection: DuelSelection): number | null {
  if (selection.handIndex !== null || selection.zoneIndex === null) {
    return null;
  }
  const band = fieldMonsterBand(state.players[viewer], selection.zoneIndex, state.players[opponentOf(viewer)]);
  return band?.kind === "monster" ? band.atk : null;
}

/** Selo da Torre: Nv e DEF atual/máx, rachadura abaixo de 50% e prévia do ataque no hover. */
function markTower(zone: HTMLElement, player: PlayerState, attackerAtk: number | null): void {
  const band = fieldTowerBand(player);
  if (band === null || band.kind !== "tower") {
    return;
  }
  zone.classList.toggle("is-cracked", band.current * 2 < band.printed);
  const badge = document.createElement("span");
  badge.className = "tower-badge";
  badge.textContent = `Nv — · DEF ${band.current}/${band.printed}`;
  if (attackerAtk !== null) {
    const preview = document.createElement("span");
    preview.className = "tower-preview";
    preview.textContent = attackerAtk > band.current ? "Cai: DEF 0" : `Resiste: DEF ${band.current}`;
    badge.append(preview);
  }
  zone.append(badge);
}

function renderHudActions(offers: DuelOffers, onInput: (input: DuelInput) => void): HTMLElement {
  const bar = document.createElement("div");
  bar.className = "hud-actions";
  for (const pending of offers.pending) {
    if (isChoiceAction(pending)) {
      continue;
    }
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = pending.label;
    button.setAttribute("aria-label", pending.label);
    button.addEventListener("click", () => onInput({ type: "pending", id: pending.id }));
    bar.append(button);
  }
  return bar;
}

/** Jogadas que o jogador escolhe ao lado da carta (posição, virada, ativar), não na barra do HUD. */
function isChoiceAction(pending: PendingAction): boolean {
  switch (pending.action.type) {
    case "summonMonster":
    case "fuseBrasa":
    case "setSpellTrap":
    case "playSpell":
    case "changePosition":
    case "flipMonster":
      return true;
    default:
      return false;
  }
}

function renderModeSelect(onMode: (mode: string) => void, modeId: string | undefined): HTMLSelectElement {
  const select = document.createElement("select");
  select.setAttribute("aria-label", "Modo do duelo");
  const modes: readonly (readonly [string, string])[] = [
    ["classic-easy", "Clássico fácil"],
    ["classic-normal", "Clássico normal"],
    ["blitz-easy", "Blitz fácil"],
    ["blitz-normal", "Blitz normal"],
    ["brasa", "Mesa com Dragão Brasa"],
  ];
  for (const [value, label] of modes) {
    const option = document.createElement("option");
    option.value = value;
    option.textContent = label;
    select.append(option);
  }
  if (modeId !== undefined) {
    select.value = modeId;
  }
  select.addEventListener("change", () => onMode(select.value));
  return select;
}

function renderPositionChoice(offers: DuelOffers, onInput: (input: DuelInput) => void): HTMLElement {
  const box = document.createElement("div");
  box.className = "position-choice";
  const choices = offers.pending.filter(isChoiceAction);
  if (choices.length === 0) {
    return box;
  }
  box.setAttribute("role", "group");
  box.setAttribute("aria-label", "Escolha a jogada: ataque, defesa, virado para baixo ou ativar");
  for (const choice of choices) {
    const button = document.createElement("button");
    button.type = "button";
    button.dataset.choice = choiceKind(choice);
    button.textContent = choice.label;
    button.setAttribute("aria-label", choice.label);
    button.addEventListener("click", () => onInput({ type: "pending", id: choice.id }));
    box.append(button);
  }
  return box;
}

function choiceKind(pending: PendingAction): string {
  const action = pending.action;
  if (action.type === "summonMonster") {
    return action.faceDown === true ? "down" : action.position;
  }
  if (action.type === "fuseBrasa") {
    return action.position;
  }
  if (action.type === "playSpell") {
    return "activate";
  }
  if (action.type === "setSpellTrap") {
    return "down";
  }
  return "other";
}

function renderField(options: {
  readonly state: BoardState;
  readonly player: PlayerState;
  readonly playerIndex: PlayerIndex;
  readonly offers: DuelOffers;
  readonly texts: ReadonlyMap<string, string>;
  readonly onInput: (input: DuelInput) => void;
  readonly opponent: boolean;
  readonly fx: readonly BoardFx[];
  readonly attackerAtk: number | null;
}, spellFirst: boolean, leadContent: HTMLElement | null, tailContent: HTMLElement | null): HTMLElement {
  const scroll = document.createElement("div");
  scroll.className = "board-scroll";
  const monsters = document.createElement("div");
  monsters.className = "field-line";
  const monsterRow = document.createElement("div");
  monsterRow.className = "monster-row";
  monsterRow.setAttribute("aria-label", "Slots de monstro");
  const monsterCues = options.opponent ? options.offers.opponentMonsterSlots : options.offers.monsterSlots;
  const orderedMonsters = options.opponent ? [...monsterCues].reverse() : monsterCues;
  const foe = options.state.players[opponentOf(options.playerIndex)];
  orderedMonsters.forEach((cue) => {
    monsterRow.append(renderMonsterSlot(options.player, options.playerIndex, cue, options.fx, options.onInput, options.opponent, foe));
  });
  const towerCue = options.opponent ? options.offers.opponentTower : options.offers.tower;
  const biomeCue = options.opponent ? options.offers.opponentBiome : options.offers.biome;
  const towerZone = renderZone(
    towerCue,
    towerFace(options.player),
    "Torre",
    zoneClick(towerCue, options.opponent, "tower", options.onInput),
    !options.opponent && towerCue.role === "play" ? (handIndex) => options.onInput({ type: "drop-tower", handIndex }) : null,
  );
  const biomeZone = renderZone(
    biomeCue,
    biomeFace(options.player),
    "Bioma",
    zoneClick(biomeCue, options.opponent, "biome", options.onInput),
    !options.opponent && biomeCue.role === "play" ? (handIndex) => options.onInput({ type: "drop-biome", handIndex }) : null,
  );
  towerZone.dataset.slot = `t:${options.playerIndex}:0`;
  markTower(towerZone, options.player, options.opponent && towerCue.role === "attack" ? options.attackerAtk : null);
  biomeZone.dataset.slot = `b:${options.playerIndex}:0`;
  if (options.opponent) {
    monsters.append(biomeZone, monsterRow, towerZone);
  } else {
    monsters.append(towerZone, monsterRow, biomeZone);
  }

  const spells = document.createElement("div");
  spells.className = "spell-line";
  const spellRow = document.createElement("div");
  spellRow.className = "spell-row";
  spellRow.setAttribute("aria-label", "Linha de magia e armadilha");
  const spellCues = options.opponent
    ? options.player.spellTrapZone.map((card, zoneIndex) => spellIdleCue(card, zoneIndex))
    : [...options.offers.spellSlots];
  const orderedSpells = options.opponent ? [...spellCues].reverse() : spellCues;
  orderedSpells.forEach((cue) => {
    spellRow.append(renderSpellSlot(options.player, options.playerIndex, cue, options.onInput, options.opponent));
  });
  const lead = document.createElement("div");
  lead.className = "spell-spacer";
  const tail = document.createElement("div");
  tail.className = "spell-spacer";
  if (leadContent !== null) {
    lead.append(leadContent);
  }
  if (tailContent !== null) {
    tail.append(tailContent);
  }
  spells.append(lead, spellRow, tail);
  if (spellFirst) {
    scroll.append(spells, monsters);
  } else {
    scroll.append(monsters, spells);
  }
  return scroll;
}

function spellIdleCue(card: SpellTrapCard | null, zoneIndex: number): SlotCue {
  const slotNumber = zoneIndex + 1;
  if (card === null) {
    return { zoneIndex, role: "idle", label: `Slot de magia e armadilha ${slotNumber} vazio`, pressed: false };
  }
  const kind = card.kind;
  switch (kind) {
    case "spell":
      return { zoneIndex, role: "idle", label: `Slot ${slotNumber}, Magia ${card.name}`, pressed: false };
    case "trap":
      return { zoneIndex, role: "idle", label: `Slot ${slotNumber}, Armadilha ${card.name}`, pressed: false };
    default: {
      const unexpected: never = kind;
      return { zoneIndex, role: "idle", label: String(unexpected), pressed: false };
    }
  }
}

function emptyFace(slotNumber: number): HTMLElement {
  const face = document.createElement("div");
  face.className = "empty-face";
  face.setAttribute("aria-hidden", "true");
  const index = document.createElement("span");
  index.className = "slot-index";
  index.textContent = String(slotNumber);
  face.append(index);
  return face;
}

function zoneClick(
  cue: ZoneCue,
  opponent: boolean,
  zone: "tower" | "biome",
  onInput: (input: DuelInput) => void,
): (() => void) | null {
  if (cue.role === "idle") {
    return null;
  }
  if (opponent) {
    return zone === "tower" ? () => onInput({ type: "opponent-tower" }) : null;
  }
  if (zone === "tower") {
    return () => onInput({ type: "tower" });
  }
  return () => onInput({ type: "biome" });
}

function renderMonsterSlot(
  player: PlayerState,
  playerIndex: PlayerIndex,
  cue: SlotCue,
  fx: readonly BoardFx[],
  onInput: (input: DuelInput) => void,
  opponent: boolean,
  foe: PlayerState,
): HTMLElement {
  const slot = document.createElement("div");
  slot.className = "monster-slot";
  slot.dataset.role = cue.role;
  slot.dataset.slot = `m:${playerIndex}:${cue.zoneIndex}`;
  const monster = player.monsterZone[cue.zoneIndex];
  const occupied = monster !== null && monster !== undefined;
  if (occupied) {
    const mark = fxClass(cardInstanceKey(monster.card, { player: playerIndex, zone: "monster", index: cue.zoneIndex }), fx);
    if (mark.length > 0) {
      slot.classList.add(mark);
    }
  }
  if (!opponent && (cue.role === "summon" || cue.role === "fuse")) {
    bindDrop(slot, (handIndex) => onInput({ type: "drop-monster", handIndex, zoneIndex: cue.zoneIndex }));
  }
  if (!occupied) {
    slot.classList.add("is-empty");
    slot.append(emptyFace(cue.zoneIndex + 1));
  } else {
    slot.append(renderMonsterStack(player, playerIndex, cue.zoneIndex, foe));
    if ((monster.materials?.length ?? 0) > 0) {
      slot.append(materialSeal(monster.card.name, monster.materials?.length ?? 0, playerIndex, cue.zoneIndex, onInput));
    }
  }
  if (cue.role === "idle") {
    slot.setAttribute("aria-label", cue.label);
    return slot;
  }
  const hit = document.createElement("button");
  hit.type = "button";
  hit.className = "slot-hit";
  hit.setAttribute("aria-label", cue.label);
  if (cue.pressed) {
    hit.setAttribute("aria-pressed", "true");
  }
  const captionText = slotCaption(cue.role);
  if (!occupied && captionText.length > 0) {
    const caption = document.createElement("span");
    caption.className = "slot-caption";
    caption.textContent = captionText;
    hit.append(caption);
  }
  hit.addEventListener("click", () => {
    onInput(opponent
      ? { type: "opponent-monster", zoneIndex: cue.zoneIndex }
      : { type: "own-monster", zoneIndex: cue.zoneIndex });
  });
  slot.append(hit);
  if (occupied && cue.role !== "select") {
    const caption = document.createElement("span");
    caption.className = "slot-caption overlay";
    caption.textContent = slotCaption(cue.role);
    slot.append(caption);
  }
  return slot;
}

function materialSeal(
  name: string,
  count: number,
  playerIndex: PlayerIndex,
  zoneIndex: number,
  onInput: (input: DuelInput) => void,
): HTMLButtonElement {
  const seal = document.createElement("button");
  seal.type = "button";
  seal.className = "material-seal";
  seal.textContent = String(count);
  seal.setAttribute("aria-label", `Ver ${count} materiais de ${name}`);
  seal.addEventListener("click", (event) => {
    event.stopPropagation();
    onInput({ type: "materials", player: playerIndex, zoneIndex });
  });
  return seal;
}

function renderMonsterStack(
  player: PlayerState,
  playerIndex: PlayerIndex,
  zoneIndex: number,
  foe: PlayerState,
): HTMLElement {
  const stack = document.createElement("div");
  const monster = player.monsterZone[zoneIndex];
  if (monster === null || monster === undefined) {
    return stack;
  }
  stack.className = "monster-stack";
  const materials = monster.materials ?? [];
  materials.forEach((_material, materialIndex) => {
    const peek = document.createElement("span");
    peek.className = "fc-peek";
    peek.style.setProperty("--peek", String(materialIndex + 1));
    peek.setAttribute("aria-hidden", "true");
    stack.append(peek);
  });
  const faceDown = monster.faceDown === true;
  const band = fieldMonsterBand(player, zoneIndex, foe);
  stack.append(renderFieldCard({
    card: monster.card,
    showFace: !faceDown,
    position: monster.position,
    atk: band?.kind === "monster" ? band.atk : monster.card.atk,
    def: band?.kind === "monster" ? band.def : monster.card.def,
    level: monster.card.level,
  }));
  void playerIndex;
  return stack;
}

function renderSpellSlot(
  player: PlayerState,
  playerIndex: PlayerIndex,
  cue: SlotCue,
  onInput: (input: DuelInput) => void,
  opponent: boolean,
): HTMLElement {
  const slot = document.createElement("div");
  slot.className = "spell-slot";
  slot.dataset.role = cue.role;
  slot.dataset.slot = `s:${playerIndex}:${cue.zoneIndex}`;
  const card = player.spellTrapZone[cue.zoneIndex];
  const occupied = card !== null && card !== undefined;
  if (!occupied) {
    slot.classList.add("is-empty");
    slot.append(emptyFace(cue.zoneIndex + 1));
  } else {
    // Magia e armadilha em campo estão baixadas (viradas para baixo): só o verso aparece.
    if (!opponent) {
      slot.dataset.cardKind = card.kind;
    }
    slot.append(renderFieldCard({ card, showFace: false, position: null, atk: null, def: null, level: null }));
  }
  if (!opponent && cue.role === "set") {
    bindDrop(slot, (handIndex) => onInput({ type: "drop-spell", handIndex, zoneIndex: cue.zoneIndex }));
  }
  if (cue.role === "idle" || opponent) {
    slot.setAttribute("aria-label", cue.label);
    return slot;
  }
  const hit = document.createElement("button");
  hit.type = "button";
  hit.className = "slot-hit";
  hit.setAttribute("aria-label", cue.label);
  if (!occupied) {
    const caption = document.createElement("span");
    caption.className = "slot-caption";
    caption.textContent = "Posicionar";
    hit.append(caption);
  }
  hit.addEventListener("click", () => onInput({ type: "spell", zoneIndex: cue.zoneIndex }));
  slot.append(hit);
  return slot;
}

function renderZone(
  cue: ZoneCue,
  content: HTMLElement | null,
  emptyLabel: string,
  onClick: (() => void) | null,
  onDrop: ((handIndex: number) => void) | null,
): HTMLElement {
  const zone = document.createElement("div");
  zone.className = "zone-side";
  zone.dataset.role = cue.role;
  if (content === null) {
    zone.classList.add("is-empty");
  } else {
    zone.append(content);
  }
  if (onClick === null) {
    if (content === null) {
      const name = document.createElement("span");
      name.className = "zone-name";
      name.textContent = emptyLabel;
      zone.append(name);
    }
    zone.setAttribute("aria-label", cue.label);
    return zone;
  }
  const hit = document.createElement("button");
  hit.type = "button";
  hit.className = "slot-hit";
  hit.setAttribute("aria-label", cue.label);
  if (content === null) {
    hit.textContent = cue.label;
  }
  hit.addEventListener("click", onClick);
  zone.append(hit);
  if (onDrop !== null) {
    bindDrop(zone, onDrop);
  }
  return zone;
}

function towerFace(player: PlayerState): HTMLElement | null {
  if (player.towerZone === null) {
    return null;
  }
  const band = fieldTowerBand(player);
  return renderFieldCard({
    card: player.towerZone.card,
    showFace: true,
    position: null,
    atk: null,
    def: band?.kind === "tower" ? band.current : player.towerZone.card.def,
    level: null,
  });
}

function biomeFace(player: PlayerState): HTMLElement | null {
  if (player.biomeZone === null) {
    return null;
  }
  return renderFieldCard({ card: player.biomeZone, showFace: true, position: null, atk: null, def: null, level: null });
}

const HAND_CARD_WIDTH = 98;
const HAND_MAX_WIDTH = 560;

/** Mão do jogador: cartas soltas em leque na borda de baixo do campo, sem faixa nem fundo. */
function renderYourHand(
  player: PlayerState,
  playerIndex: PlayerIndex,
  view: DuelViewState,
  texts: ReadonlyMap<string, string>,
  onInput: (input: DuelInput) => void,
  waitingDraw: boolean,
): HTMLElement {
  const row = document.createElement("div");
  row.className = "hand-fan hand-row";
  row.setAttribute("aria-label", "Sua mão");
  // Na fase de compra a carta nova só entra na mão quando o jogador clica no deck.
  const shown = waitingDraw ? player.hand.slice(0, -1) : player.hand;
  if (shown.length === 0) {
    row.classList.add("is-empty");
    return row;
  }
  const spacing = handSpacing(shown.length, HAND_CARD_WIDTH, HAND_MAX_WIDTH);
  const poses = fanPoses(shown.length);
  row.style.setProperty("--hand-gap", `${spacing}px`);
  shown.forEach((card, index) => {
    const pose = poses[index];
    const button = document.createElement("button");
    button.type = "button";
    button.className = "hand-card";
    button.style.setProperty("--fan", `${pose?.angle ?? 0}deg`);
    button.style.setProperty("--drop", `${pose?.drop ?? 0}px`);
    button.setAttribute("aria-pressed", view.selection.handIndex === index ? "true" : "false");
    button.setAttribute("aria-label", handLabel(card, texts));
    const tilt = document.createElement("span");
    tilt.className = "hand-tilt";
    const face = renderCardFace(
      card,
      bandFromCard(card),
      { effect: null, flavor: null },
      cardInstanceKey(card, { player: playerIndex, zone: "hand", index }),
    );
    face.removeAttribute("title");
    tilt.append(face);
    button.append(tilt);
    button.draggable = true;
    button.addEventListener("dragstart", (event) => {
      event.dataTransfer?.setData("text/plain", String(index));
      if (event.dataTransfer !== null) {
        event.dataTransfer.effectAllowed = "move";
      }
    });
    button.addEventListener("click", () => onInput({ type: "hand", index }));
    row.append(button);
  });
  return row;
}

function renderHiddenHand(count: number): HTMLElement {
  const row = document.createElement("div");
  row.className = "hand-row back-row";
  const noun = count === 1 ? "carta" : "cartas";
  row.setAttribute("aria-label", `Mão do oponente, ${count} ${noun}`);
  const shown = Math.min(count, 6);
  for (let index = 0; index < shown; index += 1) {
    const back = document.createElement("span");
    back.className = "card-back";
    back.setAttribute("aria-hidden", "true");
    row.append(back);
  }
  const total = document.createElement("span");
  total.className = "back-count";
  total.textContent = String(count);
  row.append(total);
  return row;
}

function renderResources(
  player: PlayerState,
  playerIndex: PlayerIndex,
  fx: readonly BoardFx[],
  onInput: (input: DuelInput) => void,
): HTMLElement {
  const row = document.createElement("div");
  row.className = "resources";
  const beyond = player.limbo.length + player.graveyard.length;
  const limbo = document.createElement("button");
  limbo.type = "button";
  limbo.className = `pile limbo-pile${pileMarked(fx, playerIndex, "limbo") || pileMarked(fx, playerIndex, "graveyard") ? " fx-pile" : ""}`;
  limbo.setAttribute("aria-label", `Limbo, ${beyond} ${noun(beyond)}. Ver cartas.`);
  limbo.append(pileCount(beyond), pileName("Limbo"));
  limbo.addEventListener("click", () => onInput({ type: "limbo", player: playerIndex }));
  row.append(limbo);
  return row;
}

/** Pilha de cartas em 3D na lateral: a altura acompanha o tamanho do deck. */
/** Pilha de cartas em 3D dentro do campo: a altura acompanha o tamanho do deck. Na fase de compra vira botão. */
function renderDeckStack(count: number, opponent: boolean, onDraw: (() => void) | null): HTMLElement {
  const stack = document.createElement(onDraw === null ? "div" : "button");
  stack.className = `deck-stack ${opponent ? "is-opponent" : "is-you"}${count === 0 ? " is-empty" : ""}`;
  if (onDraw === null) {
    stack.setAttribute("role", "img");
    stack.setAttribute("aria-label", `Deck: ${count} ${noun(count)}`);
  } else {
    (stack as HTMLButtonElement).type = "button";
    stack.classList.add("is-pending");
    stack.setAttribute("aria-label", `Deck: ${count} ${noun(count)}. Comprar uma carta.`);
    stack.addEventListener("click", onDraw);
  }
  const cake = document.createElement("div");
  cake.className = "deck-cake";
  cake.setAttribute("aria-hidden", "true");
  const layers = deckLayers(count);
  stack.style.setProperty("--layers", String(layers));
  // Bloco 3D: topo (verso da carta) mais duas laterais com listras de bordas de cartas.
  for (const face of layers === 0 ? ["deck-hole"] : ["deck-top", "deck-front", "deck-right"]) {
    const part = document.createElement("span");
    part.className = `deck-face ${face}`;
    cake.append(part);
  }
  const total = document.createElement("span");
  total.className = "deck-count";
  total.setAttribute("aria-hidden", "true");
  total.textContent = String(count);
  const label = document.createElement("span");
  label.className = "deck-label";
  label.setAttribute("aria-hidden", "true");
  label.textContent = onDraw === null ? "Deck" : "Comprar";
  stack.append(cake, total, label);
  return stack;
}

function pileMarked(fx: readonly BoardFx[], player: PlayerIndex, pile: "limbo" | "graveyard"): boolean {
  return fx.some((item) => item.kind === "pile" && item.player === player && item.pile === pile);
}

function renderDialog(
  state: BoardState,
  viewer: PlayerIndex,
  view: DuelViewState,
  texts: ReadonlyMap<string, string>,
  onInput: (input: DuelInput) => void,
): HTMLDialogElement | null {
  const dialogState = view.dialog;
  if (dialogState.type === "none") {
    return null;
  }
  const dialog = document.createElement("dialog");
  dialog.className = "pile-dialog";
  const title = document.createElement("h2");
  title.id = "duel-dialog-title";
  const grid = document.createElement("div");
  grid.className = "dialog-cards";
  switch (dialogState.type) {
    case "limbo":
    case "graveyard": {
      const owner = dialogState.player;
      title.textContent = owner === viewer ? "Seu Limbo" : "Limbo do oponente";
      const cards = [...state.players[owner].limbo, ...state.players[owner].graveyard];
      if (cards.length === 0) {
        const empty = document.createElement("p");
        empty.textContent = "O Limbo não tem cartas.";
        grid.append(empty);
      }
      cards.forEach((card, index) => {
        grid.append(renderCardFace(
          card,
          bandFromCard(card),
          faceCopy(card, texts),
          cardInstanceKey(card, { player: owner, zone: "limbo", index }),
        ));
      });
      break;
    }
    case "materials": {
      const owner = dialogState.player;
      const slot = state.players[owner].monsterZone[dialogState.zoneIndex];
      title.textContent = slot === null || slot === undefined ? "Materiais" : `Materiais de ${slot.card.name}`;
      const materials = slot?.materials ?? [];
      if (materials.length === 0) {
        const empty = document.createElement("p");
        empty.textContent = "Este monstro não tem materiais.";
        grid.append(empty);
      }
      materials.forEach((card, index) => {
        grid.append(renderCardFace(
          card,
          bandFromCard(card),
          faceCopy(card, texts),
          cardInstanceKey(card, { player: owner, zone: "material", index: dialogState.zoneIndex, material: index }),
        ));
      });
      break;
    }
    default: {
      const unexpected: never = dialogState;
      title.textContent = String(unexpected);
    }
  }
  dialog.setAttribute("aria-labelledby", title.id);
  const close = document.createElement("button");
  close.type = "button";
  close.className = "dialog-close";
  close.textContent = "Fechar";
  close.addEventListener("click", () => onInput({ type: "close-dialog" }));
  dialog.append(title, grid, close);
  dialog.addEventListener("cancel", (event) => {
    event.preventDefault();
    onInput({ type: "close-dialog" });
  });
  dialog.addEventListener("click", (event) => {
    if (event.target === dialog) {
      onInput({ type: "close-dialog" });
    }
  });
  queueMicrotask(() => {
    if (dialog.isConnected && !dialog.open) {
      dialog.showModal();
    }
  });
  return dialog;
}

function handLabel(card: Card, texts: ReadonlyMap<string, string>): string {
  const band = bandFromCard(card);
  const stats = statsText(band);
  const copy = faceCopy(card, texts);
  return [card.name, stats, copy.effect, copy.flavor].filter((line): line is string => line !== null && line.length > 0).join(". ");
}

function statsText(band: NameBand): string | null {
  switch (band.kind) {
    case "monster":
      return monsterBand(band.atk, band.def);
    case "tower":
      return towerBand(band.current, band.printed);
    case "plain":
      return null;
    default: {
      const unexpected: never = band;
      return String(unexpected);
    }
  }
}

function slotCaption(role: SlotRole): string {
  switch (role) {
    case "summon":
      return "";
    case "fuse":
      return "Fundir";
    case "tribute":
      return "Tributo";
    case "material":
      return "Material";
    case "set":
      return "Posicionar";
    case "attack":
      return "Atacar";
    case "select":
      return "Escolher";
    case "idle":
      return "";
    default: {
      const unexpected: never = role;
      return String(unexpected);
    }
  }
}

function pileCount(count: number): HTMLElement {
  const span = document.createElement("span");
  span.className = "pile-count";
  span.textContent = String(count);
  return span;
}

function pileName(name: string): HTMLElement {
  const span = document.createElement("span");
  span.className = "pile-name";
  span.textContent = name;
  return span;
}

function noun(count: number): string {
  return count === 1 ? "carta" : "cartas";
}

function bindDrop(target: HTMLElement, onDrop: (handIndex: number) => void): void {
  target.addEventListener("dragover", (event) => {
    event.preventDefault();
    if (event.dataTransfer !== null) {
      event.dataTransfer.dropEffect = "move";
    }
    target.classList.add("is-drop");
  });
  target.addEventListener("dragleave", () => {
    target.classList.remove("is-drop");
  });
  target.addEventListener("drop", (event) => {
    event.preventDefault();
    target.classList.remove("is-drop");
    const raw = event.dataTransfer?.getData("text/plain") ?? "";
    const handIndex = Number(raw);
    if (!Number.isInteger(handIndex) || handIndex < 0) {
      return;
    }
    onDrop(handIndex);
  });
}

/** Painel de zoom à esquerda: arte grande e o texto legível da carta selecionada. */
function renderZoomPanel(
  target: ZoomTarget,
  state: BoardState,
  viewer: PlayerIndex,
  texts: ReadonlyMap<string, string>,
  onInput: (input: DuelInput) => void,
): HTMLElement {
  const { card } = target;
  const copy = faceCopy(card, texts);
  const panel = document.createElement("aside");
  panel.className = "zoom-panel";
  panel.setAttribute("role", "region");
  panel.setAttribute("aria-label", `Detalhe da carta ${card.name}`);
  panel.setAttribute("aria-live", "polite");
  panel.dataset.rarity = card.rarity;
  const close = document.createElement("button");
  close.type = "button";
  close.className = "zoom-close";
  close.textContent = "×";
  close.setAttribute("aria-label", "Fechar detalhe da carta (Esc)");
  close.addEventListener("click", () => onInput({ type: "close-zoom" }));
  const art = document.createElement("div");
  art.className = "zoom-art";
  art.append(renderCardImage(card));
  const name = document.createElement("h2");
  name.className = "zoom-name";
  name.textContent = card.name;
  const meta = document.createElement("p");
  meta.className = "zoom-meta";
  const level = card.kind === "monster" ? ` · Nível ${card.level}` : "";
  meta.textContent = `${kindLabel(card.kind)}${level} · ${rarityLabel(card.rarity)}`;
  panel.append(close, art, name, meta);
  const stats = zoomStats(card, target, state, viewer);
  if (stats !== null) {
    const line = document.createElement("p");
    line.className = "zoom-stats";
    line.textContent = stats;
    panel.append(line);
  }
  if (card.kind === "monster" && (card.tags.length > 0 || card.keywords.length > 0)) {
    const chips = document.createElement("p");
    chips.className = "zoom-chips";
    chips.textContent = [...card.keywords, ...card.tags].join(" · ");
    panel.append(chips);
  }
  const body = document.createElement("div");
  body.className = "zoom-body";
  if (copy.effect !== null) {
    const effect = document.createElement("p");
    effect.className = "zoom-effect";
    effect.textContent = copy.effect;
    body.append(effect);
  }
  if (copy.flavor !== null) {
    const flavor = document.createElement("p");
    flavor.className = "zoom-flavor";
    flavor.textContent = copy.flavor;
    body.append(flavor);
  }
  if (copy.effect === null && copy.flavor === null) {
    const none = document.createElement("p");
    none.className = "zoom-flavor";
    none.textContent = "Sem texto de efeito.";
    body.append(none);
  }
  panel.append(body);
  return panel;
}

function zoomStats(card: Card, target: ZoomTarget, state: BoardState, viewer: PlayerIndex): string | null {
  if (card.kind === "monster") {
    if (target.origin === "field" && target.zoneIndex !== null) {
      const band = fieldMonsterBand(state.players[viewer], target.zoneIndex, state.players[opponentOf(viewer)]);
      if (band !== null && band.kind === "monster") {
        return `ATK ${band.atk} · DEF ${band.def}`;
      }
    }
    return `ATK ${card.atk} · DEF ${card.def}`;
  }
  if (card.kind === "tower") {
    return `DEF ${card.def}`;
  }
  return null;
}

let escapeClose: (() => void) | null = null;
let escapeBound = false;

/** Esc fecha o painel de zoom do duelo atual (um só listener no documento). */
function bindEscape(handler: (() => void) | null): void {
  escapeClose = handler;
  if (escapeBound || typeof document === "undefined") {
    return;
  }
  escapeBound = true;
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && escapeClose !== null) {
      escapeClose();
    }
  });
}

let lastFit = 1;
let fitObserver: ResizeObserver | null = null;

/** Ajusta a escala do tabuleiro à altura e à largura da janela (sem cortar o campo). */
function installStageFit(stage: HTMLElement, plane: HTMLElement): void {
  plane.style.setProperty("--fit", String(lastFit));
  fitObserver?.disconnect();
  if (typeof ResizeObserver !== "function") {
    return;
  }
  const apply = (): void => {
    const style = getComputedStyle(stage);
    const availW = stage.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
    const availH = stage.clientHeight - parseFloat(style.paddingTop) - parseFloat(style.paddingBottom);
    const next = stageFit(availW, availH, plane.offsetWidth, plane.offsetHeight);
    if (Math.abs(next - lastFit) > 0.004) {
      lastFit = next;
      plane.style.setProperty("--fit", String(next));
    }
  };
  fitObserver = new ResizeObserver(apply);
  fitObserver.observe(stage);
  fitObserver.observe(plane);
}
