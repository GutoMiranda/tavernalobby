import { after, NextResponse } from "next/server";

import { caminhoSeguro } from "@/lib/auth";
import { deveAvisarPedido } from "@/lib/aviso-entrada";
import { avisarPedidoDeEntrada, MARCA_AVISO } from "@/lib/aviso-entrada-envio";
import { createClient } from "@/lib/supabase/server";

/** Volta do Google ou do link mágico: troca o código pela sessão. */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  const depois = caminhoSeguro(url.searchParams.get("depois"));

  if (code) {
    const supabase = await createClient();
    const { data, error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) {
      await agendarAvisoDePedido(supabase, data.user, depois);
      return NextResponse.redirect(new URL(depois, url.origin));
    }
  }
  return NextResponse.redirect(new URL("/entrar?erro=1", url.origin));
}

/** Primeiro login de quem ainda não foi aprovado: avisa os admins depois de responder (não atrasa nem quebra o login). */
async function agendarAvisoDePedido(
  supabase: Awaited<ReturnType<typeof createClient>>,
  user: { id: string; email?: string | null; app_metadata?: Record<string, unknown> } | null,
  depois: string,
) {
  if (!user) return;
  try {
    const jaAvisado = !!user.app_metadata?.[MARCA_AVISO];
    if (jaAvisado) return;
    const { data: pessoa } = await supabase
      .from("people")
      .select("name, email, status")
      .eq("user_id", user.id)
      .maybeSingle<{ name: string; email: string | null; status: string }>();
    if (!deveAvisarPedido({ status: pessoa?.status, jaAvisado, destino: depois })) return;
    const pedido = { nome: pessoa!.name, email: pessoa!.email ?? user.email ?? null, quando: new Date() };
    after(() => avisarPedidoDeEntrada(user.id, pedido));
  } catch (e) {
    console.error(`[aviso-entrada] não agendado: ${e instanceof Error ? e.message : String(e)}`);
  }
}
