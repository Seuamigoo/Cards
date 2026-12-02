import { wired } from "./despertar";
import type { CatalogCard } from "./despertar";

/** 7 biomas novos, aprovados pelo Rick em 30/11/2026. Gerado de /workspace/convergencia/biomas_proposta.json. */
export const BIOMAS_CARDS: readonly CatalogCard[] = [
  {
    id: "ilhas-flutuantes",
    name: "Ilhas Flutuantes",
    rarity: "rara",
    kind: "biome",
    effects: [wired("Todos os Dragões ganham +300 ATK. Todos os monstros terrestres (que não são Dragão, Anjo ou Elemental) perdem 100 ATK.")],
    flavor: "Ilhas de rocha suspensas no céu, cobertas de cristais que os dragões devoram para inflamar o sopro.",
  },
  {
    id: "campos-da-aurora",
    name: "Campos da Aurora",
    rarity: "incomum",
    kind: "biome",
    effects: [wired("Todos os Anjos ganham +200 ATK. Todos os Demônios perdem 200 ATK.")],
    flavor: "Planícies banhadas por uma luz que nunca se põe.",
  },
  {
    id: "grande-templo-oficina",
    name: "Grande Templo-Oficina",
    rarity: "incomum",
    kind: "biome",
    effects: [wired("Todos os Autômatos ganham +200 ATK. Todos os Elementais perdem 200 ATK.")],
    flavor: "Sob abóbadas de bronze, os Autômatos rezam com martelos, e cada engrenagem que gira é uma prece.",
  },
  {
    id: "selva-uivante",
    name: "Selva Uivante",
    rarity: "incomum",
    kind: "biome",
    effects: [wired("Todas as Bestas ganham +200 ATK. Todos os Autômatos perdem 200 ATK.")],
    flavor: "Cipós e lama travam qualquer engrenagem que se atreva a entrar.",
  },
  {
    id: "vale-das-tempestades",
    name: "Vale das Tempestades",
    rarity: "incomum",
    kind: "biome",
    effects: [wired("Todos os Elementais ganham +200 ATK. Todos os Enxames perdem 200 ATK.")],
    flavor: "O vento ali nunca para, e espalha qualquer revoada.",
  },
  {
    id: "fossa-abissal",
    name: "Fossa Abissal",
    rarity: "incomum",
    kind: "biome",
    effects: [wired("Todos os Abissais ganham +200 ATK. Todos os Humanos perdem 200 ATK.")],
    flavor: "Águas negras e geladas onde nenhum navio volta inteiro.",
  },
  {
    id: "vespeiro-ancestral",
    name: "Vespeiro Ancestral",
    rarity: "incomum",
    kind: "biome",
    effects: [wired("Todos os Enxames ganham +200 ATK. Todos os Anões perdem 200 ATK.")],
    flavor: "Galerias de cera tão fundas que os túneis dos anões desabam nelas.",
  },
];
