import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";

import { chaveDaBusca, idDoYoutube, type Musica, ordenarVersoes, segundosDaDuracao, semEntidades, tipoDaVersao } from "./regras";

const API = "https://www.googleapis.com/youtube/v3";
const TRINTA_DIAS = 30 * 86_400_000;
const MOSTRAR = 12;

export type ResultadoBusca = { musicas: Musica[]; aviso?: string };

const SEM_CHAVE = "A busca por nome ainda não foi ligada. Por enquanto, cole o link do YouTube.";
const SEM_COTA = "As buscas grátis de hoje acabaram. Cole o link do YouTube ou escolha uma das mais cantadas.";
const FORA_DO_YOUTUBE = "Esse vídeo não pode tocar fora do YouTube. Tente outra versão.";

type Snippet = { title: string; channelTitle: string };
type Video = { id: string; snippet: Snippet; contentDetails?: { duration?: string }; status?: { embeddable?: boolean } };

async function consultar<T>(caminho: string, parametros: Record<string, string>, chave: string) {
  const url = `${API}/${caminho}?${new URLSearchParams({ ...parametros, key: chave })}`;
  const r = await fetch(url, { cache: "no-store", signal: AbortSignal.timeout(8000) });
  if (r.ok) return { dados: (await r.json()) as T };
  // Nunca registrar a URL: ela leva a chave.
  console.error(`[karaoke] YouTube ${caminho} respondeu ${r.status}`);
  return { erro: r.status };
}

async function detalhes(ids: string[], chave: string): Promise<Musica[] | null> {
  const r = await consultar<{ items?: Video[] }>("videos", { part: "snippet,contentDetails,status", id: ids.join(",") }, chave);
  if (!r.dados) return null;
  return (r.dados.items ?? [])
    .filter((v) => v.status?.embeddable !== false)
    .map((v) => ({
      video_id: v.id,
      titulo: semEntidades(v.snippet.title),
      canal_video: semEntidades(v.snippet.channelTitle),
      duracao: segundosDaDuracao(v.contentDetails?.duration),
    }));
}

/** Título de um link colado. Com a chave, traz também a duração; sem ela, usa o oEmbed público do YouTube. */
async function porLink(id: string, chave: string | undefined): Promise<ResultadoBusca> {
  if (chave) {
    const lista = await detalhes([id], chave);
    if (lista) return lista.length ? { musicas: lista } : { musicas: [], aviso: FORA_DO_YOUTUBE };
  }
  const alvo = encodeURIComponent(`https://www.youtube.com/watch?v=${id}`);
  const r = await fetch(`https://www.youtube.com/oembed?format=json&url=${alvo}`, {
    cache: "no-store",
    signal: AbortSignal.timeout(8000),
  });
  if (r.status === 401 || r.status === 403) return { musicas: [], aviso: FORA_DO_YOUTUBE };
  if (!r.ok) return { musicas: [], aviso: "Não achei esse vídeo no YouTube. Confira o link." };
  const d = (await r.json()) as { title?: string; author_name?: string };
  return {
    musicas: [{ video_id: id, titulo: d.title || "Música do YouTube", canal_video: d.author_name ?? null, duracao: null }],
  };
}

/** Busca por nome (sempre versões de karaokê que tocam fora do YouTube) ou por link colado. */
export async function buscarMusicas(texto: string, admin: SupabaseClient | null): Promise<ResultadoBusca> {
  const chave = process.env.YOUTUBE_API_KEY;
  const id = idDoYoutube(texto);
  if (id) return porLink(id, chave);

  const busca = chaveDaBusca(texto);
  if (busca.length < 2) return { musicas: [], aviso: "Escreva pelo menos 2 letras." };

  if (admin) {
    const { data } = await admin
      .from("karaoke_searches")
      .select("results")
      .eq("query", busca)
      .gt("fetched_at", new Date(Date.now() - TRINTA_DIAS).toISOString())
      .maybeSingle<{ results: Musica[] }>();
    if (data) return { musicas: ordenarVersoes(data.results, busca).slice(0, MOSTRAR) };
  }
  if (!chave) return { musicas: [], aviso: SEM_CHAVE };

  const r = await consultar<{ items?: { id: { videoId?: string } }[] }>(
    "search",
    {
      part: "id",
      type: "video",
      videoEmbeddable: "true",
      videoSyndicated: "true",
      maxResults: "25",
      relevanceLanguage: "pt",
      regionCode: "BR",
      q: tipoDaVersao(busca) ? busca : `${busca} karaoke`,
    },
    chave,
  );
  if (!r.dados) {
    return { musicas: [], aviso: r.erro === 403 || r.erro === 429 ? SEM_COTA : "O YouTube não respondeu. Tente de novo." };
  }
  const ids = (r.dados.items ?? []).map((i) => i.id.videoId).filter((v): v is string => !!v);
  if (!ids.length) return { musicas: [], aviso: "Nada encontrado. Tente o nome da música com o do artista." };
  const musicas = await detalhes(ids, chave);
  if (!musicas) return { musicas: [], aviso: "O YouTube não respondeu. Tente de novo." };
  if (admin && musicas.length) {
    await admin
      .from("karaoke_searches")
      .upsert({ query: busca, results: musicas, fetched_at: new Date().toISOString() });
  }
  return { musicas: ordenarVersoes(musicas, busca).slice(0, MOSTRAR) };
}

/** Versões que alguém do grupo já achou e que combinam com o que está sendo digitado. Não gasta a cota do YouTube. */
export async function jaEncontradas(texto: string, admin: SupabaseClient): Promise<Musica[]> {
  // Só letras, números e espaços: "%" e "_" têm significado próprio no ilike.
  const busca = chaveDaBusca(texto).replace(/[^a-z0-9 ]/g, " ").trim();
  if (busca.length < 3) return [];
  const { data } = await admin
    .from("karaoke_searches")
    .select("results")
    .ilike("query", `%${busca.replace(/ +/g, "%")}%`)
    .gt("fetched_at", new Date(Date.now() - TRINTA_DIAS).toISOString())
    .order("fetched_at", { ascending: false })
    .limit(3)
    .returns<{ results: Musica[] }[]>();
  const unicas = new Map((data ?? []).flatMap((d) => d.results).map((m) => [m.video_id, m]));
  return ordenarVersoes([...unicas.values()], busca).slice(0, 3);
}
