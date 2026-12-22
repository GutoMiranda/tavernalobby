import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import { createHash, randomBytes, randomInt } from "node:crypto";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";

import { ALFABETO_CODIGO, type Cantor, type EstadoTv } from "@/lib/karaoke/regras";
import { urlsDasFotos } from "@/lib/membros-dados";
import { createAdminClient } from "@/lib/supabase/admin";

/** Passe da noite: aleatório, só no cookie da TV (o JavaScript da página não lê) e só vale para o palco. */
const COOKIE = "taverna_tv";
const DOZE_HORAS = 12 * 60 * 60;

const resumo = (passe: string) => createHash("sha256").update(passe).digest("hex");

export const INDISPONIVEL = () =>
  NextResponse.json({ erro: "O palco está indisponível agora. Tente de novo em instantes." }, { status: 503 });

/** Troca os caminhos das fotos por endereços temporários e nunca manda o caminho para a TV. */
async function comFotos(admin: SupabaseClient, estado: EstadoTv): Promise<EstadoTv> {
  if (!("noite" in estado)) return estado;
  const { atual, fila, cantadas } = estado.noite;
  const cantores: Cantor[] = [...(atual ? [atual] : []), ...fila, ...cantadas].flatMap((p) => p.cantores);
  const caminhos = cantores.map((c) => c.foto).filter((f): f is string => !!f);
  const urls = caminhos.length ? await urlsDasFotos(admin, caminhos).catch(() => new Map<string, string>()) : new Map();
  for (const c of cantores) c.foto = c.foto ? (urls.get(c.foto) ?? null) : null;
  return estado;
}

export async function criarPasse() {
  const admin = createAdminClient();
  if (!admin) return null;
  const passe = randomBytes(32).toString("hex");
  const codigo = Array.from({ length: 6 }, () => ALFABETO_CODIGO[randomInt(ALFABETO_CODIGO.length)]).join("");
  const { error } = await admin.rpc("karaoke_tv_criar", { p_code: codigo, p_token_hash: resumo(passe) });
  if (error) {
    console.error(`[karaoke] criar passe: ${error.code} ${error.message}`);
    return null;
  }
  (await cookies()).set(COOKIE, passe, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/api/tv",
    maxAge: DOZE_HORAS,
  });
  return { fase: "aguardando", codigo, restante: 600 } satisfies EstadoTv;
}

export async function lerEstado(evento?: { nome: string; pedido: string }): Promise<EstadoTv | null> {
  const passe = (await cookies()).get(COOKIE)?.value;
  if (!passe) return { fase: "sem_passe" };
  const admin = createAdminClient();
  if (!admin) return null;
  const p_token_hash = resumo(passe);
  const { data, error } = evento
    ? await admin.rpc("karaoke_tv_evento", { p_token_hash, p_evento: evento.nome, p_entry: evento.pedido })
    : await admin.rpc("karaoke_tv_estado", { p_token_hash });
  if (error) {
    console.error(`[karaoke] estado da TV: ${error.code} ${error.message}`);
    return null;
  }
  return comFotos(admin, data as EstadoTv);
}
