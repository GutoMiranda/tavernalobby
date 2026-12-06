import "server-only";

import { enviarEmail } from "./email";
import {
  emailDoPedido,
  listaDeEmails,
  mensagemDiscordDoPedido,
  webhookDiscordValido,
  type PedidoEntrada,
} from "./aviso-entrada";
import { createAdminClient } from "./supabase/admin";

/** Marca na conta de login que o aviso já saiu (app_metadata: só o servidor pode mudar). */
export const MARCA_AVISO = "pedido_entrada_avisado_em";

async function enviarDiscord(p: PedidoEntrada, site: string): Promise<boolean> {
  const url = process.env.DISCORD_WEBHOOK_URL?.trim();
  if (!url) return false;
  if (!webhookDiscordValido(url)) {
    console.error("[aviso-entrada] DISCORD_WEBHOOK_URL não parece um webhook do Discord.");
    return false;
  }
  try {
    const r = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(mensagemDiscordDoPedido(p, site)),
      signal: AbortSignal.timeout(8000),
    });
    if (!r.ok) console.error(`[aviso-entrada] Discord respondeu ${r.status}.`);
    return r.ok;
  } catch (e) {
    console.error(`[aviso-entrada] Discord falhou: ${e instanceof Error ? e.message : String(e)}`);
    return false;
  }
}

/**
 * Avisa os admins por e-mail e no Discord que alguém pediu para entrar. Nunca lança erro:
 * qualquer falha só vai para o log, e o pedido de entrada segue normalmente.
 */
export async function avisarPedidoDeEntrada(userId: string, p: PedidoEntrada): Promise<void> {
  try {
    const admin = createAdminClient();
    if (!admin) {
      console.error("[aviso-entrada] sem SUPABASE_SERVICE_ROLE_KEY: aviso não enviado.");
      return;
    }
    // Marca antes de enviar: se dois logins chegarem juntos, no máximo um aviso repetido.
    const { data: conta } = await admin.auth.admin.getUserById(userId);
    if (conta.user?.app_metadata?.[MARCA_AVISO]) return;
    const { error } = await admin.auth.admin.updateUserById(userId, {
      app_metadata: { [MARCA_AVISO]: new Date().toISOString() },
    });
    if (error) {
      console.error(`[aviso-entrada] não deu para marcar o aviso: ${error.message}`);
      return;
    }

    const site = (process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000").replace(/\/+$/, "");
    const para = listaDeEmails(process.env.AVISO_ENTRADA_EMAILS || process.env.ADMIN_EMAIL);
    const { assunto, texto } = emailDoPedido(p, site);
    const [email, discord] = await Promise.all([enviarEmail(para, assunto, texto), enviarDiscord(p, site)]);
    console.info(`[aviso-entrada] e-mail: ${email ? "enviado" : "não enviado"}; Discord: ${discord ? "enviado" : "não enviado"}.`);
  } catch (e) {
    console.error(`[aviso-entrada] falhou: ${e instanceof Error ? e.message : String(e)}`);
  }
}
