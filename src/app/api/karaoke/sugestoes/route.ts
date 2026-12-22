import { NextResponse } from "next/server";

import { getSessao } from "@/lib/auth";
import { chaveDaBusca } from "@/lib/karaoke/regras";
import { sugerirNomes } from "@/lib/karaoke/sugestoes";
import { jaEncontradas } from "@/lib/karaoke/youtube";
import { createAdminClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

/** Opções enquanto a pessoa digita. Não gasta a cota de buscas do YouTube. */
export async function GET(request: Request) {
  const sessao = await getSessao();
  if (sessao?.pessoa?.status !== "approved") {
    return NextResponse.json({ erro: "Entre no site para buscar músicas." }, { status: 401 });
  }
  const texto = (new URL(request.url).searchParams.get("q") ?? "").trim().slice(0, 100);
  const busca = chaveDaBusca(texto);
  if (busca.length < 2) return NextResponse.json({ nomes: [], musicas: [] });
  const admin = createAdminClient();
  const [nomes, musicas] = await Promise.all([
    sugerirNomes(texto),
    admin ? jaEncontradas(busca, admin).catch(() => []) : [],
  ]);
  return NextResponse.json({ nomes, musicas });
}
