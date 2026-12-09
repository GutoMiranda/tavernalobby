import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";

import type { ChaveProgresso } from "./catalogo";
import { type Desbloqueio, montarSalao, type Salao } from "./salao";

/** Carrega o Salão de Troféus da pessoa logada (confere antes as conquistas que dependem só do tempo). */
export async function carregarSalao(
  supabase: SupabaseClient,
  pessoaId: string,
  { conferir = true }: { conferir?: boolean } = {},
): Promise<Salao> {
  if (conferir)
    await supabase.rpc("avaliar_minhas_conquistas").then(
      () => undefined,
      () => undefined,
    );
  const [{ data: ganhas }, { data: progresso }] = await Promise.all([
    supabase
      .from("person_achievements")
      .select("achievement_id, unlocked_at")
      .eq("person_id", pessoaId)
      .returns<Desbloqueio[]>(),
    supabase.rpc("progresso_minhas_conquistas"),
  ]);
  const mapa: Partial<Record<ChaveProgresso, number>> = {};
  for (const l of (progresso ?? []) as { chave: ChaveProgresso; valor: number }[]) mapa[l.chave] = l.valor;
  return montarSalao(ganhas ?? [], mapa);
}
