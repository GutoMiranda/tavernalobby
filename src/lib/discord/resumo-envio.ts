import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";

import { formatarDia, hojeEmSaoPaulo } from "../format";
import { resumoDaTaverna } from "./dados";
import { enviarParaDiscord, lerConfigDiscord, siteDosAvisos } from "./enviar";
import { msgResumo } from "./resumo";
import { resumoVencido } from "./tipos";

/** Monta e manda o resumo agora; grava a hora do envio. */
export async function enviarResumoAgora(admin: SupabaseClient): Promise<boolean> {
  const hoje = hojeEmSaoPaulo();
  const msg = msgResumo(siteDosAvisos(), await resumoDaTaverna(admin, hoje), formatarDia(hoje));
  const ok = await enviarParaDiscord(msg);
  if (ok) {
    const { error } = await admin
      .from("discord_config")
      .update({ summary_last_sent_at: new Date().toISOString() })
      .eq("id", true);
    if (error) console.error(`[discord] resumo enviado, mas a data não foi gravada: ${error.message}`);
  }
  return ok;
}

/** Chamado pelo agendamento diário: manda o resumo só se já passou o intervalo escolhido. */
export async function resumoSeVencido(admin: SupabaseClient): Promise<"enviado" | "nao_vencido" | "falhou"> {
  const cfg = await lerConfigDiscord(admin);
  if (!resumoVencido(cfg.summary_every_days, cfg.summary_last_sent_at)) return "nao_vencido";
  return (await enviarResumoAgora(admin)) ? "enviado" : "falhou";
}
