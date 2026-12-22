/** Plateia do karaokê (decisão 148): reações, frases do robô e ranking. */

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

const FRASES = {
  lenda: [
    "Até o dragão guardou o ouro para aplaudir.",
    "Os bardos rivais acabaram de pedir demissão.",
    "O teto rachou. Foi de emoção.",
    "Vão erguer uma estátua. Pequena, mas vão.",
  ],
  bom: [
    "Digno de uma rodada por conta da casa.",
    "O taverneiro enxugou uma lágrima. E o balcão.",
    "Meu coração de lata bateu duas vezes.",
    "Se isto fosse uma missão, viria com tesouro.",
  ],
  medio: [
    "O bardo tropeçou, mas não derrubou a cerveja.",
    "Metade encanto, metade maldição.",
    "Já ouvi piores. Já ouvi portas melhores também.",
    "O alaúde perdoa. O vizinho, não sei.",
  ],
  ruim: [
    "Os goblins pediram para você parar.",
    "O fantasma da adega se mudou.",
    "Tirou 1 no d20 e ainda cantou o refrão.",
    "Coragem: nota máxima. O resto fica entre nós.",
  ],
  tomates: [
    "Com tanto tomate, a cozinha já garantiu o molho.",
    "Você entrou bardo e saiu salada.",
    "O taverneiro agradece a colheita.",
  ],
  surdo: [
    "Meus ouvidos estavam no conserto.",
    "Ninguém ligou meu ouvido. Vou fingir que foi lindo.",
    "Sem ouvido, sem nota. Regras da guilda dos bardos.",
  ],
};

/** Frase final do robô. A mesma música recebe sempre a mesma, mesmo se a TV recarregar. */
export function fraseDoRobo(pedidoId: string, final: number | null, tomates = 0): string {
  const grupo =
    final == null ? "surdo" : tomates >= 8 ? "tomates" : final >= 90 ? "lenda" : final >= 70 ? "bom" : final >= 40 ? "medio" : "ruim";
  const soma = [...pedidoId].reduce((s, l) => (s * 31 + l.charCodeAt(0)) >>> 0, 7);
  return FRASES[grupo][soma % FRASES[grupo].length];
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
