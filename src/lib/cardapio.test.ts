import { describe, expect, it } from "vitest";

import {
  arredondarCompra,
  compararComArmazem,
  conferirReceita,
  consolidarCompras,
  dataDoDia,
  escalar,
  formatarQuantidade,
  type Receita,
  type Refeicao,
  rotuloDoDia,
} from "./cardapio";

const arroz: Receita = {
  id: "arroz",
  name: "Arroz branco",
  servings: 4,
  ingredientes: [
    { name: "Arroz", quantity: 500, unit: "g", category: "Mercearia", is_alcoholic: false },
    { name: "Alho", quantity: 2, unit: "un", category: "Hortifrúti", is_alcoholic: false },
    { name: "Sal", quantity: null, unit: "kg", category: "Mercearia", is_alcoholic: false },
  ],
};
const carreteiro: Receita = {
  id: "carreteiro",
  name: "Arroz carreteiro",
  servings: 10,
  ingredientes: [
    { name: "arroz ", quantity: 1, unit: "kg", category: null, is_alcoholic: false },
    { name: "Cachaça", quantity: 100, unit: "mL", category: "Bebidas", is_alcoholic: true },
  ],
};
const receitas = new Map([arroz, carreteiro].map((r) => [r.id, r]));

describe("Cardápio: escala e arredondamento", () => {
  it("escala pelo rendimento sem erro de ponto flutuante", () => {
    expect(escalar(500, 4, 12)).toBe(1500);
    expect(escalar(0.3, 1, 28)).toBe(8.4);
    expect(escalar(null, 4, 12)).toBeNull();
  });

  it("arredonda para cima como se compra", () => {
    expect(arredondarCompra(1.501, "kg")).toBe(1.51);
    expect(arredondarCompra(1.5, "kg")).toBe(1.5);
    expect(arredondarCompra(0.005, "kg")).toBe(0.01);
    expect(arredondarCompra(6.1, "un")).toBe(7);
    expect(arredondarCompra(6, "pacote")).toBe(6);
  });

  it("mostra gramas grandes em kg", () => {
    expect(formatarQuantidade(1500, "g")).toBe("1,5 kg");
    expect(formatarQuantidade(750, "g")).toBe("750 g");
    expect(formatarQuantidade(null, "g")).toBe("a gosto");
  });
});

describe("Cardápio: lista de compras", () => {
  const refeicoes: Refeicao[] = [
    { id: "j2", day_number: 2, meal: "jantar", people: 10, receitas: ["carreteiro"] },
    { id: "j1", day_number: 1, meal: "jantar", people: 12, receitas: ["arroz"] },
  ];
  const compras = consolidarCompras(refeicoes, receitas);

  it("soma o mesmo ingrediente entre refeições, juntando g e kg", () => {
    const a = compras.find((c) => c.key === "arroz|kg")!;
    // Dia 1: 500 g × 12/4 = 1,5 kg; Dia 2: 1 kg × 10/10 = 1 kg.
    expect(a.quantity).toBe(2.5);
    expect(a.unit).toBe("kg");
    expect(a.name).toBe("Arroz");
    expect(a.category).toBe("Mercearia");
    expect(a.detalhe).toEqual([
      "Dia 1 · Jantar · Arroz branco: 500 g para 4 → 1,5 kg para 12",
      "Dia 2 · Jantar · Arroz carreteiro: 1 kg para 10 → 1 kg para 10",
    ]);
  });

  it("unidades viram inteiro, a gosto fica sem quantidade e mL vira L", () => {
    expect(compras.find((c) => c.key === "alho|un")!.quantity).toBe(6);
    expect(compras.find((c) => c.key === "sal|kg")!.quantity).toBeNull();
    const cachaca = compras.find((c) => c.key === "cachaca|L")!;
    expect(cachaca.quantity).toBe(0.1);
    expect(cachaca.is_alcoholic).toBe(true);
  });

  it("compara com o que já está no Armazém", () => {
    const d = compararComArmazem(compras, [
      { id: "1", menu_key: "arroz|kg", quantity: 2.5, unit: "kg" },
      { id: "2", menu_key: "alho|un", quantity: 4, unit: "un" },
      { id: "3", menu_key: "carvao|kg", quantity: 3, unit: "kg" },
    ]);
    expect(d.iguais.map((c) => c.key)).toEqual(["arroz|kg"]);
    expect(d.mudam.map((m) => m.item.key)).toEqual(["alho|un"]);
    expect(d.novos.map((c) => c.key)).toEqual(["sal|kg", "cachaca|L"]);
    expect(d.removidos.map((r) => r.id)).toEqual(["3"]);
  });

  it("refeição com receita apagada é ignorada", () => {
    expect(
      consolidarCompras([{ id: "x", day_number: 1, meal: "cafe", people: 5, receitas: ["sumiu"] }], receitas),
    ).toEqual([]);
  });
});

describe("Cardápio: dias", () => {
  it("calcula a data de cada dia e o rótulo", () => {
    expect(dataDoDia("2027-01-08", 1)).toBe("2027-01-08");
    expect(dataDoDia("2027-01-30", 4)).toBe("2027-02-02");
    expect(rotuloDoDia("2027-01-08")).toBe("sex., 08/01");
  });
});

describe("Cardápio: conferência da receita", () => {
  const base = {
    name: " Farofa ",
    category: "Acompanhamento",
    servings: "8",
    prep_minutes: "20",
    source_url: "",
    ingredientes: [
      { name: "Farinha de mandioca", quantity: "0,5", unit: "kg", category: "Mercearia" },
      { name: "", quantity: "", unit: "un" },
      { name: "Sal", quantity: "", unit: "g" },
    ],
  };

  it("aceita, limpa e ignora linhas vazias", () => {
    const r = conferirReceita(base);
    expect(r).toMatchObject({ name: "Farofa", servings: 8, prep_minutes: 20, source_url: null });
    if (typeof r === "string") throw new Error(r);
    expect(r.ingredientes).toHaveLength(2);
    expect(r.ingredientes[0]).toMatchObject({ quantity: 0.5, unit: "kg", category: "Mercearia" });
    expect(r.ingredientes[1].quantity).toBeNull();
  });

  it("recusa dados inválidos", () => {
    expect(conferirReceita({ ...base, name: "" })).toMatch(/nome/);
    expect(conferirReceita({ ...base, category: "Qualquer" })).toMatch(/categoria/);
    expect(conferirReceita({ ...base, servings: "0" })).toMatch(/Rendimento/);
    expect(conferirReceita({ ...base, servings: "2,5" })).toMatch(/Rendimento/);
    expect(conferirReceita({ ...base, source_url: "javascript:alert(1)" })).toMatch(/https/);
    expect(conferirReceita({ ...base, ingredientes: [{ name: "Sal", quantity: "abc", unit: "g" }] })).toMatch(
      /quantidade/,
    );
    expect(conferirReceita({ ...base, ingredientes: [{ name: "Sal", quantity: "1", unit: "xícara" }] })).toMatch(
      /unidade/,
    );
    expect(conferirReceita({ ...base, ingredientes: [] })).toMatch(/ingrediente/);
  });
});
