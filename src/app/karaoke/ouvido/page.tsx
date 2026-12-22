import type { Metadata } from "next";

import { OuvidoRobo } from "@/components/karaoke/ouvido-robo";
import { exigirMembro } from "@/lib/auth";
import type { Noite } from "@/lib/karaoke/regras";

export const metadata: Metadata = { title: "Ouvido do robô" };
export const dynamic = "force-dynamic";

/** Um celular perto do cantor vira o ouvido do robô. É a única página do site com o microfone liberado. */
export default async function OuvidoPage() {
  const { supabase } = await exigirMembro();
  const { data, error } = await supabase.rpc("karaoke_estado");
  if (error) console.error(`[karaoke] ouvido: ${error.code} ${error.message}`);
  return <OuvidoRobo noiteInicial={(data as Noite | null) ?? null} />;
}
