import type { Metadata } from "next";

import { PainelKaraoke, type PessoaCantora } from "@/components/karaoke/painel-karaoke";
import { exigirMembro } from "@/lib/auth";
import { codigoValido, type Musica, type Noite } from "@/lib/karaoke/regras";
import { carregarMembros } from "@/lib/membros-dados";

export const metadata: Metadata = { title: "Karaokê" };
export const dynamic = "force-dynamic";

/** Controle do karaokê no celular: liberar a TV, pedir músicas e cuidar da fila. */
export default async function KaraokePage({ searchParams }: { searchParams: Promise<{ tv?: string }> }) {
  const { supabase, pessoa } = await exigirMembro();
  const { tv } = await searchParams;
  const [membros, { data: familia }, { data: noite, error }, { data: cantadas }] = await Promise.all([
    carregarMembros(supabase),
    supabase
      .from("people")
      .select("id, name, avatar, avatar_color")
      .eq("household_id", pessoa.household_id)
      .eq("status", "approved")
      .is("user_id", null)
      .order("name")
      .returns<{ id: string; name: string; avatar: string | null; avatar_color: string | null }[]>(),
    supabase.rpc("karaoke_estado"),
    supabase.rpc("karaoke_mais_cantadas"),
  ]);
  if (error) console.error(`[karaoke] estado: ${error.code} ${error.message}`);

  // Ordem de quem costuma cantar: eu, minha família e o resto do grupo.
  const pessoas: PessoaCantora[] = [
    ...membros.filter((m) => m.id === pessoa.id),
    ...(familia ?? []).map((f) => ({ ...f, foto: null })),
    ...membros.filter((m) => m.id !== pessoa.id),
  ].map((p) => ({ id: p.id, nome: p.name, avatar: p.avatar, cor: p.avatar_color, foto: p.foto }));

  return (
    <PainelKaraoke
      euId={pessoa.id}
      mestre={pessoa.is_admin}
      pessoas={pessoas}
      noiteInicial={(noite as Noite | null) ?? null}
      maisCantadas={(cantadas as Musica[] | null) ?? []}
      codigoTv={codigoValido(tv)}
      indisponivel={!!error}
    />
  );
}
