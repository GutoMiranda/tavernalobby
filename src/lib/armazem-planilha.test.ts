// @vitest-environment node
import { describe, expect, it } from "vitest";

import { gerarExportacao, gerarModelo, lerPlanilha } from "@/lib/armazem-excel";
import {
  type Analise,
  analisarPlanilha,
  CABECALHOS,
  type Celula,
  conferirItem,
  type ItemExistente,
  normalizar,
} from "@/lib/armazem-planilha";

const CAB: Celula[] = [...CABECALHOS];

const picanha: ItemExistente = {
  id: "11111111-1111-1111-1111-111111111111",
  name: "Picanha",
  category: "Carnes",
  unit: "kg",
  unit_price_cents: 6990,
  quantity: 2,
  quantity_per_person: 0.4,
  is_alcoholic: false,
  cost_cents: 13980,
};

function analisar(linhas: Celula[][], existentes: ItemExistente[] = []): Analise {
  const r = analisarPlanilha([CAB, ...linhas], existentes);
  if ("erroGeral" in r) throw new Error(r.erroGeral);
  return r;
}

describe("normalizar", () => {
  it("ignora maiúsculas, acentos e espaços", () => {
    expect(normalizar("  Cerveja   LATA ")).toBe("cerveja lata");
    expect(normalizar("Pão de Alho")).toBe(normalizar("pao de alho"));
  });
});

describe("analisarPlanilha", () => {
  it("lê números do Excel e textos em formato brasileiro", () => {
    const a = analisar([
      ["Carvão", "outros", "Quilo (kg)", 12.5, 6, null, "não"],
      ["Cerveja lata", "Bebidas", "lata", "R$ 3,49", "48", "4", "Sim"],
      ["Gelo", "", "", "1.234,56", "1,5", "", ""],
    ]);
    expect(a.erros).toEqual([]);
    expect(a.novos.map((n) => n.item)).toEqual([
      {
        name: "Carvão",
        category: "Outros",
        unit: "kg",
        unit_price_cents: 1250,
        quantity: 6,
        quantity_per_person: null,
        is_alcoholic: false,
      },
      {
        name: "Cerveja lata",
        category: "Bebidas",
        unit: "lata",
        unit_price_cents: 349,
        quantity: 48,
        quantity_per_person: 4,
        is_alcoholic: true,
      },
      {
        name: "Gelo",
        category: null,
        unit: "un",
        unit_price_cents: 123456,
        quantity: 1.5,
        quantity_per_person: null,
        is_alcoholic: false,
      },
    ]);
  });

  it("preço com ponto flutuante do Excel vira centavos exatos", () => {
    const a = analisar([["Linguiça", "Carnes", "kg", 0.1 + 0.2, 1, null, "Não"]]);
    expect(a.novos[0].item.unit_price_cents).toBe(30);
  });

  it("ignora linhas vazias e numera como no Excel", () => {
    const a = analisar([
      [null, null, null, null, null, null, null],
      ["", "Carnes", "kg", 10, 1, null, "Não"],
    ]);
    expect(a.erros).toEqual([{ linha: 3, mensagem: "falta o nome do item." }]);
  });

  it("aponta erros por linha", () => {
    const a = analisar([
      ["A", null, "quilinho", 1, 1, null, "Não"],
      ["B", "Doces", "kg", 1, 1, null, "Não"],
      ["C", null, "kg", "abc", 1, null, "Não"],
      ["D", null, "kg", 1, -2, null, "Não"],
      ["E", null, "kg", 1, 1, "muito", "Não"],
      ["F", null, "kg", 1, 1, null, "talvez"],
    ]);
    expect(a.novos).toEqual([]);
    expect(a.erros.map((e) => e.linha)).toEqual([2, 3, 4, 5, 6, 7]);
    expect(a.erros[0].mensagem).toContain('unidade "quilinho"');
    expect(a.erros[1].mensagem).toContain('categoria "Doces"');
  });

  it("nome repetido no próprio arquivo é erro", () => {
    const a = analisar([
      ["Arroz", null, "kg", 5, 2, null, "Não"],
      ["ARROZ ", null, "kg", 6, 3, null, "Não"],
    ]);
    expect(a.novos).toHaveLength(1);
    expect(a.erros).toEqual([{ linha: 3, mensagem: '"ARROZ" já aparece na linha 2 do arquivo.' }]);
  });

  it("separa duplicados (valores diferentes) de iguais (nada muda)", () => {
    const outro: ItemExistente = { ...picanha, id: "2", name: "Cerveja Lata", category: "Bebidas", unit: "lata" };
    const a = analisar(
      [
        ["picanha", "Carnes", "kg", 74.9, 3, 0.4, "Não"],
        ["Cerveja Lata", "Bebidas", "lata", 69.9, 2, 0.4, "Não"],
        ["Pão", null, "un", 1, 30, null, "Não"],
      ],
      [picanha, outro],
    );
    expect(a.novos.map((n) => n.item.name)).toEqual(["Pão"]);
    expect(a.iguais).toEqual([{ linha: 3, nome: "Cerveja Lata" }]);
    expect(a.duplicados).toHaveLength(1);
    expect(a.duplicados[0].existente.id).toBe(picanha.id);
    expect(a.duplicados[0].novo).toMatchObject({ unit_price_cents: 7490, quantity: 3 });
  });

  it("aceita colunas em outra ordem e recusa arquivo sem os títulos", () => {
    const r = analisarPlanilha(
      [
        ["Quantidade", "Item", "Unidade", "Categoria", "Alcoólico", "Preço por unidade (R$)", "Consumo"],
        [2, "Vinho", "garrafa", "Bebidas", "Sim", 45, null],
      ],
      [],
    );
    expect("erroGeral" in r).toBe(false);
    if (!("erroGeral" in r)) expect(r.novos[0].item).toMatchObject({ name: "Vinho", quantity: 2, is_alcoholic: true });

    const sem = analisarPlanilha(
      [
        ["Nome do produto", "Qtd"],
        ["x", 1],
      ],
      [],
    );
    expect(sem).toMatchObject({ erroGeral: expect.stringContaining("Faltando") });
  });

  it("recusa planilha vazia", () => {
    expect(analisarPlanilha([CAB], [])).toEqual({ erroGeral: "Nenhum item encontrado abaixo dos títulos." });
  });
});

describe("conferirItem (servidor)", () => {
  it("aceita item válido e recusa adulterado", () => {
    const { id: _id, cost_cents: _c, ...item } = picanha;
    expect(conferirItem(item)).toEqual(item);
    expect(conferirItem({ ...item, unit: "tonelada" })).toBeNull();
    expect(conferirItem({ ...item, category: "Doces" })).toBeNull();
    expect(conferirItem({ ...item, unit_price_cents: 10.5 })).toBeNull();
    expect(conferirItem({ ...item, quantity: -1 })).toBeNull();
    expect(conferirItem({ ...item, name: "" })).toBeNull();
    expect(conferirItem({ ...item, is_alcoholic: "sim" })).toBeNull();
    expect(conferirItem(null)).toBeNull();
  });
});

describe("arquivo .xlsx (ExcelJS)", () => {
  async function ida(wb: Awaited<ReturnType<typeof gerarModelo>>) {
    const buf = await wb.xlsx.writeBuffer();
    return lerPlanilha(buf as ArrayBuffer);
  }

  it("modelo tem os títulos, listas suspensas e nenhum item", async () => {
    const wb = await gerarModelo();
    const lista = wb.getWorksheet("Lista")!;
    expect(wb.worksheets[0].name).toBe("Lista");
    expect(lista.getCell("C2").dataValidation).toMatchObject({ type: "list" });
    const linhas = await ida(wb);
    expect(Array.isArray(linhas)).toBe(true);
    expect(analisarPlanilha(linhas as Celula[][], [])).toEqual({
      erroGeral: "Nenhum item encontrado abaixo dos títulos.",
    });
  });

  it("exportar e importar de volta não muda nada", async () => {
    const cerveja: ItemExistente = {
      id: "2",
      name: "Cerveja lata",
      category: "Bebidas",
      unit: "lata",
      unit_price_cents: 349,
      quantity: 48,
      quantity_per_person: null,
      is_alcoholic: true,
      cost_cents: 16752,
    };
    const linhas = await ida(await gerarExportacao([picanha, cerveja]));
    const a = analisarPlanilha(linhas as Celula[][], [picanha, cerveja]);
    expect(a).toEqual({
      novos: [],
      duplicados: [],
      iguais: [
        { linha: 2, nome: "Picanha" },
        { linha: 3, nome: "Cerveja lata" },
      ],
      erros: [],
    });
  });

  it("arquivo que não é planilha dá mensagem clara", async () => {
    const r = await lerPlanilha(new TextEncoder().encode("não sou xlsx").buffer as ArrayBuffer);
    expect(r).toMatchObject({ erroGeral: expect.stringContaining(".xlsx") });
  });
});
