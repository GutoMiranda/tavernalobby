/**
 * Estalagem repetida: compara o link do anúncio (normalizado) e o nome com as já cadastradas na aventura.
 * Funções puras (sem rede), para serem testadas.
 */

/** Parâmetros que mudam de uma busca para outra sem mudar o anúncio: datas, hóspedes e rastreio. */
const IGNORAR =
  /^(utm_.*|fbclid|gclid|gbraid|wbraid|msclkid|mc_[a-z]+|ref|ref_src|source.*|igshid|label|aid|sid|srpvid|srepoch|ucfs|dest_.*|nflt|all_sr_blocks|atlas_src|highlighted_blocks|hpos|hapos|sr_.*|room\d*|no_rooms|group_.*|checkin|checkout|check_in|check_out|adults|children|infants|pets|guests|hospedes|start_?date|end_?date|date_?from|date_?to|federated_search_id|search_mode|category_tag|photo_id|previous_page_section_name|locale|currency|lang)$/i;

function lerUrl(link: string): URL | null {
  try {
    const u = new URL(link.trim().replace(/&amp;/gi, "&"));
    return /^https?:$/.test(u.protocol) ? u : null;
  } catch {
    return null;
  }
}

/**
 * Chave do anúncio: o mesmo lugar dá a mesma chave, com outras datas, hóspedes, idioma, rastreio,
 * "www."/"m." ou domínio do país (airbnb.com x airbnb.com.br). Link inválido ou vazio: null.
 */
export function chaveDoAnuncio(link: string | null | undefined): string | null {
  if (!link) return null;
  const url = lerUrl(link);
  if (!url) return null;
  const host = url.hostname.toLowerCase().replace(/^(www\d?|m|mobile)\./, "");
  const caminho = decodeURIComponent(url.pathname).toLowerCase().replace(/\/+$/, "");

  // Booking: /hotel/br/<slug>.pt-br.html → booking:br/<slug>
  if (/(^|\.)booking\.com$/.test(host)) {
    const m = caminho.match(/^\/hotel\/([a-z]{2})\/([a-z0-9-]+?)(?:\.[a-z]{2}(?:-[a-z]{2})?)?\.html$/);
    if (m) return `booking:${m[1]}/${m[2]}`;
  }
  // Airbnb: /rooms/123, /rooms/plus/123, em qualquer domínio do país → airbnb:123
  if (/(^|\.)airbnb\.[a-z.]+$/.test(host)) {
    const m = caminho.match(/^\/rooms\/(?:plus\/|luxury\/)?(\d+)$/);
    if (m) return `airbnb:${m[1]}`;
  }

  const params = [...url.searchParams.entries()]
    .filter(([k]) => !IGNORAR.test(k))
    .map(([k, v]) => `${k.toLowerCase()}=${v}`)
    .sort();
  return `${host}${caminho}${params.length ? `?${params.join("&")}` : ""}`;
}

/** Nome para comparar: sem acento, minúsculo, só letras e números separados por um espaço. */
export function nomeParaComparar(nome: string): string {
  return nome
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

export type EstalagemExistente = { id: string; name: string; url: string | null };

export type Duplicada = { estalagem: EstalagemExistente; motivo: "link" | "nome" };

/**
 * Procura uma estalagem igual na mesma aventura: primeiro pelo link do anúncio, depois pelo nome.
 * `ignorarId` é a própria estalagem, ao editar.
 */
export function acharDuplicada(
  nova: { name: string; url: string | null },
  existentes: EstalagemExistente[],
  ignorarId?: string,
): Duplicada | null {
  const outras = existentes.filter((e) => e.id !== ignorarId);
  const chave = chaveDoAnuncio(nova.url);
  if (chave) {
    const mesma = outras.find((e) => chaveDoAnuncio(e.url) === chave);
    if (mesma) return { estalagem: mesma, motivo: "link" };
  }
  const nome = nomeParaComparar(nova.name);
  if (nome) {
    const mesma = outras.find((e) => nomeParaComparar(e.name) === nome);
    if (mesma) return { estalagem: mesma, motivo: "nome" };
  }
  return null;
}

/** Mensagem para quem tentou cadastrar a repetida. */
export function mensagemDuplicada(d: Duplicada): string {
  return d.motivo === "link"
    ? `Esse anúncio já está na lista: “${d.estalagem.name}”. Curta a que já existe em vez de cadastrar de novo.`
    : `Já existe uma estalagem chamada “${d.estalagem.name}” nesta aventura. Se for outro lugar, mude um pouco o nome.`;
}
