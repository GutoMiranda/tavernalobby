"use server";

import { revalidatePath } from "next/cache";

import { exigirAdmin } from "@/lib/auth";
import { enviarParaDiscord, siteDosAvisos, webhookConfigurado } from "@/lib/discord/enviar";
import { msgTeste } from "@/lib/discord/mensagens";
import { enviarResumoAgora } from "@/lib/discord/resumo-envio";
import { INTERVALOS_RESUMO, tiposValidos } from "@/lib/discord/tipos";
import { type EstadoAcao, mensagemErro } from "@/lib/erros";
import { createAdminClient } from "@/lib/supabase/admin";

const SEM_WEBHOOK = "Falta a DISCORD_WEBHOOK_URL na Vercel (ou no .env.local). Veja docs/setup.md, seção 8.";

export async function salvarConfigDiscord(_: EstadoAcao, d: FormData): Promise<EstadoAcao> {
  const { supabase, pessoa } = await exigirAdmin();
  const intervalo = Number(d.get("intervalo"));
  if (!(INTERVALOS_RESUMO as readonly number[]).includes(intervalo)) return { erro: "Escolha o intervalo do resumo." };
  const { error, count } = await supabase
    .from("discord_config")
    .update(
      {
        enabled_kinds: tiposValidos(d.getAll("tipo")),
        summary_every_days: intervalo,
        updated_at: new Date().toISOString(),
        updated_by: pessoa.id,
      },
      { count: "exact" },
    )
    .eq("id", true);
  if (error) return { erro: mensagemErro(error) };
  if (!count) return { erro: "Configuração não encontrada. A migração 26 já foi aplicada?" };
  revalidatePath("/mestre/discord");
  return { ok: "Avisos salvos." };
}

export async function enviarTesteDiscord(): Promise<EstadoAcao> {
  await exigirAdmin();
  if (!webhookConfigurado()) return { erro: SEM_WEBHOOK };
  return (await enviarParaDiscord(msgTeste(siteDosAvisos())))
    ? { ok: "Mensagem de teste enviada. Confira o canal!" }
    : { erro: "O Discord não aceitou a mensagem. Confira a URL do webhook." };
}

export async function enviarResumoDiscord(): Promise<EstadoAcao> {
  await exigirAdmin();
  if (!webhookConfigurado()) return { erro: SEM_WEBHOOK };
  const admin = createAdminClient();
  if (!admin) return { erro: "Falta a chave secreta do Supabase no servidor (SUPABASE_SERVICE_ROLE_KEY)." };
  try {
    const ok = await enviarResumoAgora(admin);
    revalidatePath("/mestre/discord");
    return ok
      ? { ok: "Resumo enviado. Confira o canal!" }
      : { erro: "O Discord não aceitou o resumo. Veja o log da Vercel." };
  } catch (e) {
    console.error(`[discord] resumo manual falhou: ${e instanceof Error ? e.message : String(e)}`);
    return { erro: "Não foi possível montar o resumo. A migração 26 já foi aplicada?" };
  }
}
