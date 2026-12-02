/**
 * Perfil de habilidade do bot. Cada degrau da escada de oponentes usa um perfil mais afiado:
 * menos erro, mais critério com posição, virada e retaliação.
 */
export interface BotSkill {
  /** 0 = nível antigo "Normal" (heurística fixa, sem erro); 1 a 10 = degraus da escada. */
  readonly tier: number;
  /** Como o bot decide. `random` joga qualquer ação proativa; `rules` segue a heurística antiga; `search` simula e avalia. */
  readonly engine: "random" | "rules" | "search";
  /** Chance (0 a 1) de trocar a melhor jogada por uma jogada razoável, porém pior. */
  readonly mistake: number;
  /** Ruído somado à nota de cada jogada (em pontos de avaliação). */
  readonly noise: number;
  /** Escolhe ataque, defesa ou muda de posição conforme o campo do oponente. */
  readonly stance: boolean;
  /** Baixa monstro virado para baixo e vira quando compensa. */
  readonly faceDown: boolean;
  /** Peso (0 a 1) do risco de ficar exposto ao contra-ataque. */
  readonly caution: number;
  /** Olha uma jogada adiante na fase de batalha. */
  readonly foresight: boolean;
}

export const LADDER_SIZE = 10;

/** Nível antigo "Fácil": ação aleatória, mas nunca virada nem troca de posição por sorteio. */
export const EASY_SKILL: BotSkill = {
  tier: 1, engine: "random", mistake: 1, noise: 0, stance: false, faceDown: false, caution: 0, foresight: false,
};

/** Nível antigo "Normal": heurística fixa, determinística. */
export const NORMAL_SKILL: BotSkill = {
  tier: 0, engine: "rules", mistake: 0, noise: 0, stance: false, faceDown: false, caution: 0, foresight: false,
};

const search = (tier: number, mistake: number, noise: number, rest: Partial<BotSkill> = {}): BotSkill => ({
  tier, engine: "search", mistake, noise, stance: false, faceDown: false, caution: 0, foresight: false, ...rest,
});

const TIERS: readonly BotSkill[] = [
  EASY_SKILL,
  search(2, 0.75, 1200),
  search(3, 0.55, 900),
  search(4, 0.38, 600),
  search(5, 0.31, 480, { stance: true, caution: 0.3 }),
  search(6, 0.12, 200, { stance: true, caution: 0.55, faceDown: true }),
  search(7, 0.09, 150, { stance: true, caution: 0.7, faceDown: true }),
  search(8, 0.05, 80, { stance: true, caution: 0.85, faceDown: true, foresight: true }),
  search(9, 0.02, 30, { stance: true, caution: 1, faceDown: true, foresight: true }),
  search(10, 0, 0, { stance: true, caution: 1, faceDown: true, foresight: true }),
];
/** Perfil do degrau `tier` (1 a 10). Valores fora da faixa são limitados. */
export function botSkill(tier: number): BotSkill {
  const index = Math.min(TIERS.length, Math.max(1, Math.floor(tier))) - 1;
  const skill = TIERS[index];
  if (skill === undefined) {
    throw new Error("Degrau de bot inválido.");
  }
  return skill;
}

export const BOT_SKILLS: readonly BotSkill[] = TIERS;