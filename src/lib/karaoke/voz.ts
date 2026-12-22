/**
 * Celular como microfone (decisão 152): contas de atraso, ritmo e microfonia, e a leitura das mensagens
 * trocadas entre o celular e a TV. Tudo puro; o som em si fica em `mesa-de-som.ts`.
 */

/** Onde saem a voz e a música. */
export type Saida = "tudo_na_caixa" | "voz_na_caixa" | "voz_na_tv";

/** Acima disto a voz chega tarde demais para cantar se ouvindo pela caixa. */
export const ATRASO_LIMITE = 120;
/** Tempo do microfone até o som ficar pronto para sair, quando ainda não foi medido. */
export const ATRASO_MICROFONE = 60;

export function avaliarAtraso(ms: number): { nota: "otimo" | "bom" | "alto"; texto: string } {
  if (ms <= 60) return { nota: "otimo", texto: "Ótimo: a voz sai praticamente na hora." };
  if (ms <= ATRASO_LIMITE) return { nota: "bom", texto: "Dá para cantar bem, com um leve eco." };
  return { nota: "alto", texto: "Atraso alto, normal no bluetooth. A TV fica baixinha, de guia: cante com ela, não com a caixa." };
}

// ---------------------------------------------------------------------------
// Medida do atraso: um apito sai na caixa e o microfone escuta quando ele volta
// ---------------------------------------------------------------------------

/** Apito que sobe de 1 a 4 kHz em 40 ms: fácil de achar no meio do barulho. */
export function apito(taxa: number): Float32Array {
  const dur = 0.04;
  const som = new Float32Array(Math.round(taxa * dur));
  for (let i = 0; i < som.length; i++) {
    const t = i / taxa;
    const janela = Math.sin((Math.PI * i) / som.length) ** 2;
    som[i] = janela * Math.sin(2 * Math.PI * (1000 * t + (3000 / (2 * dur)) * t * t));
  }
  return som;
}

/** Onde o apito aparece na gravação, em amostras. Null se não dá para ter certeza. */
export function acharApito(gravado: Float32Array, modelo: Float32Array): number | null {
  let energiaModelo = 0;
  for (const v of modelo) energiaModelo += v * v;
  let energia = 0;
  for (let i = 0; i < modelo.length; i++) energia += gravado[i] * gravado[i];
  let melhor = 0;
  let onde = -1;
  for (let d = 0; d + modelo.length < gravado.length; d++) {
    if (energia > 1e-7) {
      let soma = 0;
      for (let i = 0; i < modelo.length; i++) soma += gravado[d + i] * modelo[i];
      const parecido = Math.abs(soma) / Math.sqrt(energia * energiaModelo);
      if (parecido > melhor) {
        melhor = parecido;
        onde = d;
      }
    }
    energia = Math.max(0, energia + gravado[d + modelo.length] ** 2 - gravado[d] ** 2);
  }
  return melhor >= 0.35 ? onde : null;
}

/** Junta as medidas: precisa de duas que concordem (até 15 ms), para um barulho qualquer não enganar. */
export function atrasoMedido(medidas: (number | null)[]): number | null {
  const boas = medidas.filter((m): m is number => m != null && m >= 0).sort((a, b) => a - b);
  for (let i = 0; i + 1 < boas.length; i++) {
    if (boas[i + 1] - boas[i] <= 15) return Math.round((boas[i] + boas[i + 1]) / 2);
  }
  return null;
}

// ---------------------------------------------------------------------------
// Microfonia
// ---------------------------------------------------------------------------

/**
 * Apito de microfonia: um tom só, muito acima de todo o resto. A voz cantada tem harmônicos fortes e não passa
 * por aqui. `espectro` em dB, como no AnalyserNode.
 */
export function pareceMicrofonia(espectro: Float32Array): boolean {
  let pico = 0;
  for (let i = 1; i < espectro.length; i++) if (espectro[i] > espectro[pico]) pico = i;
  if (espectro[pico] < -35) return false;
  let segundo = -Infinity;
  for (let i = 1; i < espectro.length; i++) if (Math.abs(i - pico) > 4 && espectro[i] > segundo) segundo = espectro[i];
  return espectro[pico] - segundo > 30;
}

// ---------------------------------------------------------------------------
// Ritmo: a música do celular acompanha a da TV
// ---------------------------------------------------------------------------

/** Diferença entre o relógio da TV e o do celular, pela resposta mais rápida (a menos torta). */
export function diferencaDoRelogio(idas: { saiu: number; voltou: number; tv: number }[]): number | null {
  if (!idas.length) return null;
  const r = idas.reduce((a, b) => (b.voltou - b.saiu < a.voltou - a.saiu ? b : a));
  return r.tv - (r.saiu + r.voltou) / 2;
}

/** Segundo da música em que a TV está agora. */
export function segundoDaTv(p: { t: number; em: number }, agora: number, diferenca: number): number {
  return p.t + (agora + diferenca - p.em) / 1000;
}

/**
 * Decide quando pular a música do celular para alinhar com a TV. Cada pulo atrasa um pouco enquanto o vídeo
 * carrega, e isso varia de aparelho para aparelho: a classe aprende esse atraso e compensa no pulo seguinte.
 */
export class Ritmo {
  /** Já está no ritmo: dá para passar o som da TV para a caixa. */
  firme = false;
  private leituras: number[] = [];
  private adiantar = 0.15;
  private pulos = 0;
  private descanso = 0;
  private acabouDePular = false;

  /** `diferenca`: segundos que o celular está à frente (+) ou atrás (−). Devolve quanto somar ao pulo, ou null. */
  passo(diferenca: number): number | null {
    if (this.descanso > 0) {
      this.descanso--;
      return null;
    }
    this.leituras.push(diferenca);
    if (this.leituras.length < 3) return null;
    const meio = [...this.leituras].sort((a, b) => a - b)[1];
    this.leituras = [];
    if (this.acabouDePular && Math.abs(meio) < 1.5) this.adiantar = Math.min(2, Math.max(-0.5, this.adiantar - meio));
    this.acabouDePular = false;
    // Depois de acertar (ou de insistir bastante), só pula de novo se desandar: cada pulo é um soluço no som.
    if (Math.abs(meio) <= (this.firme ? 0.25 : this.pulos >= 5 ? 0.25 : 0.07)) {
      this.firme = true;
      return null;
    }
    this.pulos++;
    this.descanso = 2;
    this.acabouDePular = true;
    return this.adiantar;
  }
}

/**
 * Quanto a música da caixa anda à frente (+) ou atrás (−) da TV, em segundos. Com a TV de guia, quem canta segue a
 * TV e a voz só fica pronta um pouco depois: a música espera esse pouco, e as duas saem juntas da caixa.
 */
export function desvioDaMusica(guia: boolean, atrasoMicrofone: number, ajuste: number): number {
  return ((guia ? -atrasoMicrofone : 0) + ajuste) / 1000;
}

// ---------------------------------------------------------------------------
// Mensagens entre celular e TV. Vêm do tempo real: nada é aceito sem conferir.
// ---------------------------------------------------------------------------

export type Ola = { id: string; nome: string; saida: Saida; tocando: boolean; guia: boolean };
export type Posicao = { pedido: string; t: number; em: number; tocando: boolean };

const ID = /^[a-z0-9-]{8,40}$/;
const objeto = (v: unknown) => (v && typeof v === "object" ? (v as Record<string, unknown>) : null);
const numero = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);

export function lerOla(corpo: unknown): Ola | null {
  const c = objeto(corpo);
  if (!c || typeof c.id !== "string" || !ID.test(c.id) || typeof c.nome !== "string") return null;
  if (c.saida !== "tudo_na_caixa" && c.saida !== "voz_na_caixa" && c.saida !== "voz_na_tv") return null;
  return { id: c.id, nome: c.nome.trim().slice(0, 40), saida: c.saida, tocando: c.tocando === true, guia: c.guia === true };
}

export function lerPosicao(corpo: unknown): Posicao | null {
  const c = objeto(corpo);
  if (!c || typeof c.pedido !== "string" || !numero(c.t) || !numero(c.em)) return null;
  return { pedido: c.pedido, t: c.t, em: c.em, tocando: c.tocando === true };
}

/** Volume da TV (0 a 100): cheia, baixinha de guia ou muda, conforme a música já esteja tocando num celular. */
export const VOLUME_GUIA = 18;
export function volumeDaTv(microfones: Pick<Ola, "saida" | "tocando" | "guia">[]): number {
  const comMusica = microfones.filter((m) => m.saida === "tudo_na_caixa" && m.tocando);
  if (!comMusica.length) return 100;
  return comMusica.some((m) => m.guia) ? VOLUME_GUIA : 0;
}

/** Altura do som captado por um celular, para o medidor da TV. */
export type Som = { id: string; nivel: number };

export function lerSom(corpo: unknown): Som | null {
  const c = corpo as Partial<Som> | null;
  if (typeof c?.id !== "string" || !c.id || c.id.length > 40) return null;
  if (typeof c.nivel !== "number" || !(c.nivel >= 0 && c.nivel <= 1)) return null;
  return { id: c.id, nivel: c.nivel };
}
