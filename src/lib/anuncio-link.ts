/**
 * Tira o que der do próprio link do anúncio, sem abrir a página.
 * Serve para sites que bloqueiam robôs (como o Booking): o endereço do Booking
 * traz o nome do lugar, as datas e o número de hóspedes da busca.
 * Funções puras (sem rede), para serem testadas.
 */

export type DadosDoLink = {
  /** Nome legível tirado do endereço (sem acentos, a não ser os mais comuns). */
  nome?: string;
  /** Texto para procurar o lugar no Google. */
  termoBusca?: string;
  /** Hóspedes da busca (adultos + crianças). */
  hospedes?: number;
  /** Datas da busca, no formato aaaa-mm-dd. */
  checkin?: string;
  checkout?: string;
};

/** Parâmetros de rastreio que só deixam o link enorme. */
const RASTREIO = /^(utm_.*|fbclid|gclid|gbraid|wbraid|msclkid|mc_[a-z]+|ref|ref_src|source_impression_id|igshid)$/i;

/** No Booking, só estes parâmetros importam para quem abre o link. */
const BOOKING_MANTER = new Set(["checkin", "checkout", "group_adults", "group_children", "no_rooms"]);

/** No Airbnb, só datas e hóspedes importam. */
const AIRBNB_MANTER = new Set(["check_in", "check_out", "adults", "children", "infants", "pets"]);

function ehAirbnb(url: URL): boolean {
  return /(^|\.)airbnb\.[a-z.]+$/i.test(url.hostname);
}

function ehBooking(url: URL): boolean {
  return /(^|\.)booking\.com$/i.test(url.hostname);
}

/** Lê o link, aceitando "&amp;" (comum quando o link é copiado de um e-mail ou página). */
function lerUrl(link: string): URL | null {
  try {
    return new URL(link.trim().replace(/&amp;/gi, "&"));
  } catch {
    return null;
  }
}

/** Devolve o link sem parâmetros de rastreio. Se não for um link válido, devolve como veio. */
export function limparLink(link: string): string {
  const url = lerUrl(link);
  if (!url) return link.trim();
  const manter = ehBooking(url) ? BOOKING_MANTER : ehAirbnb(url) ? AIRBNB_MANTER : null;
  for (const chave of [...url.searchParams.keys()]) {
    if (manter ? !manter.has(chave) : RASTREIO.test(chave)) url.searchParams.delete(chave);
  }
  url.hash = "";
  return url.toString();
}

const MINUSCULAS = new Set(["a", "o", "as", "os", "e", "de", "da", "do", "das", "dos", "em", "no", "na", "nos", "nas", "com", "por", "para", "ao", "à"]);

/** Acentos das palavras mais comuns em nomes de hospedagem (o slug do link vem sem acento). */
const ACENTOS: Record<string, string> = {
  sao: "são",
  chacara: "chácara",
  sitio: "sítio",
  agua: "água",
  aguas: "águas",
  proxima: "próxima",
  proximo: "próximo",
  magnifica: "magnífica",
  magnifico: "magnífico",
  rustica: "rústica",
  rustico: "rústico",
  paraiso: "paraíso",
  refugio: "refúgio",
  ferias: "férias",
  familia: "família",
  incrivel: "incrível",
  espaco: "espaço",
  parnaiba: "parnaíba",
  jau: "jaú",
};

function palavraBonita(palavra: string, primeira: boolean): string {
  const p = ACENTOS[palavra] ?? palavra;
  if (!primeira && MINUSCULAS.has(p)) return p;
  return p.charAt(0).toUpperCase() + p.slice(1);
}

/** "magnifica-casa-de-campo" → "Magnífica Casa de Campo". */
export function nomeDoSlug(slug: string): string {
  return slug
    .toLowerCase()
    .split(/[-_]+/)
    .filter(Boolean)
    .map((p, i) => palavraBonita(p, i === 0))
    .join(" ");
}

const DATA = /^\d{4}-\d{2}-\d{2}$/;

function inteiro(v: string | null): number | undefined {
  if (!v || !/^\d{1,3}$/.test(v)) return undefined;
  return Number(v);
}

const PAISES: Record<string, string> = { br: "Brasil", pt: "Portugal", ar: "Argentina", uy: "Uruguai", cl: "Chile" };

/** Extrai nome, datas e hóspedes de um link conhecido. Hoje entende o Booking. */
export function dadosDoLink(link: string): DadosDoLink {
  const url = lerUrl(link);
  if (!url || !ehBooking(url)) return {};

  const dados: DadosDoLink = {};
  // /hotel/br/<slug>.pt-br.html (o idioma é opcional)
  const m = url.pathname.match(/^\/hotel\/([a-z]{2})\/([a-z0-9-]+?)(?:\.[a-z]{2}(?:-[a-z]{2})?)?\.html$/i);
  if (m) {
    dados.nome = nomeDoSlug(m[2]).slice(0, 120);
    const pais = PAISES[m[1].toLowerCase()];
    dados.termoBusca = pais ? `${dados.nome}, ${pais}` : dados.nome;
  }

  const checkin = url.searchParams.get("checkin");
  const checkout = url.searchParams.get("checkout");
  if (checkin && DATA.test(checkin)) dados.checkin = checkin;
  if (checkout && DATA.test(checkout)) dados.checkout = checkout;

  const adultos = inteiro(url.searchParams.get("group_adults"));
  const criancas = inteiro(url.searchParams.get("group_children")) ?? 0;
  if (adultos && adultos > 0) dados.hospedes = adultos + criancas;

  return dados;
}

/** "2027-11-12" → "12/11/2027". */
export function dataBr(iso: string): string {
  const [a, m, d] = iso.split("-");
  return `${d}/${m}/${a}`;
}
