/**
 * Fundo próprio da carta da aventura (decisão 124). Opcional: sem imagem, a carta mostra a cena da fase.
 * A imagem é reduzida no navegador e enviada em WebP para o bucket privado "fundos-aventura",
 * no caminho <id da aventura>/<uuid>.webp.
 */
export const BUCKET_FUNDOS = "fundos-aventura";

/** Maior lado da imagem enviada (a carta tem cerca de 400 px de largura; o banner, até 1.100). */
export const LADO_MAXIMO_FUNDO = 1600;

const CAMINHO_FUNDO = /^[0-9a-f-]{36}\/[0-9a-f-]{36}\.webp$/;

/**
 * Caminho que o formulário pode gravar na aventura: vazio (volta à cena da fase), o fundo que ela
 * já tem, ou um fundo novo enviado agora para a pasta dessa aventura. Retorna false se for inválido.
 */
export function caminhoDeFundoValido(caminho: string, eventoId: string, atual: string | null): string | null | false {
  if (!caminho) return null;
  if (caminho === atual) return caminho;
  if (CAMINHO_FUNDO.test(caminho) && caminho.startsWith(`${eventoId}/`)) return caminho;
  return false;
}

/** Tamanho final da imagem: cabe em LADO_MAXIMO_FUNDO sem distorcer e sem aumentar fotos pequenas. */
export function tamanhoDoFundo(largura: number, altura: number, maximo = LADO_MAXIMO_FUNDO) {
  const escala = Math.min(1, maximo / Math.max(largura, altura));
  return { largura: Math.max(1, Math.round(largura * escala)), altura: Math.max(1, Math.round(altura * escala)) };
}
