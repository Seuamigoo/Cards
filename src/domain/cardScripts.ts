export const DRAGAO_BRASA_ID = "dragao-brasa";
export const FILHOTE_BRASA_ID = "filhote-de-brasa";

export type OnSummon =
  | { readonly kind: "enemyTowerDef"; readonly amount: number }
  | { readonly kind: "draw"; readonly count: number; readonly ifAnotherTag?: string }
  | { readonly kind: "heal"; readonly amount: number; readonly perTag?: string; readonly ifAnotherTag?: string }
  | { readonly kind: "damage"; readonly amount: number }
  | { readonly kind: "drain"; readonly amount: number }
  | { readonly kind: "debuffOne"; readonly amount: number }
  | { readonly kind: "debuffAll"; readonly amount: number };

/** Magias sem alvo: resolvem ao ativar, sem escolha do jogador. */
export type OnActivate =
  | { readonly kind: "heal"; readonly amount: number; readonly ifTag?: string; readonly boosted?: number }
  | { readonly kind: "damage"; readonly amount: number; readonly ifTag?: string; readonly boosted?: number }
  | { readonly kind: "draw"; readonly count: number; readonly minTag?: { readonly tag: string; readonly count: number } }
  | {
      readonly kind: "buffOwn";
      readonly atk: number;
      /** Só resolve se você controla um monstro com esta tag. */
      readonly ifTag?: string;
      /** Só os seus monstros com esta tag recebem o bônus. */
      readonly tag?: string;
      /** O bônus é multiplicado pela quantidade de monstros seus com esta tag. */
      readonly perTag?: string;
    };

export interface GrantAura {
  readonly kind: "grant";
  readonly tag: string;
  readonly classTag?: string;
  readonly othersOnly: boolean;
  readonly atk?: number;
  readonly def?: number;
  readonly impeto?: boolean;
}

export interface SelfPerOther {
  readonly kind: "perOther";
  readonly tag: string;
  readonly atk: number;
  readonly max?: number;
}

/** "terrestrial" = monstro que não é Dragão, Anjo nem Elemental. */
export type BiomeMod =
  | { readonly kind: "tag"; readonly tag: string; readonly atk?: number; readonly def?: number }
  | { readonly kind: "terrestrial"; readonly atk?: number; readonly def?: number };

export interface CardScript {
  readonly special?: "brasa";
  readonly onSummon?: OnSummon;
  readonly onActivate?: OnActivate;
  readonly aura?: GrantAura | SelfPerOther;
  readonly biomeAura?: readonly BiomeMod[];
  readonly towerDef?: number;
  readonly activateHeal?: number;
  readonly onBattleDestroy?: number;
  readonly onDestroyedInBattle?: number;
}

const towerHit = (amount: number): OnSummon => ({ kind: "enemyTowerDef", amount });
const drawOne: OnSummon = { kind: "draw", count: 1 };
const debuffOne = (amount: number): OnSummon => ({ kind: "debuffOne", amount });
const debuffAll = (amount: number): OnSummon => ({ kind: "debuffAll", amount });
const grant = (tag: string, stats: { readonly atk?: number; readonly def?: number }, othersOnly = false): GrantAura => ({
  kind: "grant",
  tag,
  othersOnly,
  ...stats,
});

const mod = (tag: string, stats: { readonly atk?: number; readonly def?: number }): BiomeMod => ({
  kind: "tag",
  tag,
  ...stats,
});

export const CARD_SCRIPTS: Readonly<Record<string, CardScript>> = {
  // Set Despertar
  [FILHOTE_BRASA_ID]: { onDestroyedInBattle: 300 },
  [DRAGAO_BRASA_ID]: { special: "brasa" },
  "cleriga-da-aurora": { activateHeal: 500 },
  "capita-lyra-valmont": { aura: grant("HUMAN", { atk: 100 }, true) },
  "paladino-do-estandarte": { towerDef: 500 },
  "rei-aldren": { aura: { kind: "perOther", tag: "HUMAN", atk: 200 } },
  "serpe-das-cinzas": { onSummon: debuffOne(500) },
  "draconato-kaelthar": { aura: grant("HUMAN", { atk: 200 }) },
  "ceifador-carmesim": { onBattleDestroy: 300 },
  "oraculo-das-copas": { onSummon: drawOne },
  "arqueira-mor-sylwen": {
    aura: { kind: "grant", tag: "ELF", classTag: "ARCHER", othersOnly: true, atk: 200 },
  },
  "sacerdote-das-runas": { towerDef: 300 },
  "rei-ferreiro-thorvak": { aura: grant("DWARF", { def: 300 }, true) },
  "querubim-vigia": { onSummon: { kind: "heal", amount: 300 } },
  "serafim-justiceiro": { activateHeal: 500 },
  "calculista-de-cobre": { onSummon: { kind: "draw", count: 1, ifAnotherTag: "AUTOMATON" } },
  "colosso-de-aco": { aura: { kind: "perOther", tag: "AUTOMATON", atk: 200, max: 600 } },
  "xama-coruja": { activateHeal: 300 },
  "alfa-da-matilha": {
    aura: { kind: "grant", tag: "BEAST", othersOnly: true, atk: 200, impeto: true },
  },
  "espirito-da-nevoa": { onSummon: debuffOne(400) },
  "ondina-da-fonte": { activateHeal: 400 },
  "tita-da-tempestade": { onSummon: debuffAll(500) },
  "bruxa-das-mares": { onSummon: debuffOne(500) },
  "assassino-abissal": { onBattleDestroy: 300 },
  "larva-operaria": { aura: { kind: "perOther", tag: "SWARM", atk: 100 } },
  "zeladora-da-colmeia": { onSummon: { kind: "heal", amount: 200, perTag: "SWARM" } },
  "rainha-da-colmeia": { aura: grant("SWARM", { atk: 200 }, true) },
  "arvore-sentinela": { aura: grant("ELF", { atk: 200 }) },
  "fortaleza-da-montanha": { aura: grant("DWARF", { def: 200 }) },
  "pocao-de-campanha": { onActivate: { kind: "heal", amount: 1000 } },

  // Lote 2
  "ninho-de-brasas": { aura: grant("DRAGON", { atk: 200 }) },
  "fabrica-de-engrenagens": { aura: grant("AUTOMATON", { def: 200 }) },
  "covil-da-matilha": { aura: grant("BEAST", { atk: 200 }) },
  "colmeia-viva": { aura: grant("SWARM", { atk: 100, def: 100 }) },
  "paladino-alado": { activateHeal: 400 },
  "arqueiro-runico": { onSummon: towerHit(500) },
  "tormenta-das-profundezas": { onSummon: debuffAll(400) },
  "chamado-da-matilha": { onActivate: { kind: "draw", count: 2, minTag: { tag: "BEAST", count: 2 } } },
  "bencao-celeste": { onActivate: { kind: "heal", amount: 600, ifTag: "ANGEL", boosted: 1200 } },
  "enxame-furioso": { onActivate: { kind: "buffOwn", atk: 100, tag: "SWARM", perTag: "SWARM" } },

  // Lote 3
  "juramento-da-cidadela": { onActivate: { kind: "buffOwn", atk: 300, ifTag: "HUMAN" } },
  "presbitero-da-luz": { activateHeal: 400 },
  "oraculo-de-engrenagens": { onSummon: { kind: "heal", amount: 600, ifAnotherTag: "AUTOMATON" } },
  "xama-urso": { onSummon: drawOne },
  "pressao-das-profundezas": { onActivate: { kind: "damage", amount: 400, ifTag: "ABYSSAL", boosted: 800 } },
  "erelim-o-renegado": { onSummon: { kind: "drain", amount: 400 } },
  "serpe-da-ninhada": { onSummon: debuffAll(300) },
  "segundo-folego": { onActivate: { kind: "draw", count: 1 } },

  // Lote 4
  "cervejeiro-de-batalha": { activateHeal: 300 },
  "tecela-de-casulo": { onSummon: { kind: "heal", amount: 300 } },
  "barqueiro-do-rio-cinza": { onSummon: drawOne },
  "mamute-das-geleiras": { onSummon: debuffOne(400) },
  "velha-asa-de-cobre": { onSummon: { kind: "damage", amount: 500 } },
  "druida-da-galhada": { activateHeal: 400 },
  "racao-de-viagem": { onActivate: { kind: "heal", amount: 500 } },
  "faisca-rasteira": { onActivate: { kind: "damage", amount: 300 } },
  reconhecimento: { onActivate: { kind: "draw", count: 2 } },

  // Lote 5
  "curandeiro-da-toca": { activateHeal: 300 },
  "corneta-da-guarnicao": { onSummon: drawOne },
  "lingua-de-tumulo": { onSummon: debuffOne(400) },
  "chama-fria": { onSummon: debuffAll(300) },
  "custodio-das-nuvens": { activateHeal: 500 },
  "atadura-de-pano": { onActivate: { kind: "heal", amount: 400 } },
  "tocha-de-alarme": { onActivate: { kind: "draw", count: 1 } },
  "clamor-de-guerra": { onActivate: { kind: "buffOwn", atk: 300 } },

  // Biomas (afetam os dois lados; 1 por jogador, efeitos somam)
  "planicie-dourada": { biomeAura: [mod("HUMAN", { def: 200 })] },
  "pantano-das-lapides": { biomeAura: [mod("UNDEAD", { atk: 200 }), mod("ANGEL", { atk: -200 })] },
  "caldeira-rubra": { biomeAura: [mod("DEMON", { atk: 200 }), mod("ELF", { atk: -200 })] },
  "pico-gelido": { biomeAura: [mod("DWARF", { def: 200 }), mod("BEAST", { atk: -200 })] },
  "jardim-de-petalas": { biomeAura: [mod("ELF", { atk: 200 }), mod("ABYSSAL", { atk: -200 })] },
  "ilhas-flutuantes": { biomeAura: [mod("DRAGON", { atk: 300 }), { kind: "terrestrial", atk: -100 }] },
  "campos-da-aurora": { biomeAura: [mod("ANGEL", { atk: 200 }), mod("DEMON", { atk: -200 })] },
  "grande-templo-oficina": { biomeAura: [mod("AUTOMATON", { atk: 200 }), mod("ELEMENTAL", { atk: -200 })] },
  "selva-uivante": { biomeAura: [mod("BEAST", { atk: 200 }), mod("AUTOMATON", { atk: -200 })] },
  "vale-das-tempestades": { biomeAura: [mod("ELEMENTAL", { atk: 200 }), mod("SWARM", { atk: -200 })] },
  "fossa-abissal": { biomeAura: [mod("ABYSSAL", { atk: 200 }), mod("HUMAN", { atk: -200 })] },
  "vespeiro-ancestral": { biomeAura: [mod("SWARM", { atk: 200 }), mod("DWARF", { atk: -200 })] },
};

export function scriptOf(cardId: string): CardScript | undefined {
  return CARD_SCRIPTS[cardId];
}

export function needsSummonTarget(cardId: string): boolean {
  return scriptOf(cardId)?.onSummon?.kind === "debuffOne";
}
