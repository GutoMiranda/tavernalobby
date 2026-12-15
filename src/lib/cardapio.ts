/**
 * Regras puras do Cardápio e do caderno de receitas (decisão 142).
 * - Cada receita rende N pessoas; o ingrediente é escalado pelas pessoas da refeição: quantidade × pessoas ÷ N.
 * - A lista de compras soma o mesmo ingrediente (nome sem acento/maiúsculas) de todas as refeições.
 *   Grama e quilo somam juntos e viram quilo (arredondado para cima em 0,01 kg); mililitro e litro viram litro.
 *   As outras unidades (unidade, pacote, lata…) arredondam para cima no inteiro, porque é assim que se compra.
 * - Ingrediente sem quantidade é "a gosto": entra na lista sem quantidade.
 */
import { normalizar } from "./armazem-planilha";
import { CATEGORIAS_ARMAZEM, IDS_UNIDADES } from "./finance/armazem";

export const REFEICOES = [
  { id: "cafe", nome: "Café da manhã", emoji: "☕" },
  { id: "almoco", nome: "Almoço", emoji: "🍲" },
  { id: "lanche", nome: "Lanche ou petisco", emoji: "🥪" },
  { id: "jantar", nome: "Jantar", emoji: "🍖" },
  { id: "ceia", nome: "Ceia", emoji: "🌙" },
] as const;
export type IdRefeicao = (typeof REFEICOES)[number]["id"];
export const IDS_REFEICOES: readonly string[] = REFEICOES.map((r) => r.id);
export const nomeRefeicao = (id: string) => REFEICOES.find((r) => r.id === id)?.nome ?? id;

export const CATEGORIAS_RECEITA = [
  "Café da manhã",
  "Carnes e churrasco",
  "Prato principal",
  "Acompanhamento",
  "Salada",
  "Molho",
  "Petisco",
  "Sobremesa",
  "Bebida",
  "Outros",
] as const;

export type Ingrediente = {
  name: string;
  /** Na unidade do ingrediente, para o rendimento da receita. null = a gosto. */
  quantity: number | null;
  unit: string;
  category: string | null;
  is_alcoholic: boolean;
  note?: string | null;
};
export type Receita = { id: string; name: string; servings: number; ingredientes: Ingrediente[] };
export type Refeicao = { id: string; day_number: number; meal: string; people: number; receitas: string[] };

export type ItemCompra = {
  /** Chave estável do ingrediente somado (vai para pantry_items.menu_key). */
  key: string;
  name: string;
  unit: string;
  /** null = só "a gosto". */
  quantity: number | null;
  category: string | null;
  is_alcoholic: boolean;
  /** Memória de cálculo: uma linha por receita/refeição. */
  detalhe: string[];
};

const qtd = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 2 });
const EPS = 1e-9;

/** Quantidade do ingrediente para as pessoas da refeição, na unidade do ingrediente (sem arredondar). */
export function escalar(quantidade: number | null, rendimento: number, pessoas: number): number | null {
  if (quantidade == null || !(rendimento > 0)) return null;
  // Em milésimos inteiros para não acumular erro: 0,5 kg × 12 ÷ 4 = 1,5 kg.
  return (Math.round(quantidade * 1000) * pessoas) / rendimento / 1000;
}

/** Família de unidade: g e kg somam em kg; mL e L em L; o resto só com a mesma unidade. */
export function familia(unidade: string): { base: string; fator: number } {
  if (unidade === "g") return { base: "kg", fator: 0.001 };
  if (unidade === "mL") return { base: "L", fator: 0.001 };
  return { base: unidade, fator: 1 };
}

/** Arredonda para cima como se compra: kg e L em 0,01; o resto no inteiro. */
export function arredondarCompra(quantidade: number, unidade: string): number {
  if (unidade === "kg" || unidade === "L") return Math.ceil(quantidade * 100 - EPS) / 100;
  return Math.ceil(quantidade - EPS);
}

/** "750 g", "1,5 kg", "2 un", "a gosto". Grama/mililitro a partir de 1.000 viram kg/L. */
export function formatarQuantidade(quantidade: number | null, unidade: string): string {
  if (quantidade == null) return "a gosto";
  if (unidade === "g" && quantidade >= 1000) return `${qtd.format(quantidade / 1000)} kg`;
  if (unidade === "mL" && quantidade >= 1000) return `${qtd.format(quantidade / 1000)} L`;
  return `${qtd.format(quantidade)} ${unidade}`;
}

export const chaveIngrediente = (nome: string, unidade: string) => `${normalizar(nome)}|${familia(unidade).base}`;

/** Ingredientes de uma refeição já escalados (para mostrar no card do dia). */
export function ingredientesDaRefeicao(
  refeicao: Refeicao,
  receitas: Map<string, Receita>,
): { receita: string; rendimento: number; ingrediente: Ingrediente; quantidade: number | null }[] {
  return refeicao.receitas.flatMap((id) => {
    const r = receitas.get(id);
    if (!r) return [];
    return r.ingredientes.map((ing) => ({
      receita: r.name,
      rendimento: r.servings,
      ingrediente: ing,
      quantidade: escalar(ing.quantity, r.servings, refeicao.people),
    }));
  });
}

/** Soma os ingredientes de todas as refeições numa lista de compras, na ordem em que aparecem. */
export function consolidarCompras(refeicoes: Refeicao[], receitas: Map<string, Receita>): ItemCompra[] {
  const ordem = [...refeicoes].sort(
    (a, b) => a.day_number - b.day_number || IDS_REFEICOES.indexOf(a.meal) - IDS_REFEICOES.indexOf(b.meal),
  );
  const mapa = new Map<string, ItemCompra & { bruto: number | null }>();
  for (const ref of ordem) {
    for (const { receita, rendimento, ingrediente: ing, quantidade } of ingredientesDaRefeicao(ref, receitas)) {
      const { base, fator } = familia(ing.unit);
      const key = chaveIngrediente(ing.name, ing.unit);
      let item = mapa.get(key);
      if (!item) {
        item = {
          key,
          name: ing.name.trim(),
          unit: base,
          quantity: null,
          bruto: null,
          category: ing.category,
          is_alcoholic: false,
          detalhe: [],
        };
        mapa.set(key, item);
      }
      item.category ??= ing.category;
      item.is_alcoholic ||= ing.is_alcoholic;
      if (quantidade != null) item.bruto = (item.bruto ?? 0) + quantidade * fator;
      item.detalhe.push(
        `Dia ${ref.day_number} · ${nomeRefeicao(ref.meal)} · ${receita}: ` +
          (ing.quantity == null
            ? "a gosto"
            : `${formatarQuantidade(ing.quantity, ing.unit)} para ${rendimento} → ${formatarQuantidade(quantidade, ing.unit)} para ${ref.people}`),
      );
    }
  }
  return [...mapa.values()].map(({ bruto, ...item }) => ({
    ...item,
    quantity: bruto == null ? null : arredondarCompra(bruto, item.unit),
  }));
}

export type ItemMenuArmazem = { id: string; menu_key: string; quantity: number | null; unit: string | null };
export type Diferencas = {
  novos: ItemCompra[];
  mudam: { item: ItemCompra; antes: ItemMenuArmazem }[];
  iguais: ItemCompra[];
  removidos: ItemMenuArmazem[];
};

/** O que muda na lista de compras ao levar o cardápio para o Armazém. */
export function compararComArmazem(compras: ItemCompra[], noArmazem: ItemMenuArmazem[]): Diferencas {
  const porChave = new Map(noArmazem.map((i) => [i.menu_key, i]));
  const d: Diferencas = { novos: [], mudam: [], iguais: [], removidos: [] };
  for (const c of compras) {
    const antes = porChave.get(c.key);
    if (!antes) d.novos.push(c);
    else if (antes.quantity !== c.quantity || antes.unit !== c.unit) d.mudam.push({ item: c, antes });
    else d.iguais.push(c);
  }
  const chaves = new Set(compras.map((c) => c.key));
  d.removidos = noArmazem.filter((i) => !chaves.has(i.menu_key));
  return d;
}

/** Dia N do período (1 = início), em "AAAA-MM-DD". */
export function dataDoDia(inicio: string, dia: number): string {
  const d = new Date(`${inicio.slice(0, 10)}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + dia - 1);
  return d.toISOString().slice(0, 10);
}

const SEMANA = ["dom.", "seg.", "ter.", "qua.", "qui.", "sex.", "sáb."];
/** "sex., 09/01" */
export function rotuloDoDia(iso: string): string {
  const d = new Date(`${iso}T12:00:00Z`);
  return `${SEMANA[d.getUTCDay()]}, ${iso.slice(8, 10)}/${iso.slice(5, 7)}`;
}

// ---------------------------------------------------------------------------
// Conferência do que vem do formulário da receita (o servidor nunca confia no navegador).
// ---------------------------------------------------------------------------
export type ReceitaEntrada = {
  name: string;
  category: string;
  servings: number;
  prep_minutes: number | null;
  steps: string | null;
  notes: string | null;
  source_url: string | null;
  ingredientes: Ingrediente[];
};

const textoLimpo = (v: unknown, max: number) =>
  typeof v === "string" ? v.replace(/\r\n/g, "\n").trim().slice(0, max) : "";

/** Número em formato brasileiro ("1,5", "0.25"); vazio = null; inválido = NaN. */
export function lerNumero(v: unknown): number | null {
  if (typeof v === "number") return Number.isFinite(v) ? v : NaN;
  let t = typeof v === "string" ? v.trim() : "";
  // "1.234,5" e "1,5" (Brasil) ou "1.5"
  if (t.includes(",")) t = t.replace(/\./g, "").replace(",", ".");
  if (!t) return null;
  const n = Number(t);
  return Number.isFinite(n) ? n : NaN;
}

export function conferirReceita(x: unknown): ReceitaEntrada | string {
  if (!x || typeof x !== "object") return "Receita inválida.";
  const o = x as Record<string, unknown>;
  const name = textoLimpo(o.name, 120);
  if (!name) return "Informe o nome da receita.";
  const category = textoLimpo(o.category, 40);
  if (!(CATEGORIAS_RECEITA as readonly string[]).includes(category)) return "Escolha a categoria da receita.";
  const servings = lerNumero(o.servings);
  if (servings == null || !Number.isInteger(servings) || servings < 1 || servings > 200)
    return "Rendimento: informe para quantas pessoas (1 a 200).";
  const prep = lerNumero(o.prep_minutes);
  if (prep != null && (!Number.isInteger(prep) || prep < 1 || prep > 2880))
    return "Tempo de preparo: use minutos inteiros (ex.: 45).";
  const url = textoLimpo(o.source_url, 500);
  if (url && !/^https?:\/\/\S+$/i.test(url)) return "Link da receita original: comece com https://";
  if (!Array.isArray(o.ingredientes)) return "Receita sem ingredientes.";
  if (o.ingredientes.length > 60) return "Use no máximo 60 ingredientes.";
  const ingredientes: Ingrediente[] = [];
  for (const [i, bruto] of o.ingredientes.entries()) {
    const ing = (bruto ?? {}) as Record<string, unknown>;
    const nome = textoLimpo(ing.name, 120);
    const qtdTxt = ing.quantity;
    const vazio = !nome && (qtdTxt == null || String(qtdTxt).trim() === "");
    if (vazio) continue; // linha em branco no formulário
    if (!nome) return `Ingrediente ${i + 1}: informe o nome.`;
    const q = lerNumero(qtdTxt);
    if (q != null && (Number.isNaN(q) || q <= 0 || q > 99999))
      return `${nome}: quantidade inválida (use um número, ex.: 0,5, ou deixe vazio para "a gosto").`;
    const unit = textoLimpo(ing.unit, 20);
    if (!IDS_UNIDADES.includes(unit)) return `${nome}: escolha a unidade.`;
    const cat = textoLimpo(ing.category, 40);
    ingredientes.push({
      name: nome,
      quantity: q == null ? null : Math.round(q * 1000) / 1000,
      unit,
      category: (CATEGORIAS_ARMAZEM as readonly string[]).includes(cat) ? cat : null,
      is_alcoholic: ing.is_alcoholic === true,
      note: textoLimpo(ing.note, 120) || null,
    });
  }
  if (ingredientes.length === 0) return "Adicione ao menos um ingrediente.";
  return {
    name,
    category,
    servings,
    prep_minutes: prep,
    steps: textoLimpo(o.steps, 8000) || null,
    notes: textoLimpo(o.notes, 2000) || null,
    source_url: url || null,
    ingredientes,
  };
}
