import { NextResponse } from "next/server";

import { INDISPONIVEL, lerEstado } from "@/lib/karaoke/tv";

export const dynamic = "force-dynamic";

const EVENTOS = ["comecar", "terminou", "problema", "seguir"];
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Avisos da TV: OK no controle, fim do vídeo, vídeo que não toca ou seguir depois da nota. */
export async function POST(request: Request) {
  const corpo = (await request.json().catch(() => null)) as { evento?: unknown; pedido?: unknown } | null;
  const nome = String(corpo?.evento ?? "");
  const pedido = String(corpo?.pedido ?? "");
  if (!EVENTOS.includes(nome) || !UUID.test(pedido)) {
    return NextResponse.json({ erro: "Aviso inválido." }, { status: 400 });
  }
  const estado = await lerEstado({ nome, pedido });
  return estado ? NextResponse.json(estado) : INDISPONIVEL();
}
