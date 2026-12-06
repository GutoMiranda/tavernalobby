import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import { after } from "next/server";

import { createAdminClient } from "../supabase/admin";
import { type MensagemDiscord, webhookDiscordValido } from "./formato";
import { IDS_AVISO_DISCORD, type TipoAvisoDiscord, tiposValidos } from "./tipos";

export type ConfigDiscord = {
  enabled_kinds: TipoAvisoDiscord[];
  summary_every_days: number;
  summary_last_sent_at: string | null;
};

export function siteDosAvisos(): string {
  return (process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000").replace(/\/+$/, "");
}

export function webhookConfigurado(): boolean {
  return webhookDiscordValido(process.env.DISCORD_WEBHOOK_URL);
}

/** Manda a mensagem para o webhook do Discord. Nunca lança erro: só registra no log. */
export async function enviarParaDiscord(msg: MensagemDiscord): Promise<boolean> {
  const url = process.env.DISCORD_WEBHOOK_URL?.trim();
  if (!url) return false;
  if (!webhookDiscordValido(url)) {
    console.error("[discord] DISCORD_WEBHOOK_URL não parece um webhook do Discord.");
    return false;
  }
  try {
    const r = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(msg),
      signal: AbortSignal.timeout(8000),
    });
    if (!r.ok) console.error(`[discord] respondeu ${r.status}: ${(await r.text().catch(() => "")).slice(0, 200)}`);
    return r.ok;
  } catch (e) {
    console.error(`[discord] falhou: ${e instanceof Error ? e.message : String(e)}`);
    return false;
  }
}

/** Configuração salva no Salão do Mestre (sem a migração aplicada, vale o padrão: tudo ligado, resumo semanal). */
export async function lerConfigDiscord(admin: SupabaseClient): Promise<ConfigDiscord> {
  const { data } = await admin
    .from("discord_config")
    .select("enabled_kinds, summary_every_days, summary_last_sent_at")
    .maybeSingle<{ enabled_kinds: string[]; summary_every_days: number; summary_last_sent_at: string | null }>();
  if (!data) return { enabled_kinds: IDS_AVISO_DISCORD, summary_every_days: 7, summary_last_sent_at: null };
  return { ...data, enabled_kinds: tiposValidos(data.enabled_kinds ?? []) };
}

/**
 * Registra a chave do aviso; devolve false se ela já existia (aviso já enviado).
 * Sem a tabela (migração não aplicada), deixa passar.
 */
async function marcarEnvio(admin: SupabaseClient, chave: string): Promise<boolean> {
  const { error } = await admin.from("discord_sent").insert({ key: chave.slice(0, 300) });
  if (!error) return true;
  if (error.code === "23505") return false;
  console.error(`[discord] não deu para registrar o aviso: ${error.message}`);
  return true;
}

/**
 * Avisa no Discord se o tipo estiver ligado. `montar` busca os dados com a chave secreta e devolve
 * a mensagem (ou null para não enviar). `chave` evita repetir o mesmo acontecimento.
 * Nunca lança erro.
 */
export async function avisarNoDiscord(
  tipo: TipoAvisoDiscord,
  montar: (admin: SupabaseClient, site: string) => Promise<MensagemDiscord | MensagemDiscord[] | null>,
  chave?: string,
): Promise<void> {
  try {
    if (!process.env.DISCORD_WEBHOOK_URL) return;
    const admin = createAdminClient();
    if (!admin) return;
    const cfg = await lerConfigDiscord(admin);
    if (!cfg.enabled_kinds.includes(tipo)) return;
    if (chave && !(await marcarEnvio(admin, chave))) return;
    const msg = await montar(admin, siteDosAvisos());
    for (const m of [msg ?? []].flat()) await enviarParaDiscord(m);
  } catch (e) {
    console.error(`[discord] aviso "${tipo}" falhou: ${e instanceof Error ? e.message : String(e)}`);
  }
}

/** Agenda o aviso para depois da resposta (não atrasa nem quebra a ação de quem usou o site). */
export function avisarDepois(...args: Parameters<typeof avisarNoDiscord>): void {
  try {
    after(() => avisarNoDiscord(...args));
  } catch (e) {
    console.error(`[discord] não agendado: ${e instanceof Error ? e.message : String(e)}`);
  }
}

/** Para o Salão: tipo ligado? (usado pelo pedido de entrada, que tem fluxo próprio). */
export async function tipoLigado(admin: SupabaseClient, tipo: TipoAvisoDiscord): Promise<boolean> {
  return (await lerConfigDiscord(admin)).enabled_kinds.includes(tipo);
}
