import { tamanhoDoFundo } from "./fundo-aventura";

/**
 * Só no navegador: reduz a imagem (maior lado até 1600 px, sem aumentar fotos pequenas) e
 * converte para WebP de até 2 MB; costuma ficar entre 150 e 400 KB.
 */
export async function prepararImagemWebp(arquivo: File): Promise<Blob> {
  const bitmap = await createImageBitmap(arquivo);
  const { largura, altura } = tamanhoDoFundo(bitmap.width, bitmap.height);
  const canvas = document.createElement("canvas");
  canvas.width = largura;
  canvas.height = altura;
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, largura, altura);
  bitmap.close();
  for (const qualidade of [0.82, 0.65, 0.5]) {
    const blob = await new Promise<Blob | null>((ok) => canvas.toBlob(ok, "image/webp", qualidade));
    if (!blob || blob.type !== "image/webp") throw new Error("webp");
    if (blob.size <= 2 * 1024 * 1024) return blob;
  }
  throw new Error("grande");
}
