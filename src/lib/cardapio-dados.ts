import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";

import type { Ingrediente, Receita, Refeicao } from "./cardapio";

export type ReceitaCompleta = Receita & {
  category: string;
  prep_minutes: number | null;
  steps: string | null;
  notes: string | null;
  source_url: string | null;
  created_by: string | null;
};
export type RefeicaoCompleta = Refeicao & { cooks: string | null; notes: string | null };

type LinhaReceita = Omit<ReceitaCompleta, "ingredientes"> & {
  recipe_ingredients: (Omit<Ingrediente, "quantity"> & { quantity: number | string | null; position: number })[];
};

/** Caderno de receitas do grupo, com ingredientes na ordem do formulário. O RLS esconde de quem não pode ver. */
export async function carregarReceitas(supabase: SupabaseClient): Promise<ReceitaCompleta[]> {
  const { data, error } = await supabase
    .from("recipes")
    .select(
      "id, name, category, servings, prep_minutes, steps, notes, source_url, created_by, recipe_ingredients(name, quantity, unit, category, is_alcoholic, note, position)",
    )
    .order("name")
    .returns<LinhaReceita[]>();
  if (error) console.error("Caderno de receitas:", error.message);
  return (data ?? []).map(({ recipe_ingredients, ...r }) => ({
    ...r,
    ingredientes: [...(recipe_ingredients ?? [])]
      .sort((a, b) => a.position - b.position)
      .map(({ position: _p, ...i }) => ({ ...i, quantity: i.quantity == null ? null : Number(i.quantity) })),
  }));
}

/** Refeições do cardápio de uma aventura, com as receitas escolhidas. */
export async function carregarCardapio(supabase: SupabaseClient, eventId: string): Promise<RefeicaoCompleta[]> {
  const { data, error } = await supabase
    .from("menu_meals")
    .select("id, day_number, meal, people, cooks, notes, menu_meal_recipes(recipe_id)")
    .eq("event_id", eventId)
    .order("day_number")
    .returns<(Omit<RefeicaoCompleta, "receitas"> & { menu_meal_recipes: { recipe_id: string }[] })[]>();
  if (error) console.error("Cardápio:", error.message);
  return (data ?? []).map(({ menu_meal_recipes, ...m }) => ({
    ...m,
    receitas: (menu_meal_recipes ?? []).map((r) => r.recipe_id),
  }));
}

/** Itens da lista de compras que vieram do cardápio. */
export async function carregarItensDoCardapio(supabase: SupabaseClient, eventId: string) {
  const { data } = await supabase
    .from("pantry_items")
    .select("id, menu_key, quantity, unit")
    .eq("event_id", eventId)
    .not("menu_key", "is", null)
    .returns<{ id: string; menu_key: string; quantity: number | string | null; unit: string | null }[]>();
  return (data ?? []).map((i) => ({ ...i, quantity: i.quantity == null ? null : Number(i.quantity) }));
}
