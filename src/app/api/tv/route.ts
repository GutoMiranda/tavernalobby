import { NextResponse } from "next/server";

import { criarPasse, INDISPONIVEL, lerEstado } from "@/lib/karaoke/tv";

export const dynamic = "force-dynamic";

/** O que a TV mostra agora (sem login: vale o passe do cookie). */
export async function GET() {
  const estado = await lerEstado();
  return estado ? NextResponse.json(estado) : INDISPONIVEL();
}

/** Abre a porta: cria o passe e o código que um membro libera pelo celular. */
export async function POST() {
  const estado = await criarPasse();
  return estado ? NextResponse.json(estado) : INDISPONIVEL();
}
