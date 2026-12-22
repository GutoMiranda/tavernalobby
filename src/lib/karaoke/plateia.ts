/** Plateia do karaokê (decisão 148): reações, frases do bardo e ranking. */

import { nomesDosCantores, type Noite, type Pedido } from "./regras";

export type TipoReacao =
  | "aplauso"
  | "coracao"
  | "cerveja"
  | "tomate"
  | "ovo"
  | "galinha"
  | "peixe"
  | "rosa"
  | "moeda";

/** `voa`: acerta o avatar de quem canta. `rara`: uma por música para cada pessoa. */
export const REACOES: Record<TipoReacao, { emoji: string; nome: string; voa?: boolean; rara?: boolean }> = {
  aplauso: { emoji: "👏", nome: "Aplauso" },
  coracao: { emoji: "❤️", nome: "Coração" },
  cerveja: { emoji: "🍺", nome: "Cerveja" },
  tomate: { emoji: "🍅", nome: "Tomate", voa: true },
  ovo: { emoji: "🥚", nome: "Ovo", voa: true, rara: true },
  galinha: { emoji: "🐔", nome: "Galinha", voa: true, rara: true },
  peixe: { emoji: "🐟", nome: "Peixe", voa: true, rara: true },
  rosa: { emoji: "🌹", nome: "Rosa", rara: true },
  moeda: { emoji: "💰", nome: "Ouro", rara: true },
};

/** Reações liberadas agora: o modo tímido e o anfitrião tiram o que é arremessado. */
export function reacoesLiberadas(zoeiras: boolean, timido: boolean): TipoReacao[] {
  return (Object.keys(REACOES) as TipoReacao[]).filter((t) => !REACOES[t].voa || (zoeiras && !timido));
}

/** Lê uma leva vinda do tempo real, sem confiar no conteúdo: tipo conhecido e no máximo 5 de cada. */
export function lerLeva(corpo: unknown): { pedido: string; reacoes: TipoReacao[] } | null {
  const c = corpo as { pedido?: unknown; reacoes?: unknown } | null;
  if (!c || typeof c.pedido !== "string" || !c.reacoes || typeof c.reacoes !== "object") return null;
  const reacoes = Object.entries(c.reacoes).flatMap(([tipo, n]) =>
    Object.hasOwn(REACOES, tipo) && Number.isInteger(n) && (n as number) > 0
      ? Array<TipoReacao>(Math.min(5, n as number)).fill(tipo as TipoReacao)
      : [],
  );
  return reacoes.length ? { pedido: c.pedido, reacoes } : null;
}

export const FRASES_DO_VEREDITO = {
  lenda: [
    "Até o dragão guardou o ouro para aplaudir.",
    "Os bardos rivais acabaram de pedir demissão.",
    "O teto rachou. Foi de emoção.",
    "Vão erguer uma estátua. Pequena, mas vão.",
    "Crítico natural. O dado caiu de joelhos.",
    "Quebrei o alaúde de propósito. Não preciso mais dele.",
    "O rei ofereceu meio reino. Peça o reino com bebida.",
    "A sereia pediu aulas. E parcelou.",
    "O fantasma da adega chorou. E ele nem tem olhos.",
    "Os goblins devolveram as carteiras em sinal de respeito.",
    "O necromante aplaudiu. Os esqueletos também, até soltar a mão.",
    "Foi tão bonito que o mímico esqueceu de fingir ser baú.",
    "Vou contar aos meus netos. Vou dizer que fui eu.",
    "O paladino xingou. De admiração, mas xingou.",
    "A taverna ganhou uma estrela. Caiu do céu, no telhado.",
    "Chamem o clérigo: o público morreu de amores.",
    "O orc da mesa três pediu um abraço. Cuidado com as costelas.",
    "O feiticeiro jura que foi magia. Está com inveja.",
    "Já pode cobrar entrada. A casa fica com metade.",
    "Três reinos em guerra pararam para ouvir. Depois voltaram.",
  ],
  bom: [
    "Digno de uma rodada por conta da casa.",
    "O taverneiro enxugou uma lágrima. E o balcão.",
    "Meu alaúde sentiu ciúme. Dormirá virado para a parede.",
    "Se isto fosse uma missão, viria com tesouro.",
    "Os goblins pararam de roubar para ouvir.",
    "Subiu de nível. Distribua os pontos com sabedoria.",
    "O anão disse que gostou. Em anão, isso é casamento.",
    "O elfo sorriu. O último sorriso dele foi há 300 anos.",
    "Faltou pouco para a lenda. Culpe a cerveja.",
    "Você cantou, o dragão roncou no ritmo. É elogio.",
    "Se errou, foi com tanta confiança que virou arranjo.",
    "O ladino bateu palmas. E bateu duas carteiras.",
    "Aprovado pela guilda. O carimbo está com cerveja, mas vale.",
    "O bárbaro largou o machado para bater o pé.",
    "Bonito. Nem parece que ensaiou no estábulo.",
    "Carisma alto, afinação honesta, sede evidente.",
    "Até o cavalo lá fora relinchou no tom.",
    "O mago anotou o feitiço. Era só o refrão.",
    "Merece capa nova, chapéu com pena e menos modéstia.",
    "A plateia pediu bis. O taverneiro pediu a conta.",
  ],
  medio: [
    "O bardo tropeçou, mas não derrubou a cerveja.",
    "Metade encanto, metade maldição.",
    "Já ouvi piores. Já ouvi portas melhores também.",
    "O alaúde perdoa. O vizinho, não sei.",
    "Tirou 10 no d20. O dado também não quis opinar.",
    "Começou elfo, terminou orc. Uma jornada.",
    "A melodia estava na taverna. Vocês só não se encontraram.",
    "Foi uma aventura: teve herói, perigo e gente perdida.",
    "O dragão abriu um olho. Depois fechou.",
    "Passou no teste por piedade do mestre.",
    "A letra chegou primeiro. A voz veio de carroça.",
    "Nem ouro, nem carvão. Um cobre bem polido.",
    "O refrão foi salvo por um triz. E por um figurante.",
    "Meu alaúde pediu para não ser citado como testemunha.",
    'O goblin da porta disse: "já vi gente presa por mais".',
    "Cantou como quem procura a chave de casa no escuro.",
    "Se a intenção cantasse, seria nota cem.",
    "Algumas notas fugiram. Os guardas já estão atrás.",
    "Bom para a taverna. Para o castelo, falta banho.",
    "A plateia ficou. A porta estava trancada, mas ficou.",
  ],
  ruim: [
    "Os goblins pediram para você parar.",
    "O fantasma da adega se mudou.",
    "Tirou 1 no d20 e ainda cantou o refrão.",
    "Coragem: nota máxima. O resto fica entre nós.",
    "A corda arrebentou sozinha. Legítima defesa.",
    "O necromante perguntou se a música ainda pode ser salva.",
    "Três corvos pousaram no telhado. Trouxeram um advogado.",
    "O dragão pagou para você cantar no reino vizinho.",
    "Causou 8d6 de dano sônico. Metade em aliados.",
    "O leite azedou. O da vila inteira.",
    "O clérigo tentou curar a melodia. Acabou a magia.",
    "A música original entrou com pedido de resgate.",
    "O troll saiu de baixo da ponte para reclamar do barulho.",
    "Cantou com o coração. Da próxima vez, use a garganta.",
    "O mímico preferiu continuar sendo baú.",
    "O bobo da corte ficou com medo de perder o emprego.",
    'Vou registrar como "ataque surpresa".',
    "As muralhas aguentaram o cerco. Os ouvidos, não.",
    "O lobisomem uivou junto. Ele acertou o tom.",
    "Foi inesquecível. Já pedi uma poção para tentar.",
  ],
  tomates: [
    "Com tanto tomate, a cozinha já garantiu o molho.",
    "Você entrou bardo e saiu salada.",
    "O taverneiro agradece a colheita.",
    "Hoje tem macarrão. Obrigado pelo sacrifício.",
    "Resistência a tomate: adquirida.",
    "O feirante da vila mandou um abraço e a fatura.",
    "Nunca vi um público tão generoso com vegetais.",
    "Tomate é fruta. Então foi quase uma homenagem.",
    "Sua armadura agora é de couro, com molho rústico.",
    "O goblin da limpeza pediu aumento.",
    "A horta do reino declarou luto oficial.",
    "Desviou de dois. O bardo anterior desviou da carreira.",
  ],
  surdo: [
    "Meus ouvidos estavam no conserto.",
    "Não ouvi nada. Vou fingir que foi lindo.",
    "Sem ouvido, sem nota. Regras da guilda dos bardos.",
    "Alguém lançou Silêncio em área. Investigaremos.",
    "Cochilei. Sonhei que você cantava muito bem.",
    "Tinha cera de sereia no meu ouvido. Longa história.",
    "Foi mímica? Se foi, bravo.",
    "O som ficou preso na masmorra. Sem direito a visita.",
    "Dizem que foi épico. Dizem também que o goblin mente.",
    "Eu estava afinando a cerveja. Digo, o alaúde.",
    "O vento levou a sua voz. O vento não quis comentar.",
    "Nota secreta. Tão secreta que nem eu sei.",
  ],
};

/**
 * Frase final do bardo. `ordem` é a posição da música na noite: a lista anda uma casa por música, então a frase só
 * repete depois de passar por todas, e continua a mesma se a TV recarregar.
 */
export function fraseDoRobo(noiteId: string, ordem: number, final: number | null, tomates = 0): string {
  const grupo =
    final == null ? "surdo" : tomates >= 8 ? "tomates" : final >= 90 ? "lenda" : final >= 70 ? "bom" : final >= 40 ? "medio" : "ruim";
  const soma = [...noiteId].reduce((s, l) => (s * 31 + l.charCodeAt(0)) >>> 0, 7);
  const frases = FRASES_DO_VEREDITO[grupo];
  return frases[(soma + ordem) % frases.length];
}

/** O que o bardo diz ao apresentar o ranking na TV. */
export const FRASES_DO_RANKING = [
  "Aplausos! Os goblins já contaram as carteiras.",
  "Ouro para o primeiro. Para os outros, sopa.",
  "O pódio é de madeira. A glória, também.",
  "Quem reclamar do lugar canta de novo.",
  "Fama eterna, ou até a próxima música.",
  "O rei mandou parabéns. E a conta da taverna.",
  "Não chore, quarto lugar. O dragão torcia por você.",
  "Contagem conferida por três anões e um mímico.",
  "Suborno não muda a ordem. Eu tentei.",
  "O trono está quente. Alguém vem tomar?",
];
export const FRASE_RANKING_VAZIO = "Ninguém tem nota ainda. O pódio está criando teia.";

/** O que o bardo faz na página do karaokê no celular, conforme a noite. */
export function bardoNoCelular(noite: Pick<Noite, "atual"> | null): { humor: "tambores" | "lenda" | "bom" | "medio" | "ruim" | "surdo"; fala: string } {
  if (!noite) return { humor: "surdo", fala: "Zzz… Ligue a TV para me acordar." };
  const { atual } = noite;
  if (atual?.status === "cantando") return { humor: "bom", fala: "Silêncio! Estou ouvindo. Ou tentando." };
  if (atual?.status === "chamando") return { humor: "tambores", fala: `Ao palco: ${nomesDosCantores(atual.cantores)}!` };
  if (atual && !atual.nota) return { humor: "tambores", fala: "Estou decidindo a nota. Olhe para a TV!" };
  const final = atual?.nota?.final;
  if (final == null) return { humor: "bom", fala: "O palco é seu. Peça uma música!" };
  if (final >= 90) return { humor: "lenda", fala: "Que noite! Vou precisar de cordas novas." };
  if (final >= 70) return { humor: "bom", fala: "Bonito! Quem é o próximo?" };
  if (final >= 40) return { humor: "medio", fala: "Já ouvi piores. Quem é o próximo?" };
  return { humor: "ruim", fala: "Minhas cordas pediram folga. Próximo!" };
}

export type Colocado = { chave: string; nome: string; nota: number; titulo: string; pedido: Pedido };

/** Ranking da noite: a melhor nota de cada cantor ou dupla. Música sem nota fica de fora. */
export function ranking(noite: Pick<Noite, "cantadas" | "atual">): Colocado[] {
  const melhores = new Map<string, Colocado>();
  for (const p of [...noite.cantadas, ...(noite.atual ? [noite.atual] : [])]) {
    const nota = p.nota?.final;
    if (nota == null) continue;
    const chave = p.cantores
      .map((c) => c.pessoa_id ?? c.nome.toLowerCase())
      .sort()
      .join("+");
    const antes = melhores.get(chave);
    if (!antes || nota > antes.nota) {
      melhores.set(chave, { chave, nome: nomesDosCantores(p.cantores), nota, titulo: p.titulo, pedido: p });
    }
  }
  return [...melhores.values()].sort((a, b) => b.nota - a.nota || a.nome.localeCompare(b.nome, "pt-BR"));
}
