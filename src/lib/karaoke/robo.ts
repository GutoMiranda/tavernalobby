/**
 * Ouvido do bardo da taverna (decisão 148). É um jurado de brincadeira: mede se a pessoa cantou, a firmeza
 * da voz e a empolgação. Não sabe se a melodia está certa. Roda no celular e o áudio não sai dele.
 */

/** Um instante ouvido: volume (0 a 1) e altura da voz em Hz (null = não parece voz). */
export type Instante = { volume: number; altura: number | null };

/** Instantes medidos por segundo. */
export const POR_SEGUNDO = 10;
const MINIMO = 10 * POR_SEGUNDO;

export function volumeDe(som: Float32Array): number {
  let soma = 0;
  for (const v of som) soma += v * v;
  return Math.sqrt(soma / som.length);
}

/** Altura por autocorrelação, na faixa da voz cantada (80 a 1000 Hz). Som sem altura clara → null. */
export function alturaDe(som: Float32Array, taxa: number): number | null {
  const metade = Math.floor(som.length / 2);
  const menor = Math.floor(taxa / 1000);
  const maior = Math.min(metade - 1, Math.ceil(taxa / 80));
  let energia = 0;
  for (let i = 0; i < metade; i++) energia += som[i] * som[i];
  if (energia / metade < 1e-7) return null;

  const semelhanca = new Float32Array(maior + 1);
  let melhor = 0;
  for (let d = menor; d <= maior; d++) {
    let cruzada = 0;
    let outra = 0;
    for (let i = 0; i < metade; i++) {
      cruzada += som[i] * som[i + d];
      outra += som[i + d] * som[i + d];
    }
    semelhanca[d] = cruzada / Math.sqrt(energia * outra || 1);
    if (semelhanca[d] > melhor) melhor = semelhanca[d];
  }
  if (melhor < 0.6) return null;
  // O primeiro pico quase tão bom quanto o melhor: evita ouvir uma oitava abaixo.
  for (let d = menor + 1; d < maior; d++) {
    if (semelhanca[d] >= melhor * 0.92 && semelhanca[d] >= semelhanca[d - 1] && semelhanca[d] >= semelhanca[d + 1]) {
      return taxa / d;
    }
  }
  return null;
}

const entre01 = (v: number) => Math.min(1, Math.max(0, v));

/** Abaixo deste volume, o celular está longe demais ou abafado. */
export const SOM_FRACO = 0.012;

/** Volume (0 a 1) numa régua de 0 a 1 parecida com o ouvido: som baixo também aparece na tela. */
export const nivelDoSom = (volume: number) => (volume > 0 ? entre01((20 * Math.log10(volume) + 50) / 40) : 0);

export type Captacao = "captando" | "baixo" | "nada";

/** O que dizer na tela sobre o som mais alto dos últimos segundos. Não fala da nota: ela é surpresa. */
export function captacaoDe(nivel: number): Captacao {
  return nivel >= nivelDoSom(SOM_FRACO) ? "captando" : nivel >= 0.05 ? "baixo" : "nada";
}

/** Nota mínima de quem foi ouvido: som fraco ou distante não pode zerar ninguém (decisão 153). */
export const PISO = 35;

/**
 * Este celular deve ouvir a música do palco? "palco": é de quem canta ou de quem pediu, e já pode ligar na
 * chamada. "reserva": qualquer outro, só durante a música.
 */
export function ouvidoDaVez(
  atual: { status: string; pedido_por: string | null; cantores: { pessoa_id: string | null }[] },
  euId: string,
): "palco" | "reserva" | null {
  if (atual.status !== "chamando" && atual.status !== "cantando") return null;
  if (atual.pedido_por === euId || atual.cantores.some((c) => c.pessoa_id === euId)) return "palco";
  return atual.status === "cantando" ? "reserva" : null;
}

/** Nota de PISO a 100. Com menos de 10 segundos ouvidos, null: não dá para julgar. */
export function notaDoRobo(ouvido: Instante[]): number | null {
  if (ouvido.length < MINIMO) return null;
  const volumes = ouvido.map((i) => i.volume).sort((a, b) => a - b);
  // O fundo é a música da TV e a conversa: a voz perto do celular fica bem acima dele.
  const fundo = Math.max(volumes[Math.floor(volumes.length * 0.15)], 0.002);
  const cantou = ouvido.map((i) => i.altura != null && i.volume > fundo * 2);
  const total = cantou.filter(Boolean).length;

  // Quase metade da música costuma ter voz; o resto é introdução, solo e respiro.
  const presenca = entre01(total / ouvido.length / 0.45);

  let pares = 0;
  let firmes = 0;
  const fortes: number[] = [];
  for (let i = 0; i < ouvido.length; i++) {
    if (!cantou[i]) continue;
    fortes.push(ouvido[i].volume);
    if (i > 0 && cantou[i - 1]) {
      pares++;
      if (Math.abs(12 * Math.log2(ouvido[i].altura! / ouvido[i - 1].altura!)) < 1) firmes++;
    }
  }
  const firmeza = pares ? entre01((firmes / pares - 0.3) / 0.6) : 0;
  fortes.sort((a, b) => a - b);
  const pico = fortes.length ? fortes[Math.floor(fortes.length * 0.9)] : 0;
  const empolgacao = pico ? entre01((20 * Math.log10(pico / fundo) - 6) / 18) : 0;

  // Quem quase não cantou não ganha pontos por firmeza nem por empolgação.
  const valeu = entre01(presenca / 0.3);
  return Math.round(PISO + (100 - PISO) * (0.5 * presenca + valeu * (0.3 * firmeza + 0.2 * empolgacao)));
}
