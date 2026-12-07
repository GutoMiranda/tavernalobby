/**
 * Fotos da estalagem (decisão 126): links colados (ex.: "Copiar endereço da imagem" na Booking)
 * ou fotos enviadas para o bucket público "fotos-estalagem", no caminho <id da aventura>/<uuid>.webp.
 * Tudo vira uma lista de URLs https em accommodations.photos. Funções puras, para serem testadas.
 */
export const BUCKET_FOTOS = "fotos-estalagem";
export const MAXIMO_FOTOS = 8;

const MARCA_BUCKET = `/storage/v1/object/public/${BUCKET_FOTOS}/`;
const CAMINHO = /^[0-9a-f-]{36}\/[0-9a-f-]{36}\.webp$/;

/** Separa os links de foto de um texto (um por linha, por espaço ou vários colados juntos). */
export function fotosDoTexto(texto: string, maximo = MAXIMO_FOTOS): string[] {
  const vistas = new Set<string>();
  const fotos: string[] = [];
  for (const pedaco of texto.replace(/&amp;/gi, "&").split(/\s+|(?=https:\/\/)/)) {
    const url = pedaco.trim().replace(/[),.;]+$/, "");
    if (!/^https:\/\/[^\s/]+\.[^\s/]+\/\S*$/i.test(url) || vistas.has(url)) continue;
    vistas.add(url);
    fotos.push(url);
    if (fotos.length >= maximo) break;
  }
  return fotos;
}

/** Caminho no bucket de uma foto enviada (ou null se a foto é de outro site). */
export function caminhoNoBucket(url: string): string | null {
  const i = url.indexOf(MARCA_BUCKET);
  if (i < 0) return null;
  const caminho = decodeURIComponent(url.slice(i + MARCA_BUCKET.length).split("?")[0]);
  return CAMINHO.test(caminho) ? caminho : null;
}

/** Fotos enviadas que estavam na estalagem e saíram dela: podem ser apagadas do bucket. */
export function fotosParaApagar(antes: string[], depois: string[]): string[] {
  const ficam = new Set(depois.map(caminhoNoBucket).filter(Boolean));
  return antes
    .map(caminhoNoBucket)
    .filter((c): c is string => !!c && !ficam.has(c));
}
