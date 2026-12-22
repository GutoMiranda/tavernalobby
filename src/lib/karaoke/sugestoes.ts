import "server-only";

import { type NomeSugerido, nomesSugeridos } from "./regras";

type Faixa = { title?: string; title_short?: string; artist?: { name?: string } };

/**
 * Nomes de músicas enquanto a pessoa digita, pelo catálogo público do Deezer (grátis e sem chave). Só o texto
 * digitado sai do site. Se o serviço falhar, fica sem sugestão e a busca normal continua.
 */
export async function sugerirNomes(texto: string): Promise<NomeSugerido[]> {
  try {
    const r = await fetch(`https://api.deezer.com/search?${new URLSearchParams({ q: texto, limit: "25" })}`, {
      next: { revalidate: 86_400 },
      signal: AbortSignal.timeout(2500),
    });
    if (!r.ok) return [];
    const { data } = (await r.json()) as { data?: Faixa[] };
    return nomesSugeridos(
      (data ?? []).map((f) => ({ titulo: f.title_short || f.title || "", artista: f.artist?.name ?? "" })),
      texto,
    );
  } catch {
    return [];
  }
}
