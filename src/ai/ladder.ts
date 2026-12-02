import { botSkill, LADDER_SIZE } from "./skill";
import type { BotSkill } from "./skill";

/** Receita de deck: carta e quantidade no Clássico. O Blitz usa metade (arredondada pra cima). */
type Recipe = readonly (readonly [cardId: string, copies: number])[];

export interface LadderReward {
  readonly crystals: number;
  readonly essence: number;
}

export interface LadderBot {
  /** 1 a 10. */
  readonly level: number;
  readonly id: string;
  readonly name: string;
  /** Uma linha de apresentação, pra tela de seleção. */
  readonly title: string;
  /** Carta cuja arte (webp existente) vira o retrato. */
  readonly portraitCardId: string;
  readonly deckName: string;
  /** Recompensa simbólica da primeira vitória. */
  readonly reward: LadderReward;
  readonly recipe: Recipe;
}

const BOTS: readonly LadderBot[] = [
  {
    level: 1,
    id: "recruta-da-muralha",
    name: "Recruta da Muralha",
    title: "Acabou de pegar a lança. Joga no susto e ainda não sabe o que é defesa.",
    portraitCardId: "recruta-da-muralha",
    deckName: "Tropa de Recrutas",
    reward: { crystals: 100, essence: 0 },
    recipe: [
      ["cidadela-do-rei", 2], ["planicie-dourada", 1],
      ["pajem-do-atalaia", 3], ["recruta-da-muralha", 3], ["lavrador-de-fronteira", 3], ["escudeiro-juramentado", 3],
      ["arqueira-da-torre-norte", 3], ["pescador-do-porto-velho", 3], ["corneta-da-guarnicao", 2], ["lamina-sem-brasao", 2],
      ["cleriga-da-aurora", 2], ["mago-da-corte", 2], ["pocao-de-campanha", 3], ["reforco-de-muralha", 2], ["lamina-afiada", 3],
      ["fosso-de-estacas", 1], ["muralha-de-escudos", 2],
    ],
  },
  {
    level: 2,
    id: "guardiao-do-ossuario",
    name: "Guardião do Ossuário",
    title: "Os mortos não cansam. Ele também não.",
    portraitCardId: "esqueleto-guardiao",
    deckName: "Ossuário Silente",
    reward: { crystals: 200, essence: 0 },
    recipe: [
      ["necropole-silente", 1], ["pantano-das-lapides", 1],
      ["esqueleto-guardiao", 3], ["rato-de-ossario", 3], ["coveiro-das-valas", 3], ["lamento-da-cripta", 3],
      ["carnical-faminto", 3], ["acolita-do-ossuario", 3], ["arqueiro-espectral", 2], ["necromante-velka", 2],
      ["barqueiro-do-rio-cinza", 1], ["pajem-do-atalaia", 3], ["caranguejo-de-breu", 2], ["gota-de-geada", 2],
      ["pocao-de-campanha", 3], ["chamado-do-limbo", 2], ["estratagema", 2], ["fosso-de-estacas", 2], ["contra-ataque", 1],
    ],
  },
  {
    level: 3,
    id: "mineiro-da-forja-funda",
    name: "Mestre Mineiro",
    title: "Cava fundo e segura a linha. Quem bate na muralha dele se machuca.",
    portraitCardId: "mineiro-da-forja-funda",
    deckName: "Forja Funda",
    reward: { crystals: 300, essence: 0 },
    recipe: [
      ["fortaleza-da-montanha", 2], ["grande-templo-oficina", 1],
      ["mineiro-da-forja-funda", 3], ["ladrao-de-veios", 3], ["besteiro-de-pedra", 3], ["capataz-de-galeria", 3],
      ["escudo-de-bigorna", 3], ["sacerdote-das-runas", 3], ["quebra-rocha-da-mina", 3],
      ["forjador-de-runas", 3], ["gornak-sangue-de-ferro", 3], ["rei-ferreiro-thorvak", 3], ["reforco-de-muralha", 1],
      ["estratagema", 3], ["pocao-de-campanha", 2], ["muralha-de-escudos", 1],
    ],
  },
  {
    level: 4,
    id: "rainha-da-colmeia",
    name: "Rainha da Colmeia",
    title: "Um zangão é pouco. Mil zangões são uma sentença.",
    portraitCardId: "rainha-da-colmeia",
    deckName: "Enxame Eterno",
    reward: { crystals: 400, essence: 0 },
    recipe: [
      ["colmeia-viva", 3], ["vespeiro-ancestral", 2],
      ["larva-operaria", 3], ["vespa-atiradora", 3], ["operaria-de-elite", 2], ["formiga-carregadora", 3],
      ["escaravelho-couracado", 3], ["zeladora-da-colmeia", 2], ["casulo-de-guerra", 2], ["zangao-mestre", 2],
      ["rainha-da-colmeia", 1], ["guarda-ninho", 1], ["pajem-do-atalaia", 2], ["aprendiz-do-coro", 1], ["tecela-de-casulo", 2], ["enxame-furioso", 2], ["estratagema", 2],
      ["pocao-de-campanha", 2], ["fosso-de-estacas", 3],
    ],
  },
  {
    level: 5,
    id: "colosso-de-aco",
    name: "Colosso de Aço",
    title: "Engrenagem, vapor e aço. Não sente dor, não erra a conta.",
    portraitCardId: "colosso-de-aco",
    deckName: "Fábrica de Guerra",
    reward: { crystals: 500, essence: 100 },
    recipe: [
      ["fabrica-de-engrenagens", 3], ["grande-templo-oficina", 2],
      ["golem-de-latao", 3], ["torreta-mecanica", 3], ["calculista-de-cobre", 3],
      ["oraculo-de-engrenagens", 3], ["ariete-de-caldeira", 3], ["locomotiva-de-guerra", 3], ["baluarte-de-engrenagens", 1],
      ["gornak-sangue-de-ferro", 1], ["colosso-de-aco", 3], ["quimera-mecanica", 1], ["sentinela-de-rebites", 3], ["estilete-de-cobre", 3], ["estratagema", 3], ["reforco-de-muralha", 1],
      ["contra-ataque", 1],
    ],
  },
  {
    level: 6,
    id: "alfa-da-matilha",
    name: "Alfa da Matilha",
    title: "Caça em grupo e morde primeiro. Onde ele passa, a alcateia avança.",
    portraitCardId: "alfa-da-matilha",
    deckName: "Alcateia da Estepe",
    reward: { crystals: 600, essence: 0 },
    recipe: [
      ["covil-da-matilha", 2], ["selva-uivante", 1],
      ["lobo-da-estepe", 3], ["cabra-das-encostas", 3], ["texugo-cavador", 2], ["javali-encouracado", 3],
      ["aguia-das-rajadas", 2], ["pantera-das-sombras", 2], ["xama-coruja", 3], ["curandeiro-da-toca", 3],
      ["mamute-das-geleiras", 1], ["alfa-da-matilha", 1], ["chamado-da-matilha", 3], ["pocao-de-campanha", 2],
      ["segundo-folego", 2], ["estratagema", 2], ["contra-ataque", 1], ["xama-urso", 3], ["racao-de-viagem", 1],
    ],
  },
  {
    level: 7,
    id: "leviata-faminto",
    name: "Leviatã Faminto",
    title: "Vem das fossas. Perfura a defesa e leva o resto junto.",
    portraitCardId: "leviatan-faminto",
    deckName: "Fossa Abissal",
    reward: { crystals: 700, essence: 0 },
    recipe: [
      ["farol-afogado", 3], ["fossa-abissal", 1],
      ["enguia-abissal", 2], ["assassino-abissal", 3], ["bruxa-das-mares", 3], ["arpoador-das-fossas", 3],
      ["mordedor-de-quilhas", 3], ["tubarao-de-fossa", 3], ["leviatan-faminto", 3], ["tormenta-das-profundezas", 3],
      ["guardiao-das-fossas", 3], ["pressao-das-profundezas", 3], ["estratagema", 3], ["pocao-de-campanha", 2],
      ["sacerdotisa-da-pressao", 2],
    ],
  },
  {
    level: 8,
    id: "arqueira-mor-sylwen",
    name: "Arqueira-mor Sylwen",
    title: "Flecha certeira de dentro da folhagem. Cada tiro tem motivo.",
    portraitCardId: "arqueira-mor-sylwen",
    deckName: "Copas Silenciosas",
    reward: { crystals: 800, essence: 0 },
    recipe: [
      ["arvore-sentinela", 3], ["jardim-de-petalas", 2],
      ["batedora-da-folhagem", 3], ["sentinela-do-bosque", 3], ["oraculo-das-copas", 3],
      ["lamina-do-crepusculo", 3], ["cavaleira-do-cervo-branco", 3], ["cacadora-das-clareiras", 3], ["druida-da-galhada", 3],
      ["arqueira-mor-sylwen", 3], ["arqueiro-runico", 3], ["estratagema", 3], ["pocao-de-campanha", 2],
      ["talhador-do-bosque", 3],
    ],
  },
  {
    level: 9,
    id: "tita-da-tempestade",
    name: "Titã da Tempestade",
    title: "Raio, rocha e maré. Esmaga a linha inteira de uma vez.",
    portraitCardId: "tita-da-tempestade",
    deckName: "Fúria Elemental",
    reward: { crystals: 900, essence: 0 },
    recipe: [
      ["nexo-primordial", 2], ["vale-das-tempestades", 1],
      ["pantera-das-sombras", 2], ["aguia-das-rajadas", 2], ["arqueira-celeste", 2], ["lamina-do-juizo", 2], ["cao-do-limiar", 3], ["lamina-do-crepusculo", 3],
      ["carrasco-de-cinza", 1], ["dardo-de-granizo", 3], ["alabardeiro-da-vigilia", 2], ["lanceiro-de-companhia", 1], ["fagulha-viva", 3], ["espirito-da-nevoa", 3],
      ["chama-fria", 2], ["colosso-de-magma", 2], ["tita-da-tempestade", 2], ["seixo-rolante", 3], ["ondina-da-fonte", 2], ["estratagema", 2], ["pocao-de-campanha", 2],
    ],
  },
  {
    level: 10,
    id: "rainha-ossuaria-morgala",
    name: "Rainha Ossuária Morgala",
    title: "A última da escada. Ela já sabe o que você vai jogar.",
    portraitCardId: "rainha-ossuaria-morgala",
    deckName: "Corte Ossuária",
    reward: { crystals: 1500, essence: 500 },
    recipe: [
      ["fortaleza-da-montanha", 2], ["pantano-das-lapides", 1],
      ["pantera-das-sombras", 3], ["aguia-das-rajadas", 3], ["arqueira-celeste", 3], ["lamina-do-juizo", 3],
      ["carrasco-de-cinza", 3], ["sibilante-do-contrato", 3], ["alabardeiro-da-vigilia", 3], ["lanceiro-de-companhia", 3],
      ["bruto-de-enxofre", 3], ["mordedor-de-quilhas", 3], ["rainha-ossuaria-morgala", 1], ["rei-aldren", 1],
      ["estratagema", 3], ["pocao-de-campanha", 2],
    ],
  },
];
export const LADDER: readonly LadderBot[] = BOTS;

export function ladderBot(level: number): LadderBot | null {
  return LADDER.find((bot) => bot.level === level) ?? null;
}

export function ladderSkill(level: number): BotSkill {
  return botSkill(level);
}

/** Ids das cartas do deck do bot (Clássico: receita; Blitz: metade de cada carta, arredondada pra cima). */
export function ladderDeckIds(level: number, mode: "classic" | "blitz"): readonly string[] {
  const bot = ladderBot(level);
  if (bot === null) {
    return [];
  }
  return bot.recipe.flatMap(([cardId, copies]) => {
    const count = mode === "classic" ? copies : Math.ceil(copies / 2);
    return Array.from({ length: count }, () => cardId);
  });
}

/** Maior nível vencido, sempre entre 0 e o tamanho da escada. Aceita qualquer valor salvo. */
export function normalizeCleared(value: unknown): number {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    return 0;
  }
  return Math.min(LADDER_SIZE, Math.max(0, Math.floor(value)));
}

/** O nível 1 está sempre livre; cada outro abre ao vencer o anterior. */
export function isLadderUnlocked(cleared: number, level: number): boolean {
  return Number.isInteger(level) && level >= 1 && level <= LADDER_SIZE && level <= normalizeCleared(cleared) + 1;
}

export function isLadderCleared(cleared: number, level: number): boolean {
  return level >= 1 && level <= normalizeCleared(cleared);
}

/** Próximo nível a enfrentar, ou `null` com a escada completa. */
export function nextLadderLevel(cleared: number): number | null {
  const next = normalizeCleared(cleared) + 1;
  return next <= LADDER_SIZE ? next : null;
}

export interface LadderWin {
  readonly cleared: number;
  /** `true` na primeira vez que o nível é vencido (a recompensa só sai nela). */
  readonly firstClear: boolean;
  readonly unlocked: number | null;
}

/** Aplica uma vitória no nível `level`. Nível trancado não conta. */
export function registerLadderWin(cleared: number, level: number): LadderWin {
  const current = normalizeCleared(cleared);
  if (!isLadderUnlocked(current, level)) {
    return { cleared: current, firstClear: false, unlocked: null };
  }
  if (level <= current) {
    return { cleared: current, firstClear: false, unlocked: null };
  }
  return { cleared: level, firstClear: true, unlocked: nextLadderLevel(level) };
}
export type LadderStatus = "locked" | "next" | "cleared";

/** Estado do cartão na tela de seleção: trancado, próximo desafio ou já vencido. */
export function ladderStatus(cleared: number, level: number): LadderStatus {
  if (isLadderCleared(cleared, level)) {
    return "cleared";
  }
  return isLadderUnlocked(cleared, level) ? "next" : "locked";
}