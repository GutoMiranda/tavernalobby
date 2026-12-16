"use server";

import { revalidatePath } from "next/cache";

import { exigirPermissao } from "@/lib/auth";
import { compararComArmazem, conferirReceita, consolidarCompras, IDS_REFEICOES } from "@/lib/cardapio";
import { carregarCardapio, carregarItensDoCardapio, carregarReceitas } from "@/lib/cardapio-dados";
import { type EstadoAcao, mensagemErro } from "@/lib/erros";
import { revalidarAventura } from "@/lib/revalidar";

const UUID = /^[0-9a-f-]{36}$/i;

function txt(d: FormData, campo: string, max = 200) {
  return String(d.get(campo) ?? "")
    .trim()
    .slice(0, max);
}

function atualizar(eventId: string) {
  if (UUID.test(eventId)) revalidarAventura(eventId);
  else revalidatePath("/aventuras", "layout");
}

/** Cria ou edita uma receita do caderno. Os ingredientes vêm em JSON no campo "dados" e são conferidos aqui. */
export async function salvarReceita(_: EstadoAcao, d: FormData): Promise<EstadoAcao> {
  const { supabase, pessoa } = await exigirPermissao("cardapio", "editar");
  const id = txt(d, "id", 40);
  let bruto: unknown;
  try {
    bruto = JSON.parse(String(d.get("dados") ?? ""));
  } catch {
    return { erro: "Não consegui ler a receita. Tente de novo." };
  }
  const r = conferirReceita(bruto);
  if (typeof r === "string") return { erro: r };
  const { ingredientes, ...campos } = r;

  let receitaId = id;
  if (id) {
    if (!UUID.test(id)) return { erro: "Receita inválida." };
    const { data, error } = await supabase.from("recipes").update(campos).eq("id", id).select("id");
    if (error) return { erro: mensagemErro(error) };
    if (!data?.length) return { erro: "Receita não encontrada." };
    const apagar = await supabase.from("recipe_ingredients").delete().eq("recipe_id", id);
    if (apagar.error) return { erro: mensagemErro(apagar.error) };
  } else {
    const { data, error } = await supabase
      .from("recipes")
      .insert({ ...campos, created_by: pessoa.id })
      .select("id")
      .single();
    if (error) return { erro: mensagemErro(error) };
    receitaId = data.id;
  }
  const { error } = await supabase
    .from("recipe_ingredients")
    .insert(ingredientes.map((i, position) => ({ ...i, recipe_id: receitaId, position })));
  if (error) return { erro: `Receita salva, mas os ingredientes não: ${mensagemErro(error)}` };
  atualizar(txt(d, "evento", 40));
  return { ok: id ? "Receita atualizada." : "Receita adicionada ao caderno." };
}

export async function excluirReceita(_: EstadoAcao, d: FormData): Promise<EstadoAcao> {
  const { supabase } = await exigirPermissao("cardapio", "editar");
  const id = txt(d, "id", 40);
  if (!UUID.test(id)) return { erro: "Receita inválida." };
  const { data, error } = await supabase.from("recipes").delete().eq("id", id).select("id");
  if (error) return { erro: mensagemErro(error) };
  if (!data?.length) return { erro: "Só quem criou a receita ou quem tem permissão de excluir no Cardápio apaga." };
  atualizar(txt(d, "evento", 40));
  return { ok: "Receita apagada do caderno." };
}

/** Cria ou edita uma refeição de um dia: pessoas, quem cozinha, observação e receitas marcadas. */
export async function salvarRefeicao(_: EstadoAcao, d: FormData): Promise<EstadoAcao> {
  const { supabase } = await exigirPermissao("cardapio", "editar");
  const eventId = txt(d, "evento", 40);
  if (!UUID.test(eventId)) return { erro: "Aventura inválida." };
  const id = txt(d, "id", 40);
  const dia = Number(txt(d, "dia", 3));
  const refeicao = txt(d, "refeicao", 20);
  const pessoas = Number(txt(d, "pessoas", 4));
  if (!Number.isInteger(dia) || dia < 1 || dia > 60) return { erro: "Dia inválido." };
  if (!IDS_REFEICOES.includes(refeicao)) return { erro: "Escolha a refeição." };
  if (!Number.isInteger(pessoas) || pessoas < 1 || pessoas > 200)
    return { erro: "Para quantas pessoas? Use um número inteiro de 1 a 200." };
  const receitas = [...new Set(d.getAll("receita").map(String))].filter((r) => UUID.test(r)).slice(0, 40);
  const campos = {
    day_number: dia,
    meal: refeicao,
    people: pessoas,
    cooks: txt(d, "cozinheiros", 200) || null,
    notes: txt(d, "notas", 500) || null,
  };

  let refeicaoId = id;
  if (id) {
    if (!UUID.test(id)) return { erro: "Refeição inválida." };
    const { data, error } = await supabase
      .from("menu_meals")
      .update(campos)
      .eq("id", id)
      .eq("event_id", eventId)
      .select("id");
    if (error) return { erro: error.code === "23505" ? "Esse dia já tem essa refeição." : mensagemErro(error) };
    if (!data?.length) return { erro: "Refeição não encontrada." };
    const apagar = await supabase.from("menu_meal_recipes").delete().eq("meal_id", id);
    if (apagar.error) return { erro: mensagemErro(apagar.error) };
  } else {
    const { data, error } = await supabase
      .from("menu_meals")
      .insert({ ...campos, event_id: eventId })
      .select("id")
      .single();
    if (error)
      return {
        erro: error.code === "23505" ? "Esse dia já tem essa refeição. Edite a que existe." : mensagemErro(error),
      };
    refeicaoId = data.id;
  }
  if (receitas.length) {
    const { error } = await supabase
      .from("menu_meal_recipes")
      .insert(receitas.map((recipe_id) => ({ meal_id: refeicaoId, recipe_id })));
    if (error) return { erro: `Refeição salva, mas as receitas não: ${mensagemErro(error)}` };
  }
  atualizar(eventId);
  return { ok: id ? "Refeição atualizada." : "Refeição adicionada ao dia." };
}

export async function removerRefeicao(_: EstadoAcao, d: FormData): Promise<EstadoAcao> {
  const { supabase } = await exigirPermissao("cardapio", "editar");
  const eventId = txt(d, "evento", 40);
  const { data, error } = await supabase
    .from("menu_meals")
    .delete()
    .eq("id", txt(d, "id", 40))
    .eq("event_id", eventId)
    .select("id");
  if (error) return { erro: mensagemErro(error) };
  if (!data?.length) return { erro: "Refeição não encontrada." };
  atualizar(eventId);
  return { ok: "Refeição removida do cardápio." };
}

/**
 * Leva a soma dos ingredientes do cardápio para a lista de compras do Armazém.
 * Novos entram; os que já vieram do cardápio têm a quantidade atualizada (preço, categoria, comprado e
 * responsável continuam como o grupo deixou); os que saíram do cardápio saem da lista.
 */
export async function levarParaArmazem(_: EstadoAcao, d: FormData): Promise<EstadoAcao> {
  const { supabase, pessoa } = await exigirPermissao("cardapio", "editar");
  const eventId = txt(d, "evento", 40);
  if (!UUID.test(eventId)) return { erro: "Aventura inválida." };
  const [receitas, refeicoes, noArmazem] = await Promise.all([
    carregarReceitas(supabase),
    carregarCardapio(supabase, eventId),
    carregarItensDoCardapio(supabase, eventId),
  ]);
  const compras = consolidarCompras(refeicoes, new Map(receitas.map((r) => [r.id, r])));
  const dif = compararComArmazem(compras, noArmazem);
  const detalhe = (linhas: string[]) => linhas.join("\n").slice(0, 4000);

  if (dif.novos.length) {
    const { error } = await supabase.from("pantry_items").insert(
      dif.novos.map((c) => ({
        event_id: eventId,
        name: c.name,
        category: c.category,
        unit: c.unit,
        quantity: c.quantity,
        is_alcoholic: c.is_alcoholic,
        menu_key: c.key,
        menu_detail: detalhe(c.detalhe),
        created_by: pessoa.id,
      })),
    );
    if (error) return { erro: mensagemErro(error) };
  }
  const porChave = new Map(noArmazem.map((i) => [i.menu_key, i.id]));
  for (const c of [...dif.mudam.map((m) => m.item), ...dif.iguais]) {
    const { error } = await supabase
      .from("pantry_items")
      .update({ quantity: c.quantity, unit: c.unit, menu_detail: detalhe(c.detalhe) })
      .eq("id", porChave.get(c.key)!);
    if (error) return { erro: mensagemErro(error) };
  }
  let removidos = 0;
  if (dif.removidos.length) {
    const { data, error } = await supabase
      .from("pantry_items")
      .delete()
      .in(
        "id",
        dif.removidos.map((r) => r.id),
      )
      .select("id");
    if (error) return { erro: mensagemErro(error) };
    removidos = data?.length ?? 0;
  }
  atualizar(eventId);
  if (!dif.novos.length && !dif.mudam.length && !removidos)
    return { ok: "A lista de compras já estava em dia com o cardápio." };
  const partes = [
    dif.novos.length && `${dif.novos.length} ${dif.novos.length === 1 ? "item novo" : "itens novos"}`,
    dif.mudam.length && `${dif.mudam.length} com quantidade atualizada`,
    removidos && `${removidos} ${removidos === 1 ? "removido" : "removidos"}`,
  ].filter(Boolean);
  return { ok: `Lista de compras atualizada: ${partes.join(", ")}.` };
}
