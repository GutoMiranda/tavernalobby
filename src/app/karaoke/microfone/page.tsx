import type { Metadata } from "next";

import { MicrofoneCelular } from "@/components/karaoke/microfone-celular";
import { exigirMembro } from "@/lib/auth";
import type { Noite } from "@/lib/karaoke/regras";

export const metadata: Metadata = { title: "Celular de microfone" };
export const dynamic = "force-dynamic";

/** O celular no lugar do microfone. O microfone só é liberado nas páginas do karaokê. */
export default async function MicrofonePage() {
  const { supabase, pessoa } = await exigirMembro();
  const { data, error } = await supabase.rpc("karaoke_estado");
  if (error) console.error(`[karaoke] microfone: ${error.code} ${error.message}`);
  return <MicrofoneCelular noiteInicial={(data as Noite | null) ?? null} nome={pessoa.name} />;
}
