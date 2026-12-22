import { NextResponse } from "next/server";

import { getSessao } from "@/lib/auth";
import { buscarMusicas } from "@/lib/karaoke/youtube";
import { createAdminClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

/** Busca de músicas para membros aprovados (a chave do YouTube fica só no servidor). */
export async function GET(request: Request) {
  const sessao = await getSessao();
  if (sessao?.pessoa?.status !== "approved") {
    return NextResponse.json({ erro: "Entre no site para buscar músicas." }, { status: 401 });
  }
  const texto = (new URL(request.url).searchParams.get("q") ?? "").slice(0, 300);
  try {
    return NextResponse.json(await buscarMusicas(texto, createAdminClient()));
  } catch (e) {
    console.error(`[karaoke] busca falhou: ${e instanceof Error ? e.name : "erro"}`);
    return NextResponse.json({ musicas: [], aviso: "O YouTube não respondeu. Tente de novo." });
  }
}
