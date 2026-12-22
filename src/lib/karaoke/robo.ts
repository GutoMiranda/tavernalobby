/**
 * Ouvido do bardo da taverna (decisão 148). Mede quanto a pessoa cantou, a afinação, a firmeza e a
 * expressão (decisão 158). Não conhece a música: não sabe se a melodia, a letra ou o ritmo estão certos. Roda no
 * celular e o áudio não sai dele.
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
      // Ajuste fino entre duas amostras: sem ele, notas agudas sairiam até um terço de semitom fora.
      const [a, b, c] = [semelhanca[d - 1], semelhanca[d], semelhanca[d + 1]];
      const curva = a - 2 * b + c;
      return taxa / (d + (curva ? (a - c) / (2 * curva) : 0));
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

/** Nota mínima quando o som chega fraco ou misturado ao fundo. Bem ouvido, a nota pode ir de 0 a 100 (decisão 158). */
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

/** Nota sustentada: altura média em semitons e quantos instantes durou. */
type Sustentada = { altura: number; duracao: number };

const semitons = (hz: number) => 69 + 12 * Math.log2(hz / 440);

/** Junta instantes seguidos na mesma altura. Até quase um semitom de folga, para caber o vibrato. */
function sustentadas(alturas: (number | null)[]): Sustentada[] {
  const notas: Sustentada[] = [];
  let soma = 0;
  let duracao = 0;
  const fechar = () => {
    if (duracao >= 3) notas.push({ altura: soma / duracao, duracao });
    soma = duracao = 0;
  };
  for (const a of alturas) {
    if (a == null || (duracao && Math.abs(a - soma / duracao) > 0.8)) fechar();
    if (a == null) continue;
    soma += a;
    duracao++;
  }
  fechar();
  return notas;
}

const DO_MAIOR = [0, 2, 4, 5, 7, 9, 11];

/**
 * Afinação sem conhecer a música (0 a 1). Quem canta afinado para sempre nos mesmos degraus, de um em um semitom, e
 * usa as sete notas de uma escala; quem desafina para no meio dos degraus e passeia por todas.
 */
function afinacaoDe(notas: Sustentada[]): number {
  if (notas.length < 4) return 0;
  // Nota muito longa não pode valer pela música inteira.
  const peso = (n: Sustentada) => Math.min(n.duracao, 10);
  let x = 0;
  let y = 0;
  let total = 0;
  let quadrados = 0;
  for (const n of notas) {
    const p = peso(n);
    x += p * Math.cos(2 * Math.PI * n.altura);
    y += p * Math.sin(2 * Math.PI * n.altura);
    total += p;
    quadrados += p * p;
  }
  // Desconta o acerto por acaso, que é grande quando há poucas notas.
  const acaso = quadrados / total ** 2;
  const degraus = Math.sqrt(entre01(((x * x + y * y) / total ** 2 - acaso) / (1 - acaso || 1)));

  const desvio = Math.atan2(y, x) / (2 * Math.PI);
  const usadas = new Array<number>(12).fill(0);
  for (const n of notas) usadas[((Math.round(n.altura - desvio) % 12) + 12) % 12] += peso(n);
  const escala = Math.max(...usadas.map((_, tom) => DO_MAIOR.reduce((s, g) => s + usadas[(tom + g) % 12], 0))) / total;

  return 0.6 * entre01(degraus / 0.75) + 0.4 * entre01((escala - 0.68) / 0.27);
}

const naPosicao = (ordenados: number[], parte: number) => ordenados[Math.floor((ordenados.length - 1) * parte)] ?? 0;

/** Nota de 0 a 100. Com menos de 10 segundos ouvidos, null: não dá para julgar. */
export function notaDoRobo(ouvido: Instante[]): number | null {
  if (ouvido.length < MINIMO) return null;
  // O fundo é a música da TV e a conversa: a voz perto do celular fica bem acima dele.
  const fundo = Math.max(naPosicao(ouvido.map((i) => i.volume).sort((a, b) => a - b), 0.15), 0.002);
  const alturas = ouvido.map((i) => (i.altura != null && i.volume > fundo * 2 ? semitons(i.altura) : null));
  const fortes = ouvido.filter((_, i) => alturas[i] != null).map((i) => i.volume).sort((a, b) => a - b);
  const pico = naPosicao(fortes, 0.9);
  // Quantos decibéis a voz fica acima do fundo.
  const destaque = pico ? 20 * Math.log10(pico / fundo) : 0;

  // Quase metade da música costuma ter voz; o resto é introdução, solo e respiro.
  const presenca = entre01(fortes.length / ouvido.length / 0.45);
  const notas = sustentadas(alturas);
  const firmeza = fortes.length ? entre01((notas.reduce((s, n) => s + n.duracao, 0) / fortes.length - 0.3) / 0.5) : 0;
  const centros = notas.map((n) => n.altura).sort((a, b) => a - b);
  // Da nota grave à aguda: uma nota só não é melodia.
  const melodia = entre01((naPosicao(centros, 0.9) - naPosicao(centros, 0.1) - 1) / 5);
  const empolgacao = entre01((destaque - 6) / 14);

  // Repetir a mesma nota sempre soa afinado; por isso a afinação só vale inteira com melodia.
  const canto = 0.5 * afinacaoDe(notas) * (0.4 + 0.6 * melodia) + 0.25 * firmeza + 0.15 * melodia + 0.1 * empolgacao;
  // Como nas máquinas, trecho não cantado não pontua. A potência alivia quem pulou só um pouco.
  const nota = 100 * canto * presenca ** 0.6;

  // Som fraco ou misturado ao fundo: a culpa pode ser do celular, então o piso segura a nota.
  const bemOuvido = Math.min(entre01(pico / SOM_FRACO - 1), entre01((destaque - 6) / 6));
  return Math.round(Math.max(nota, PISO * (1 - bemOuvido)));
}
