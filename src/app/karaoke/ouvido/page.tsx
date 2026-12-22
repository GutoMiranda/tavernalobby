import type { Metadata } from "next";

import { OuvidoRobo } from "@/components/karaoke/ouvido-robo";
import { exigirMembro } from "@/lib/auth";
import type { Noite } from "@/lib/karaoke/regras";

export const metadata: Metadata = { title: "Ouvido do bardo" };
export const dynamic = "force-dynamic";

/** Um celular perto do cantor vira o ouvido do bardo. O microfone só é liberado nas páginas do karaokê. */
export default async function OuvidoPage() {
  const { supabase } = await exigirMembro();
  const { data, error } = await supabase.rpc("karaoke_estado");
  if (error) console.error(`[karaoke] ouvido: ${error.code} ${error.message}`);
  return <OuvidoRobo noiteInicial={(data as Noite | null) ?? null} />;
}
