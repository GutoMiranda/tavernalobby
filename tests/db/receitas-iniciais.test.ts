// @vitest-environment node
import { beforeAll, describe, expect, it } from "vitest";

import { conferirReceita, consolidarCompras, type Receita } from "@/lib/cardapio";

import { type BancoDeTeste, criarBanco } from "./helpers";

let b: BancoDeTeste;
let receitas: Receita[];

beforeAll(async () => {
  b = await criarBanco();
  const linhas = await b.admin<{
    id: string;
    name: string;
    category: string;
    servings: number;
    ingredientes: unknown[];
  }>(
    `select r.id, r.name, r.category, r.servings,
       json_agg(json_build_object('name', i.name, 'quantity', i.quantity, 'unit', i.unit, 'category', i.category,
         'is_alcoholic', i.is_alcoholic, 'note', i.note) order by i.position) as ingredientes
     from public.recipes r join public.recipe_ingredients i on i.recipe_id = r.id group by r.id order by r.name`,
  );
  receitas = linhas.map((r) => {
    const ok = conferirReceita({ ...r, servings: String(r.servings) });
    if (typeof ok === "string") throw new Error(`${r.name}: ${ok}`);
    return { id: r.id, name: r.name, servings: r.servings, ingredientes: ok.ingredientes };
  });
});

describe("Receitas iniciais do caderno (migração 36)", () => {
  it("as três passam pela mesma conferência do formulário", () => {
    expect(receitas.map((r) => r.name)).toEqual([
      "Arroz básico",
      "Molho de tomate para macarrão",
      "Salada de batata com ovo e maionese",
    ]);
  });

  it("escalam para 15 pessoas e somam na lista de compras", () => {
    const porId = new Map(receitas.map((r) => [r.id, r]));
    const compras = consolidarCompras(
      [{ id: "j", day_number: 1, meal: "jantar", people: 15, receitas: receitas.map((r) => r.id) }],
      porId,
    );
    const q = (k: string) => compras.find((c) => c.key === k)?.quantity;
    expect(q("arroz|kg")).toBe(0.75); // 200 g × 15/4
    expect(q("batata|kg")).toBe(1.88); // 500 g × 15/4 = 1,875 → 1,88
    expect(q("ovo|un")).toBe(15); // (2 + 2) × 15/4 = 15
    expect(q("tomate italiano pelado|lata")).toBe(5); // 1 × 15/3
    expect(q("cebola|un")).toBe(11); // arroz 3,75 + salada 1,875 + molho 5 = 10,625 → 11
    expect(q("oleo|L")).toBe(1.94); // 15 mL × 15/4 + 500 mL × 15/4 = 1.931,25 mL
    expect(q("sal|kg")).toBeNull(); // a gosto
  });
});
