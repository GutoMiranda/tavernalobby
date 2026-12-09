import { NextResponse } from "next/server";

import { avisarLendariasNovas } from "@/lib/discord/avisos";
import { resumoSeVencido } from "@/lib/discord/resumo-envio";
import { createAdminClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

/**
 * Agendamento diário da Vercel (vercel.json → crons). A Vercel manda
 * "Authorization: Bearer <CRON_SECRET>"; sem o segredo certo, nada acontece.
 */
export async function GET(request: Request) {
  const segredo = process.env.CRON_SECRET;
  if (!segredo || request.headers.get("authorization") !== `Bearer ${segredo}`) {
    return NextResponse.json({ erro: "não autorizado" }, { status: 401 });
  }
  if (!process.env.DISCORD_WEBHOOK_URL) return NextResponse.json({ resumo: "sem_webhook" });
  const admin = createAdminClient();
  if (!admin) return NextResponse.json({ resumo: "sem_chave_secreta" });
  // Lendárias que ninguém viu ainda (ganhas por ação de outra pessoa, por exemplo).
  await avisarLendariasNovas(admin);
  try {
    return NextResponse.json({ resumo: await resumoSeVencido(admin) });
  } catch (e) {
    console.error(`[discord] resumo agendado falhou: ${e instanceof Error ? e.message : String(e)}`);
    return NextResponse.json({ resumo: "falhou" }, { status: 500 });
  }
}
