import { reaisParaCentavos } from "@/lib/dinheiro";
import { CATEGORIAS_ARMAZEM, UNIDADES_ARMAZEM } from "@/lib/finance/armazem";

/**
 * Regras puras da planilha do Armazém (importar/exportar em .xlsx).
 * A leitura do arquivo fica em `armazem-excel.ts`; aqui só entram valores simples de célula.
 */

export type Celula = string | number | boolean | null;

/** Campos que a planilha preenche (o custo total é calculado pelo banco e nunca é importado). */
export type ItemPlanilha = {
  name: string;
  category: string | null;
  unit: string;
  unit_price_cents: number | null;
  quantity: number | null;
  quantity_per_person: number | null;
  is_alcoholic: boolean;
};

export type ItemExistente = ItemPlanilha & { id: string; cost_cents: number | null };

export const LIMITE_LINHAS = 500;

/** Cabeçalhos da aba "Lista", na ordem do modelo. */
export const CABECALHOS = [
  "Item",
  "Categoria",
  "Unidade",
  "Preço por unidade (R$)",
  "Quantidade",
  "Consumo por pessoa por dia",
  "Alcoólico (Sim/Não)",
] as const;
export const CABECALHO_CUSTO = "Custo total (R$) · só consulta";

type Campo = "nome" | "categoria" | "unidade" | "preco" | "quantidade" | "porPessoa" | "alcoolico";
const CAMPOS: Campo[] = ["nome", "categoria", "unidade", "preco", "quantidade", "porPessoa", "alcoolico"];

/** Minúsculas, sem acentos e com espaços simples: "  Cerveja   LATA " = "cerveja lata". */
export function normalizar(texto: string): string {
  return texto.normalize("NFD").replace(/[̀-ͯ]/g, "").toLocaleLowerCase("pt-BR").replace(/\s+/g, " ").trim();
}

function texto(c: Celula | undefined): string {
  if (c == null) return "";
  if (typeof c === "number") return String(c);
  if (typeof c === "boolean") return c ? "Sim" : "Não";
  return c.replace(/\s+/g, " ").trim();
}

/** Acha a coluna de cada campo pelo cabeçalho, aceitando a ordem trocada. */
function mapearColunas(cabecalho: Celula[]): Record<Campo, number> | string {
  const nomes = cabecalho.map((c) => normalizar(texto(c)));
  const achar = (teste: (n: string) => boolean) => nomes.findIndex(teste);
  const mapa: Record<Campo, number> = {
    nome: achar((n) => n === "item" || n === "nome" || n.startsWith("item ")),
    categoria: achar((n) => n.startsWith("categoria")),
    unidade: achar((n) => n.startsWith("unidade")),
    preco: achar((n) => n.startsWith("preco")),
    quantidade: achar((n) => n.startsWith("quantidade")),
    porPessoa: achar((n) => n.startsWith("consumo")),
    alcoolico: achar((n) => n.startsWith("alcoolico")),
  };
  const faltando = CAMPOS.filter((c) => mapa[c] < 0).map((c) => CABECALHOS[CAMPOS.indexOf(c)]);
  if (faltando.length) {
    return `A primeira linha precisa ter os títulos do modelo. Faltando: ${faltando.join(", ")}. Baixe o modelo e copie os itens para ele.`;
  }
  return mapa;
}

const UNIDADE_POR_NOME = new Map<string, string>();
for (const u of UNIDADES_ARMAZEM) {
  UNIDADE_POR_NOME.set(normalizar(u.id), u.id);
  UNIDADE_POR_NOME.set(normalizar(u.nome), u.id);
}
UNIDADE_POR_NOME.set("un.", "un");
UNIDADE_POR_NOME.set("und", "un");
UNIDADE_POR_NOME.set("quilo", "kg");
UNIDADE_POR_NOME.set("litro", "L");
UNIDADE_POR_NOME.set("l", "L");
UNIDADE_POR_NOME.set("ml", "mL");

const CATEGORIA_POR_NOME = new Map(CATEGORIAS_ARMAZEM.map((c) => [normalizar(c), c as string]));

/** Número positivo com até 2 casas (quantidades). Vazio = null; inválido = false. */
function quantidade(c: Celula | undefined): number | null | false {
  if (c == null || c === "") return null;
  let n: number;
  if (typeof c === "number") n = c;
  else {
    const t = texto(c).replace(/\s/g, "");
    if (!t) return null;
    // "1.234,5" (brasileiro) ou "8,5" ou "8.5".
    n = Number(t.includes(",") ? t.replace(/\./g, "").replace(",", ".") : t);
  }
  if (!Number.isFinite(n) || n <= 0 || n > 99999) return false;
  return Math.round(n * 100) / 100;
}

/** Preço em centavos. Número do Excel (59.9) ou texto ("R$ 59,90"). Vazio = null; inválido = false. */
function preco(c: Celula | undefined): number | null | false {
  if (c == null || c === "") return null;
  if (typeof c === "number") {
    if (!Number.isFinite(c) || c < 0 || c > 9_999_999) return false;
    return Math.round(c * 100);
  }
  const t = texto(c);
  if (!t) return null;
  const centavos = reaisParaCentavos(t);
  return centavos == null ? false : centavos;
}

function simNao(c: Celula | undefined): boolean | null {
  if (typeof c === "boolean") return c;
  const t = normalizar(texto(c));
  if (["", "nao", "n", "no", "false", "0", "-"].includes(t)) return false;
  if (["sim", "s", "x", "yes", "true", "1"].includes(t)) return true;
  return null;
}

/** Valida uma linha. Devolve o item ou a mensagem de erro. */
function lerLinha(linha: Celula[], col: Record<Campo, number>): ItemPlanilha | string {
  const nome = texto(linha[col.nome]).slice(0, 120);
  if (!nome) return "falta o nome do item.";
  const unidadeTxt = texto(linha[col.unidade]);
  const unit = unidadeTxt ? UNIDADE_POR_NOME.get(normalizar(unidadeTxt)) : "un";
  if (!unit) return `unidade "${unidadeTxt}" não existe na lista (use a lista suspensa do modelo).`;
  const categoriaTxt = texto(linha[col.categoria]);
  const category = categoriaTxt ? CATEGORIA_POR_NOME.get(normalizar(categoriaTxt)) : null;
  if (category === undefined) return `categoria "${categoriaTxt}" não existe (use a lista suspensa do modelo).`;
  const unitPrice = preco(linha[col.preco]);
  if (unitPrice === false) return "preço inválido (ex.: 59,90).";
  const qtd = quantidade(linha[col.quantidade]);
  if (qtd === false) return "quantidade inválida (ex.: 8,5).";
  const porPessoa = quantidade(linha[col.porPessoa]);
  if (porPessoa === false) return "consumo por pessoa por dia inválido (ex.: 0,4) — ou deixe vazio.";
  const alcoolico = simNao(linha[col.alcoolico]);
  if (alcoolico == null) return 'em "Alcoólico" use Sim ou Não.';
  return {
    name: nome,
    category,
    unit,
    unit_price_cents: unitPrice,
    quantity: qtd,
    quantity_per_person: porPessoa,
    is_alcoholic: alcoolico,
  };
}

export type Duplicado = { linha: number; existente: ItemExistente; novo: ItemPlanilha };

export type Analise = {
  novos: { linha: number; item: ItemPlanilha }[];
  /** Mesmo nome de um item da lista e algum valor diferente: o usuário escolhe substituir ou manter. */
  duplicados: Duplicado[];
  /** Mesmo nome e mesmos valores: nada muda. */
  iguais: { linha: number; nome: string }[];
  erros: { linha: number; mensagem: string }[];
};

/** Os mesmos campos têm os mesmos valores? */
export function mesmosValores(a: ItemPlanilha, b: ItemPlanilha): boolean {
  return (
    a.name === b.name &&
    a.category === b.category &&
    a.unit === b.unit &&
    a.unit_price_cents === b.unit_price_cents &&
    a.quantity === b.quantity &&
    a.quantity_per_person === b.quantity_per_person &&
    a.is_alcoholic === b.is_alcoholic
  );
}

/**
 * Analisa as linhas da aba "Lista" (a primeira é o cabeçalho) contra a lista atual.
 * Linhas vazias são ignoradas; o número da linha é o do Excel (cabeçalho = 1).
 * Duplicado = mesmo nome normalizado. Nome repetido dentro do próprio arquivo é erro.
 */
export function analisarPlanilha(linhas: Celula[][], existentes: ItemExistente[]): Analise | { erroGeral: string } {
  if (linhas.length === 0) return { erroGeral: "A planilha está vazia." };
  const col = mapearColunas(linhas[0]);
  if (typeof col === "string") return { erroGeral: col };

  const porNome = new Map(existentes.map((e) => [normalizar(e.name), e]));
  const noArquivo = new Map<string, number>();
  const analise: Analise = { novos: [], duplicados: [], iguais: [], erros: [] };
  let preenchidas = 0;

  for (let i = 1; i < linhas.length; i++) {
    const linha = linhas[i];
    const numero = i + 1;
    if (!linha || linha.every((c) => texto(c) === "")) continue;
    preenchidas++;
    if (preenchidas > LIMITE_LINHAS) {
      return { erroGeral: `O arquivo tem mais de ${LIMITE_LINHAS} itens. Divida em arquivos menores.` };
    }
    const item = lerLinha(linha, col);
    if (typeof item === "string") {
      analise.erros.push({ linha: numero, mensagem: item });
      continue;
    }
    const chave = normalizar(item.name);
    const repetida = noArquivo.get(chave);
    if (repetida) {
      analise.erros.push({ linha: numero, mensagem: `"${item.name}" já aparece na linha ${repetida} do arquivo.` });
      continue;
    }
    noArquivo.set(chave, numero);
    const existente = porNome.get(chave);
    if (!existente) analise.novos.push({ linha: numero, item });
    else if (mesmosValores(existente, item)) analise.iguais.push({ linha: numero, nome: existente.name });
    else analise.duplicados.push({ linha: numero, existente, novo: item });
  }
  if (preenchidas === 0) return { erroGeral: "Nenhum item encontrado abaixo dos títulos." };
  return analise;
}

/**
 * Confere de novo, no servidor, um item vindo do navegador (nunca confie no cliente).
 * Devolve o item limpo ou null se algo estiver fora das regras.
 */
export function conferirItem(x: unknown): ItemPlanilha | null {
  if (!x || typeof x !== "object") return null;
  const i = x as Record<string, unknown>;
  const num = (v: unknown, max: number) =>
    v === null || (typeof v === "number" && Number.isFinite(v) && v > 0 && v <= max);
  if (typeof i.name !== "string" || !i.name.trim() || i.name.length > 120) return null;
  if (i.category !== null && !(CATEGORIAS_ARMAZEM as readonly string[]).includes(i.category as string)) return null;
  if (typeof i.unit !== "string" || !UNIDADES_ARMAZEM.some((u) => u.id === i.unit)) return null;
  const precoOk =
    i.unit_price_cents === null ||
    (Number.isInteger(i.unit_price_cents) &&
      (i.unit_price_cents as number) >= 0 &&
      (i.unit_price_cents as number) <= 999_999_999);
  if (!precoOk || !num(i.quantity, 99999) || !num(i.quantity_per_person, 99999)) return null;
  if (typeof i.is_alcoholic !== "boolean") return null;
  const duas = (v: unknown) => (v === null ? null : Math.round((v as number) * 100) / 100);
  return {
    name: i.name.trim(),
    category: i.category as string | null,
    unit: i.unit,
    unit_price_cents: i.unit_price_cents as number | null,
    quantity: duas(i.quantity),
    quantity_per_person: duas(i.quantity_per_person),
    is_alcoholic: i.is_alcoholic,
  };
}

/** Linha de exportação (mesma ordem de CABECALHOS + custo total em reais). */
export function linhaExportacao(i: ItemExistente): (string | number | null)[] {
  return [
    i.name,
    i.category,
    i.unit,
    i.unit_price_cents == null ? null : i.unit_price_cents / 100,
    i.quantity,
    i.quantity_per_person,
    i.is_alcoholic ? "Sim" : "Não",
    i.cost_cents == null ? null : i.cost_cents / 100,
  ];
}
