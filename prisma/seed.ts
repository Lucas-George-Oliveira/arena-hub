import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import {
  BadgeCategory,
  PrismaClient,
  ScoringType,
} from "../src/generated/prisma/client";

const connectionString = process.env.DIRECT_URL ?? process.env.DATABASE_URL;

if (!connectionString) {
  throw new Error(
    "DIRECT_URL ou DATABASE_URL deve estar definida no arquivo .env para executar o seed."
  );
}

const adapter = new PrismaPg({ connectionString });
const prisma = new PrismaClient({ adapter });

const SPORTS_SEED = [
  {
    slug: "futebol-de-campo",
    name: "Futebol de Campo",
    icon: "trophy",
    teamSizeMin: 11,
    teamSizeMax: 22,
    scoringType: ScoringType.GOALS,
    pointsWin: 3,
    pointsDraw: 1,
    pointsLoss: 0,
    defaultTiebreakers: [
      "POINTS",
      "WINS",
      "GOAL_DIFF",
      "GOALS_FOR",
      "HEAD_TO_HEAD",
      "RED_CARDS",
      "YELLOW_CARDS",
    ],
    statSchema: {
      primaryScoreLabel: "Gols",
      assistsLabel: "Assistências",
      defenseLabel: "Defesas Difíceis",
      hasSets: false,
      hasCards: true,
      positions: ["Goleiro", "Zagueiro", "Lateral", "Volante", "Meia", "Atacante"],
    },
  },
  {
    slug: "futsal",
    name: "Futsal",
    icon: "flame",
    teamSizeMin: 5,
    teamSizeMax: 14,
    scoringType: ScoringType.GOALS,
    pointsWin: 3,
    pointsDraw: 1,
    pointsLoss: 0,
    defaultTiebreakers: [
      "POINTS",
      "WINS",
      "GOAL_DIFF",
      "GOALS_FOR",
      "HEAD_TO_HEAD",
      "RED_CARDS",
      "YELLOW_CARDS",
    ],
    statSchema: {
      primaryScoreLabel: "Gols",
      assistsLabel: "Assistências",
      defenseLabel: "Defesas",
      hasSets: false,
      hasCards: true,
      positions: ["Goleiro", "Fixo", "Ala Direito", "Ala Esquerdo", "Pivô"],
    },
  },
  {
    slug: "society",
    name: "Futebol Society (Fut7)",
    icon: "shield",
    teamSizeMin: 7,
    teamSizeMax: 15,
    scoringType: ScoringType.GOALS,
    pointsWin: 3,
    pointsDraw: 1,
    pointsLoss: 0,
    defaultTiebreakers: [
      "POINTS",
      "WINS",
      "GOAL_DIFF",
      "GOALS_FOR",
      "HEAD_TO_HEAD",
      "RED_CARDS",
    ],
    statSchema: {
      primaryScoreLabel: "Gols",
      assistsLabel: "Assistências",
      defenseLabel: "Defesas",
      hasSets: false,
      hasCards: true,
      positions: ["Goleiro", "Zagueiro", "Ala", "Meia", "Pivô/Atacante"],
    },
  },
  {
    slug: "volei",
    name: "Vôlei",
    icon: "volleyball",
    teamSizeMin: 6,
    teamSizeMax: 14,
    scoringType: ScoringType.SETS,
    pointsWin: 3,
    pointsDraw: 0,
    pointsLoss: 0,
    defaultTiebreakers: [
      "POINTS",
      "WINS",
      "SET_DIFF",
      "POINT_DIFF",
      "HEAD_TO_HEAD",
    ],
    statSchema: {
      primaryScoreLabel: "Pontos",
      assistsLabel: "Levantamentos / Assistências",
      defenseLabel: "Bloqueios / Defesas",
      hasSets: true,
      hasCards: false,
      positions: [
        "Levantador",
        "Oposto",
        "Ponteiro",
        "Central",
        "Líbero",
      ],
    },
  },
  {
    slug: "basquete",
    name: "Basquete",
    icon: "dribbble",
    teamSizeMin: 5,
    teamSizeMax: 12,
    scoringType: ScoringType.POINTS,
    pointsWin: 2,
    pointsDraw: 0,
    pointsLoss: 1,
    defaultTiebreakers: [
      "POINTS",
      "WINS",
      "HEAD_TO_HEAD",
      "POINT_DIFF",
      "POINTS_FOR",
    ],
    statSchema: {
      primaryScoreLabel: "Pontos",
      assistsLabel: "Assistências",
      defenseLabel: "Rebotes / Tocos",
      hasSets: false,
      hasCards: false,
      positions: [
        "Armador (PG)",
        "Ala-Armador (SG)",
        "Ala (SF)",
        "Ala-Pivô (PF)",
        "Pivô (C)",
      ],
    },
  },
  {
    slug: "handebol",
    name: "Handebol",
    icon: "zap",
    teamSizeMin: 7,
    teamSizeMax: 14,
    scoringType: ScoringType.GOALS,
    pointsWin: 2,
    pointsDraw: 1,
    pointsLoss: 0,
    defaultTiebreakers: [
      "POINTS",
      "HEAD_TO_HEAD",
      "GOAL_DIFF",
      "GOALS_FOR",
      "WINS",
    ],
    statSchema: {
      primaryScoreLabel: "Gols",
      assistsLabel: "Assistências",
      defenseLabel: "Defesas",
      hasSets: false,
      hasCards: true,
      positions: [
        "Goleiro",
        "Armador Central",
        "Armador Esquerdo",
        "Armador Direito",
        "Ponta Esquerda",
        "Ponta Direita",
        "Pivô",
      ],
    },
  },
  {
    slug: "beach-tennis",
    name: "Beach Tennis",
    icon: "sun",
    teamSizeMin: 2,
    teamSizeMax: 4,
    scoringType: ScoringType.SETS,
    pointsWin: 3,
    pointsDraw: 0,
    pointsLoss: 0,
    defaultTiebreakers: [
      "POINTS",
      "WINS",
      "SET_DIFF",
      "GAME_DIFF",
      "HEAD_TO_HEAD",
    ],
    statSchema: {
      primaryScoreLabel: "Games / Winners",
      assistsLabel: "Aces",
      defenseLabel: "Defesas",
      hasSets: true,
      hasCards: false,
      positions: ["Lado Esquerdo", "Lado Direito", "Versátil"],
    },
  },
  {
    slug: "futevolei",
    name: "Futevôlei",
    icon: "sun",
    teamSizeMin: 2,
    teamSizeMax: 4,
    scoringType: ScoringType.SETS,
    pointsWin: 3,
    pointsDraw: 0,
    pointsLoss: 0,
    defaultTiebreakers: [
      "POINTS",
      "WINS",
      "SET_DIFF",
      "POINT_DIFF",
      "HEAD_TO_HEAD",
    ],
    statSchema: {
      primaryScoreLabel: "Pontos",
      assistsLabel: "Levantamentos / Assistências",
      defenseLabel: "Defesas",
      hasSets: true,
      hasCards: false,
      positions: ["Direita", "Esquerda", "Coringa"],
    },
  },
];

const BADGES_SEED = [
  {
    slug: "estreia-em-quadra",
    name: "Estreia em Quadra",
    description: "Disputou sua primeira partida oficial ou amistosa na plataforma.",
    iconUrl: "/placeholders/badges/debut.svg",
    category: BadgeCategory.MILESTONE,
    criteriaType: "MATCHES_PLAYED",
    criteriaThreshold: 1,
  },
  {
    slug: "rei-dos-amistosos",
    name: "Rei dos Amistosos",
    description: "Completou 10 partidas amistosas conectando equipes na região.",
    iconUrl: "/placeholders/badges/friendly-king.svg",
    category: BadgeCategory.SOCIAL,
    criteriaType: "FRIENDLIES_PLAYED",
    criteriaThreshold: 10,
  },
  {
    slug: "artilheiro-em-ascensao",
    name: "Artilheiro / Cestinha em Ascensão",
    description: "Atingiu a marca de 15 gols ou pontos acumulados na modalidade.",
    iconUrl: "/placeholders/badges/scorer-bronze.svg",
    category: BadgeCategory.PERFORMANCE,
    criteriaType: "GOALS_OR_POINTS_TOTAL",
    criteriaThreshold: 15,
  },
  {
    slug: "artilheiro-da-temporada",
    name: "Artilheiro da Temporada",
    description: "Alcançou 50 gols ou pontos acumulados com desempenho de elite.",
    iconUrl: "/placeholders/badges/scorer-gold.svg",
    category: BadgeCategory.PERFORMANCE,
    criteriaType: "GOALS_OR_POINTS_TOTAL",
    criteriaThreshold: 50,
  },
  {
    slug: "garcom-decisivo",
    name: "Garçom Decisivo",
    description: "Distribuiu 20 assistências decisivas para seus companheiros.",
    iconUrl: "/placeholders/badges/playmaker.svg",
    category: BadgeCategory.PERFORMANCE,
    criteriaType: "ASSISTS_TOTAL",
    criteriaThreshold: 20,
  },
  {
    slug: "muralha-intransponivel",
    name: "Muralha Intransponível",
    description: "Registrou 25 defesas ou bloqueios decisivos em partidas.",
    iconUrl: "/placeholders/badges/wall.svg",
    category: BadgeCategory.PERFORMANCE,
    criteriaType: "SAVES_OR_BLOCKS_TOTAL",
    criteriaThreshold: 25,
  },
  {
    slug: "mvp-da-rodada",
    name: "MVP",
    description: "Eleito o Melhor Jogador da Partida (MVP) em súmula oficial.",
    iconUrl: "/placeholders/badges/mvp.svg",
    category: BadgeCategory.PERFORMANCE,
    criteriaType: "MVP_COUNT",
    criteriaThreshold: 1,
  },
  {
    slug: "lenda-mvp",
    name: "Lenda MVP",
    description: "Eleito MVP em 5 partidas diferentes.",
    iconUrl: "/placeholders/badges/mvp-legend.svg",
    category: BadgeCategory.PERFORMANCE,
    criteriaType: "MVP_COUNT",
    criteriaThreshold: 5,
  },
  {
    slug: "campeao-torneio",
    name: "Campeão",
    description: "Conquistou o título de um campeonato oficial na plataforma.",
    iconUrl: "/placeholders/badges/champion.svg",
    category: BadgeCategory.CHAMPIONSHIP,
    criteriaType: "CHAMPIONSHIP_TITLE",
    criteriaThreshold: 1,
  },
  {
    slug: "campeao-invicto",
    name: "Campeão Invicto",
    description: "Venceu um campeonato oficial sem sofrer nenhuma derrota.",
    iconUrl: "/placeholders/badges/unbeaten-champion.svg",
    category: BadgeCategory.CHAMPIONSHIP,
    criteriaType: "UNBEATEN_CHAMPION",
    criteriaThreshold: 1,
  },
];

async function main() {
  console.log("Iniciando seed da plataforma Entrosa...");

  await prisma.platformConfig.upsert({
    where: { id: "global" },
    update: {},
    create: {
      id: "global",
      registrationFeePercent: 8.0,
      minRegistrationFeeCents: 200,
      boostDailyPriceCents: 1990,
    },
  });

  for (const sport of SPORTS_SEED) {
    await prisma.sport.upsert({
      where: { slug: sport.slug },
      update: {
        name: sport.name,
        icon: sport.icon,
        teamSizeMin: sport.teamSizeMin,
        teamSizeMax: sport.teamSizeMax,
        scoringType: sport.scoringType,
        pointsWin: sport.pointsWin,
        pointsDraw: sport.pointsDraw,
        pointsLoss: sport.pointsLoss,
        defaultTiebreakers: sport.defaultTiebreakers,
        statSchema: sport.statSchema,
        isActive: true,
      },
      create: sport,
    });
  }

  for (const badge of BADGES_SEED) {
    await prisma.badge.upsert({
      where: { slug: badge.slug },
      update: {
        name: badge.name,
        description: badge.description,
        iconUrl: badge.iconUrl,
        category: badge.category,
        criteriaType: badge.criteriaType,
        criteriaThreshold: badge.criteriaThreshold,
      },
      create: badge,
    });
  }

  console.log(
    `Seed concluído com sucesso: ${SPORTS_SEED.length} modalidades e ${BADGES_SEED.length} badges sincronizados.`
  );
}

main()
  .catch((error) => {
    console.error("Erro ao executar seed:", error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });