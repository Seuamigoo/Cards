import { describe, expect, it } from "vitest";
import { GameMatch } from "../../src/domain/index";
import type { BoardState, Card, MonsterCard, Rng } from "../../src/domain/index";
import { applyDuelInput, duelOffers, initialDuelView } from "../../app/src/board/duel";
import type { DuelViewState } from "../../app/src/board/duel";
import { drawPending, FRESH_TRACKER, stepDraws } from "../../app/src/board/draw";
import { diffField, snapshotField } from "../../app/src/board/fieldDiff";
import { fieldOrientation, levelStars } from "../../app/src/board/fieldLayout";
import { fanPoses, handSpacing, stageFit } from "../../app/src/board/handFan";
import { zoomTarget } from "../../app/src/board/zoom";

const orderedRng: Rng = { next: () => 0.999 };

function monster(id: string): MonsterCard {
  return { id, name: id, rarity: "comum", kind: "monster", level: 3, atk: 1000, def: 800, tags: ["HUMAN", "WARRIOR"], keywords: [] };
}

function spell(id: string): Card {
  return { id, name: id, rarity: "comum", kind: "spell" };
}

function matchOf(cards: Card[]): GameMatch {
  const deck = [...cards, ...cards, ...cards];
  const match = new GameMatch("classic", ["voce", "bot"], undefined, { decks: [deck, deck], rng: orderedRng });
  match.dispatch({ type: "advancePhase" });
  return match;
}

function toNextDraw(match: GameMatch): void {
  for (let step = 0; step < 30; step += 1) {
    const state = match.getState();
    if (state.turn >= 3 && state.phase === "draw" && state.activePlayerIndex === 0) {
      return;
    }
    match.dispatch({ type: "advancePhase" });
  }
  throw new Error("Não chegou à fase de compra do jogador.");
}

function selecting(view: DuelViewState, handIndex: number, zoneIndex: number | null = null): DuelViewState {
  return { ...view, selection: { handIndex, tributes: [], materials: [], zoneIndex } };
}

describe("fase de compra: clique no deck", () => {
  it("a compra pendente aparece na fase de compra do jogador e some depois", () => {
    const match = matchOf([monster("a"), monster("b"), monster("c")]);
    expect(drawPending(match.getState(), 0)).toBe(false);
    toNextDraw(match);
    const state = match.getState();
    expect(drawPending(state, 0)).toBe(true);
    expect(drawPending(state, 1)).toBe(false);
  });

  it("o clique no deck vira a ação legal advancePhase só enquanto a compra está pendente", () => {
    const match = matchOf([monster("a"), monster("b"), monster("c")]);
    expect(applyDuelInput(match.getState(), 0, initialDuelView(), { type: "draw-deck" }).action).toBeNull();
    toNextDraw(match);
    const result = applyDuelInput(match.getState(), 0, initialDuelView(), { type: "draw-deck" });
    expect(result.action).toEqual({ type: "advancePhase" });
    const next = match.dispatch(result.action ?? { type: "advancePhase" });
    expect(next.ok).toBe(true);
    expect(match.getState().phase).toBe("main1");
    expect(drawPending(match.getState(), 0)).toBe(false);
  });

  it("a carta fica escondida (sem animação) até o clique e então voa do deck", () => {
    const before = { deck: 35, hand: 5 };
    const dealt = { deck: 34, hand: 6 };
    const waiting = stepDraws({ ...FRESH_TRACKER, you: before, opponent: before }, dealt, before, true);
    expect(waiting.counts.you).toBe(0);
    expect(waiting.tracker.waiting).toBe(true);
    const clicked = stepDraws(waiting.tracker, dealt, before, false);
    expect(clicked.counts.you).toBe(1);
    const later = stepDraws(clicked.tracker, dealt, before, false);
    expect(later.counts.you).toBe(0);
  });
});

describe("escolha ao jogar a carta", () => {
  it("monstro: oferece Ataque, Defesa e Virado para baixo no slot escolhido", () => {
    const match = matchOf([monster("a"), monster("b"), monster("c")]);
    const view = selecting(initialDuelView(), 0, 0);
    const labels = duelOffers(match.getState(), 0, view.selection).pending.map((item) => item.label);
    expect(labels).toEqual(expect.arrayContaining(["Ataque", "Defesa", "Virado para baixo"]));
  });

  it("virado para baixo despacha a invocação com faceDown e o monstro entra de costas em defesa", () => {
    const match = matchOf([monster("a"), monster("b"), monster("c")]);
    const view = selecting(initialDuelView(), 0, 0);
    const offers = duelOffers(match.getState(), 0, view.selection);
    const down = offers.pending.find((item) => item.label === "Virado para baixo");
    expect(down).toBeDefined();
    const result = applyDuelInput(match.getState(), 0, view, { type: "pending", id: down?.id ?? "" });
    expect(result.action).not.toBeNull();
    expect(match.dispatch(result.action ?? { type: "advancePhase" }).ok).toBe(true);
    const slot = match.getState().players[0].monsterZone[0];
    expect(slot?.faceDown).toBe(true);
    expect(slot?.position).toBe("defense");
  });

  it("magia: o slot abre a escolha Ativar ou Baixar virada em vez de jogar direto", () => {
    const match = matchOf([spell("s1"), spell("s2"), spell("s3")]);
    const view = selecting(initialDuelView(), 0);
    const opened = applyDuelInput(match.getState(), 0, view, { type: "spell", zoneIndex: 0 });
    expect(opened.action).toBeNull();
    expect(opened.view.selection.zoneIndex).toBe(0);
    const labels = duelOffers(match.getState(), 0, opened.view.selection).pending.map((item) => item.label);
    expect(labels).toEqual(expect.arrayContaining(["Ativar", "Baixar virada"]));
    const activate = duelOffers(match.getState(), 0, opened.view.selection).pending.find((item) => item.label === "Ativar");
    const played = applyDuelInput(match.getState(), 0, opened.view, { type: "pending", id: activate?.id ?? "" });
    expect(played.action?.type).toBe("playSpell");
    const set = duelOffers(match.getState(), 0, opened.view.selection).pending.find((item) => item.label === "Baixar virada");
    expect(applyDuelInput(match.getState(), 0, opened.view, { type: "pending", id: set?.id ?? "" }).action?.type).toBe("setSpellTrap");
  });
});

describe("painel de zoom", () => {
  function state(): BoardState {
    return matchOf([monster("a"), monster("b"), monster("c")]).getState();
  }

  it("mostra a carta da mão selecionada e nada sem seleção", () => {
    const s = state();
    expect(zoomTarget(s, 0, initialDuelView())).toBeNull();
    const target = zoomTarget(s, 0, selecting(initialDuelView(), 1));
    expect(target?.origin).toBe("hand");
    expect(target?.card.id).toBe(s.players[0].hand[1]?.id);
  });

  it("X ou Esc (zoomClosed) fecha o painel; nova seleção o reabre", () => {
    const s = state();
    const closed = applyDuelInput(s, 0, selecting(initialDuelView(), 0), { type: "close-zoom" });
    expect(zoomTarget(s, 0, closed.view)).toBeNull();
    const reopened = applyDuelInput(s, 0, closed.view, { type: "hand", index: 1 });
    expect(zoomTarget(s, 0, reopened.view)?.card.id).toBe(s.players[0].hand[1]?.id);
  });

  it("deselecionar a carta fecha o painel", () => {
    const s = state();
    const selected = applyDuelInput(s, 0, initialDuelView(), { type: "hand", index: 0 });
    expect(zoomTarget(s, 0, selected.view)).not.toBeNull();
    const toggled = applyDuelInput(s, 0, selected.view, { type: "hand", index: 0 });
    expect(zoomTarget(s, 0, toggled.view)).toBeNull();
  });
});

describe("campo estilo Duel Links", () => {
  it("orientação: ataque em pé; defesa e virado deitados; magia/armadilha/torre em pé", () => {
    expect(fieldOrientation("monster", "attack", true)).toBe("vertical");
    expect(fieldOrientation("monster", "defense", true)).toBe("horizontal");
    expect(fieldOrientation("monster", "defense", false)).toBe("horizontal");
    expect(fieldOrientation("spell", null, false)).toBe("vertical");
    expect(fieldOrientation("trap", null, false)).toBe("vertical");
    expect(fieldOrientation("tower", null, true)).toBe("vertical");
    expect(fieldOrientation("biome", null, true)).toBe("vertical");
  });

  it("estrelas de nível", () => {
    expect(levelStars(4)).toBe("★★★★");
    expect(levelStars(0)).toBe("");
    expect(levelStars(13)).toBe("★×13");
  });

  it("diff do campo: carta nova aparece, virar de baixo para cima é flip, magia lançada é cast", () => {
    const match = matchOf([monster("a"), monster("b"), monster("c")]);
    const first = snapshotField(match.getState());
    expect(diffField(null, first)).toEqual([]);
    match.dispatch({ type: "summonMonster", handIndex: 0, zoneIndex: 2, position: "defense", tributeZoneIndexes: [], faceDown: true });
    const second = snapshotField(match.getState());
    expect(diffField(first, second)).toEqual([{ kind: "appear", zone: "monster", player: 0, zoneIndex: 2 }]);
    expect(diffField(second, second)).toEqual([]);

    const spells = matchOf([spell("s1"), spell("s2"), spell("s3")]);
    const before = snapshotField(spells.getState());
    spells.dispatch({ type: "playSpell", handIndex: 0, zoneIndex: 0 });
    const cast = diffField(before, snapshotField(spells.getState()));
    expect(cast).toHaveLength(1);
    expect(cast[0]?.kind).toBe("cast");
  });
});

describe("mão em leque e ajuste do palco", () => {
  it("espaçamento: cartas soltas com folga e sobrepostas só quando faltar largura", () => {
    expect(handSpacing(1, 98, 560)).toBe(0);
    expect(handSpacing(4, 98, 560)).toBe(6);
    expect(handSpacing(8, 98, 560)).toBeLessThan(0);
    const total = 10 * 98 + 9 * handSpacing(10, 98, 560);
    expect(total).toBeLessThanOrEqual(562);
  });

  it("leque simétrico: o centro fica reto e as pontas descem mais", () => {
    const poses = fanPoses(5);
    expect(poses[2]?.angle).toBe(0);
    expect(poses[0]?.angle).toBe(-(poses[4]?.angle ?? 0));
    expect(poses[0]?.drop).toBeGreaterThan(poses[2]?.drop ?? 0);
    expect(fanPoses(0)).toEqual([]);
  });

  it("escala do tabuleiro cabe na altura e na largura e tem limites", () => {
    expect(stageFit(1000, 400, 760, 520)).toBeLessThan(1);
    expect(stageFit(1000, 400, 760, 520) * 520 * 0.9).toBeLessThanOrEqual(400.5);
    expect(stageFit(5000, 5000, 760, 520)).toBe(1.45);
    expect(stageFit(10, 10, 760, 520)).toBe(0.45);
    expect(stageFit(0, 400, 760, 520)).toBe(1);
  });
});