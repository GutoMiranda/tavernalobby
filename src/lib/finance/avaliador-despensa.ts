import { custoDoItem, REFERENCIAS } from "./armazem";

/**
 * Avaliador da despensa: regras puras, sem IA e sem custo.
 *
 * Cada item vira "cobertura" em pessoas-dia = quantidade ÷ consumo por pessoa por dia.
 * Itens do mesmo grupo de referência (picanha + linguiça + frango = Carnes) somam a cobertura e dividem
 * a mesma necessidade. Item com consumo informado à mão forma um grupo só dele.
 * Necessidade = pessoas-dia do público (comida: todos; alcoólicos: só quem bebe).
 *
 * Contas em inteiros: quantidades em milésimos da unidade, cobertura em milésimos de pessoa-dia
 * (arredondada para baixo, para nunca prometer mais do que a lista rende).
 */

export type ItemAvaliar = {
  id: string;
  name: string;
  unit: string | null;
  quantity: number | null;
  quantity_per_person: number | null;
  is_alcoholic: boolean;
  unit_price_cents: number | null;
};

export type Publico = {
  /** Pessoas-dia de quem come (crianças contam). */
  pessoasDiaComida: number;
  /** Pessoas-dia de quem bebe álcool. */
  pessoasDiaAlcool: number;
  /** Dias do período (data definida ou mais votada; 1 se ainda não há). */
  dias: number;
};

export type Situacao = "falta" | "sobra" | "na_medida" | "sem_publico";

export type AjusteItem = {
  id: string;
  nome: string;
  unidade: string;
  /** Quantidade atual (null = não informada). */
  atual: number | null;
  /** Quantidade proposta para atender o público. */
  proposta: number;
  /** Consumo por pessoa por dia usado na conta, na unidade do item. */
  consumo: number;
  consumoInformado: boolean;
  /** Custo atual e com a quantidade proposta (null sem preço). */
  custoAtualCentavos: number | null;
  custoPropostoCentavos: number | null;
};

export type AvaliacaoGrupo = {
  grupo: string;
  rotulo: string;
  alcoolico: boolean;
  situacao: Situacao;
  /** Pessoas-dia que a quantidade atual cobre (pode ser fracionário; já arredondado para baixo em milésimos). */
  coberturaPessoasDia: number;
  necessidadePessoasDia: number;
  /** Até quantas pessoas a quantidade atual serve no período todo. */
  servePessoas: number;
  itens: AjusteItem[];
};

export type Sugestao = {
  grupo: string;
  nome: string;
  unidade: string;
  quantidade: number;
  consumo: number;
  alcoolico: boolean;
  categoria: string;
  motivo: string;
};

export type Avaliacao = {
  grupos: AvaliacaoGrupo[];
  /** Itens que o avaliador não sabe medir (sem referência e sem consumo informado). */
  semReferencia: { id: string; nome: string; unidade: string | null }[];
  sugestoes: Sugestao[];
  /** Grupo sem álcool que limita a lista (o que acaba primeiro) e para quantas pessoas a lista serve. */
  limite: { rotulo: string; servePessoas: number } | null;
  limiteAlcool: { rotulo: string; servePessoas: number } | null;
  custoAtualCentavos: number;
  custoAjustadoCentavos: number;
};

/** Folga aceita antes de considerar que sobra: até 25% acima do necessário está "na medida". */
export const FOLGA_PERCENTUAL = 25;

/** Conversões exatas entre unidades: [de, para, fator] (1 de = fator para). */
const CONVERSOES: [string, string, number][] = [
  ["kg", "g", 1000],
  ["g", "kg", 0.001],
  ["L", "mL", 1000],
  ["mL", "L", 0.001],
  ["dúzia", "un", 12],
];

const minusculo = (t: string) => t.toLocaleLowerCase("pt-BR");

/** Referência do item pelo nome, aceitando unidade convertível (picanha em g usa a referência em kg). */
export function referenciaDoItem(
  nome: string,
  unidade: string | null,
): { grupo: string; rotulo: string; consumoMil: number } | null {
  if (!unidade) return null;
  const n = minusculo(nome);
  const casa = (u: string) => REFERENCIAS.find((r) => r.unidade === u && r.palavras.some((p) => n.includes(p)));
  const direta = casa(unidade);
  if (direta) return { grupo: direta.grupo, rotulo: direta.rotulo, consumoMil: Math.round(direta.porPessoaDia * 1000) };
  for (const [de, para, fator] of CONVERSOES) {
    if (para !== unidade) continue;
    const r = casa(de);
    if (r) return { grupo: r.grupo, rotulo: r.rotulo, consumoMil: Math.round(r.porPessoaDia * fator * 1000) };
  }
  return null;
}

/** Arredonda uma quantidade (em milésimos) para cima no passo de compra da unidade. */
export function arredondarCompra(mil: number, unidade: string): number {
  // kg e L: 1 casa decimal; g e mL: inteiro; unidades de contagem (lata, pacote…): inteiro.
  const passo = unidade === "kg" || unidade === "L" ? 100 : 1000;
  return (Math.ceil(mil / passo) * passo) / 1000;
}

const paraMil = (q: number) => Math.round(q * 100) * 10;

type Medido = { item: ItemAvaliar; consumoMil: number; informado: boolean; qMil: number; coberturaMil: number };

export function avaliarDespensa(itens: ItemAvaliar[], publico: Publico): Avaliacao {
  const dias = Math.max(1, Math.floor(publico.dias));
  const grupos = new Map<string, { rotulo: string; alcoolico: boolean; medidos: Medido[] }>();
  const semReferencia: Avaliacao["semReferencia"] = [];

  for (const item of itens) {
    const informado = item.quantity_per_person != null && item.quantity_per_person > 0;
    const ref = informado ? null : referenciaDoItem(item.name, item.unit);
    const consumoMil = informado ? Math.round(item.quantity_per_person! * 1000) : (ref?.consumoMil ?? 0);
    if (!item.unit || consumoMil <= 0) {
      semReferencia.push({ id: item.id, nome: item.name, unidade: item.unit });
      continue;
    }
    // Álcool e sem álcool nunca dividem grupo (o público é diferente).
    const chave = `${informado ? `item:${item.id}` : ref!.grupo}|${item.is_alcoholic ? "a" : "s"}`;
    const qMil = item.quantity != null && item.quantity > 0 ? paraMil(item.quantity) : 0;
    const coberturaMil = Math.floor((qMil * 1000) / consumoMil);
    const g = grupos.get(chave) ?? {
      rotulo: informado ? item.name : ref!.rotulo,
      alcoolico: item.is_alcoholic,
      medidos: [],
    };
    g.medidos.push({ item, consumoMil, informado, qMil, coberturaMil });
    grupos.set(chave, g);
  }

  const resultado: AvaliacaoGrupo[] = [];
  for (const [chave, g] of grupos) {
    const pd = g.alcoolico ? publico.pessoasDiaAlcool : publico.pessoasDiaComida;
    const necessidadeMil = pd * 1000;
    const coberturaMil = g.medidos.reduce((s, m) => s + m.coberturaMil, 0);
    const situacao: Situacao =
      pd <= 0
        ? "sem_publico"
        : coberturaMil < necessidadeMil
          ? "falta"
          : coberturaMil * 100 > necessidadeMil * (100 + FOLGA_PERCENTUAL)
            ? "sobra"
            : "na_medida";

    const comQuantidade = g.medidos.filter((m) => m.qMil > 0);
    const itensAjuste: AjusteItem[] = g.medidos.map((m) => {
      const unidade = m.item.unit!;
      let propostaMil: number;
      if (pd <= 0) propostaMil = 0;
      else if (comQuantidade.length === 0)
        // Ninguém informou quantidade: divide a necessidade igualmente entre os itens do grupo.
        propostaMil = Math.ceil((m.consumoMil * pd) / g.medidos.length);
      else if (m.qMil === 0) propostaMil = 0;
      else if (situacao === "na_medida") propostaMil = m.qMil;
      // Mantém a proporção entre os itens do grupo: nova = atual × necessidade ÷ cobertura.
      else propostaMil = Math.ceil((m.qMil * necessidadeMil) / coberturaMil);
      const proposta = propostaMil === m.qMil ? m.qMil / 1000 : arredondarCompra(propostaMil, unidade);
      const preco = m.item.unit_price_cents;
      return {
        id: m.item.id,
        nome: m.item.name,
        unidade,
        atual: m.item.quantity,
        proposta,
        consumo: m.consumoMil / 1000,
        consumoInformado: m.informado,
        custoAtualCentavos: preco == null ? null : custoDoItem(preco, m.item.quantity),
        custoPropostoCentavos: preco == null ? null : custoDoItem(preco, proposta),
      };
    });

    resultado.push({
      grupo: chave,
      rotulo: g.rotulo,
      alcoolico: g.alcoolico,
      situacao,
      coberturaPessoasDia: coberturaMil / 1000,
      necessidadePessoasDia: pd,
      servePessoas: Math.floor(coberturaMil / (dias * 1000)),
      itens: itensAjuste,
    });
  }

  const ordem: Record<Situacao, number> = { falta: 0, sobra: 1, sem_publico: 2, na_medida: 3 };
  resultado.sort((a, b) => ordem[a.situacao] - ordem[b.situacao] || a.rotulo.localeCompare(b.rotulo, "pt-BR"));

  const menor = (lista: AvaliacaoGrupo[]) =>
    lista.reduce<{ rotulo: string; servePessoas: number } | null>(
      (m, g) => (m == null || g.servePessoas < m.servePessoas ? { rotulo: g.rotulo, servePessoas: g.servePessoas } : m),
      null,
    );
  // Só entram no limite grupos com quantidade lançada (um grupo vazio não diz quanto a lista rende).
  const medidos = resultado.filter((g) => g.coberturaPessoasDia > 0);

  let custoAtual = 0;
  let custoAjustado = 0;
  const precos = new Map(itens.map((i) => [i.id, i]));
  for (const i of itens) custoAtual += custoDoItem(i.unit_price_cents, i.quantity);
  const ajustados = new Set<string>();
  for (const g of resultado)
    for (const a of g.itens) {
      ajustados.add(a.id);
      custoAjustado += custoDoItem(precos.get(a.id)!.unit_price_cents, a.proposta);
    }
  for (const i of itens) if (!ajustados.has(i.id)) custoAjustado += custoDoItem(i.unit_price_cents, i.quantity);

  return {
    grupos: resultado,
    semReferencia,
    sugestoes: sugerirFaltantes(itens, grupos, publico, dias),
    limite: menor(medidos.filter((g) => !g.alcoolico)),
    limiteAlcool: menor(medidos.filter((g) => g.alcoolico)),
    custoAtualCentavos: custoAtual,
    custoAjustadoCentavos: custoAjustado,
  };
}

type Essencial = {
  grupo: string;
  nome: string;
  unidade: string;
  alcoolico?: boolean;
  categoria: string;
  motivo: string;
  /** Quando vale sugerir. */
  quando?: (ctx: { temCarne: boolean; dias: number; bebem: boolean }) => boolean;
};

/** O básico de um fim de semana em grupo. Só é sugerido se nenhum item da lista cobre o grupo. */
const ESSENCIAIS: Essencial[] = [
  { grupo: "agua", nome: "Água mineral", unidade: "L", categoria: "Bebidas", motivo: "Ninguém fica sem água." },
  {
    grupo: "carnes",
    nome: "Carne para churrasco",
    unidade: "kg",
    categoria: "Carnes",
    motivo: "Não há proteína na lista.",
  },
  {
    grupo: "carvao",
    nome: "Carvão",
    unidade: "kg",
    categoria: "Outros",
    motivo: "Tem carne na lista e falta carvão para a churrasqueira.",
    quando: ({ temCarne }) => temCarne,
  },
  { grupo: "gelo", nome: "Gelo", unidade: "kg", categoria: "Bebidas", motivo: "Para gelar as bebidas." },
  {
    grupo: "refrigerante",
    nome: "Refrigerante",
    unidade: "L",
    categoria: "Bebidas",
    motivo: "Bebida sem álcool além de água (crianças e quem não bebe).",
  },
  {
    grupo: "pao",
    nome: "Pão francês",
    unidade: "un",
    categoria: "Padaria e café da manhã",
    motivo: "Café da manhã e acompanhamento.",
    quando: ({ dias }) => dias >= 2,
  },
  {
    grupo: "cafe",
    nome: "Café em pó",
    unidade: "g",
    categoria: "Padaria e café da manhã",
    motivo: "Mais de um dia: tem café da manhã.",
    quando: ({ dias }) => dias >= 2,
  },
  {
    grupo: "papel-higienico",
    nome: "Papel higiênico",
    unidade: "rolo",
    categoria: "Descartáveis e limpeza",
    motivo: "Item que sempre acaba.",
  },
  {
    grupo: "cerveja",
    nome: "Cerveja (lata)",
    unidade: "lata",
    alcoolico: true,
    categoria: "Bebidas",
    motivo: "Tem gente que marcou que bebe e não há bebida alcoólica na lista.",
    quando: ({ bebem }) => bebem,
  },
];

function sugerirFaltantes(
  itens: ItemAvaliar[],
  grupos: Map<string, { medidos: Medido[] }>,
  publico: Publico,
  dias: number,
): Sugestao[] {
  // Um grupo está coberto se algum item cai nele (pela referência), ou se o nome do item tem uma das palavras.
  const nomes = itens.map((i) => minusculo(i.name));
  const presente = (grupo: string) => {
    if ([...grupos.keys()].some((k) => k.startsWith(`${grupo}|`))) return true;
    const palavras = REFERENCIAS.filter((r) => r.grupo === grupo).flatMap((r) => r.palavras);
    return nomes.some((n) => palavras.some((p) => n.includes(p)));
  };
  const temAlcool = itens.some((i) => i.is_alcoholic);
  const ctx = { temCarne: presente("carnes"), dias, bebem: publico.pessoasDiaAlcool > 0 && !temAlcool };

  const sugestoes: Sugestao[] = [];
  for (const e of ESSENCIAIS) {
    if (e.quando && !e.quando(ctx)) continue;
    if (e.grupo === "cerveja" ? temAlcool : presente(e.grupo)) continue;
    const ref = referenciaDoItem(e.nome, e.unidade);
    if (!ref) continue;
    const pd = e.alcoolico ? publico.pessoasDiaAlcool : publico.pessoasDiaComida;
    if (pd <= 0) continue;
    sugestoes.push({
      grupo: e.grupo,
      nome: e.nome,
      unidade: e.unidade,
      quantidade: arredondarCompra(ref.consumoMil * pd, e.unidade),
      consumo: ref.consumoMil / 1000,
      alcoolico: !!e.alcoolico,
      categoria: e.categoria,
      motivo: e.motivo,
    });
  }
  return sugestoes;
}

/** Público para uma quantidade escolhida: N pessoas comendo e M bebendo, todos o período inteiro. */
export function publicoPersonalizado(pessoas: number, bebem: number, dias: number): Publico {
  const d = Math.max(1, Math.floor(dias));
  const n = Math.max(0, Math.floor(pessoas));
  const b = Math.min(n, Math.max(0, Math.floor(bebem)));
  return { pessoasDiaComida: n * d, pessoasDiaAlcool: b * d, dias: d };
}
