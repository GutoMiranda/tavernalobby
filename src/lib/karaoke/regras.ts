/** Tipos e regras puras do karaokê (decisões 146 e 148). O estado vem pronto do banco (migrações 39 e 40). */

export type Cantor = {
  pessoa_id: string | null;
  nome: string;
  avatar?: string | null;
  cor?: string | null;
  epiteto?: string | null;
  foto?: string | null;
};

export type Musica = { video_id: string; titulo: string; canal_video: string | null; duracao: number | null };

/** Nota da música: o bardo dá, a galera ajusta. `final` null = o bardo não ouviu. */
export type Nota = { robo: number | null; gostei: number; nao_gostei: number; ajuste: number; final: number | null };

export type Pedido = Musica & {
  id: string;
  status: "fila" | "chamando" | "cantando" | "veredito" | "cantada" | "pulada" | "cancelada";
  pedido_por: string | null;
  faltas: number;
  problema: boolean;
  /** Segundos que faltam para a convocação vencer. */
  chamada_restante: number | null;
  /** Segundos para começar, depois do "Estou indo". */
  inicio_restante: number | null;
  /** Modo tímido: sem tomates nesta música. */
  timido?: boolean;
  /** Segundos até o fim do veredito. Nos primeiros 6 rufam os tambores, sem nota. */
  veredito_restante?: number | null;
  /** Só aparece depois do suspense. */
  nota?: Nota | null;
  cantores: Cantor[];
};

export type Noite = {
  id: string;
  canal: string;
  anfitriao_id: string | null;
  anfitriao: string | null;
  rodizio: boolean;
  /** Tomates e afins liberados pelo anfitrião. */
  zoeiras?: boolean;
  /** Nome de quem está com o celular de ouvido do bardo. */
  ouvido?: string | null;
  /** Só no celular: o meu voto na música do palco. */
  meu_voto?: boolean | null;
  pausada: boolean;
  aberta: boolean;
  tv_ligada: boolean;
  atual: Pedido | null;
  fila: Pedido[];
  cantadas: Pedido[];
};

export type EstadoTv =
  | { fase: "sem_passe" }
  | { fase: "aguardando"; codigo: string; restante: number }
  | { fase: "palco" | "encerrada"; noite: Noite };

/** Sem 0, O, 1 e I: letras que se confundem lidas de longe na TV. */
export const ALFABETO_CODIGO = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

export function codigoValido(codigo: string | null | undefined): string | null {
  const c = (codigo ?? "").replace(/[\s-]/g, "").toUpperCase();
  return /^[A-HJ-NP-Z2-9]{6}$/.test(c) ? c : null;
}

const ID_VIDEO = /^[A-Za-z0-9_-]{11}$/;
const SITES = new Set(["youtube.com", "www.youtube.com", "m.youtube.com", "music.youtube.com", "youtu.be"]);

/** Id do vídeo num link do YouTube (watch, youtu.be, shorts, embed, live). Outra coisa → null. */
export function idDoYoutube(texto: string): string | null {
  const t = texto.trim();
  if (!/^(https?:\/\/)?[\w.]*youtu/i.test(t)) return null;
  let url: URL;
  try {
    url = new URL(/^https?:\/\//i.test(t) ? t : `https://${t}`);
  } catch {
    return null;
  }
  if (!SITES.has(url.hostname.toLowerCase())) return null;
  const partes = url.pathname.split("/").filter(Boolean);
  const id =
    url.hostname.toLowerCase() === "youtu.be"
      ? partes[0]
      : partes[0] === "watch"
        ? url.searchParams.get("v")
        : ["shorts", "embed", "live"].includes(partes[0])
          ? partes[1]
          : null;
  return id && ID_VIDEO.test(id) ? id : null;
}

/** Duração ISO 8601 do YouTube ("PT3M25S") em segundos. */
export function segundosDaDuracao(iso: string | null | undefined): number | null {
  const m = /^P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$/.exec(iso ?? "");
  if (!m) return null;
  const [d, h, min, s] = m.slice(1).map((v) => Number(v ?? 0));
  const total = d * 86400 + h * 3600 + min * 60 + s;
  return total > 0 ? total : null;
}

export function tempoCurto(segundos: number | null): string {
  if (segundos == null) return "";
  return `${Math.floor(segundos / 60)}:${String(Math.floor(segundos % 60)).padStart(2, "0")}`;
}

/** Texto igual para a mesma busca (minúsculas, sem acentos nem espaços sobrando), usado como chave do cache. */
export function chaveDaBusca(texto: string): string {
  return texto
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 100);
}

const KARAOKE = /karaok|videok/;
const LETRA = /\bletras?\b|\blyrics?\b|\blegendad[oa]\b/;
const ATRAPALHA = /\breact|\breag|\baula\b|tutorial|\bcifra|como (cantar|tocar)|\bshorts\b/;

/** O que o título promete: versão de karaokê, só com a letra, ou nenhum dos dois. */
export function tipoDaVersao(titulo: string): "karaoke" | "letra" | null {
  const t = chaveDaBusca(titulo);
  return KARAOKE.test(t) ? "karaoke" : LETRA.test(t) ? "letra" : null;
}

/** Melhores versões para cantar primeiro: karaokê, depois só letra. Empate mantém a ordem do YouTube. */
export function ordenarVersoes(musicas: Musica[], texto: string): Musica[] {
  const palavras = (chaveDaBusca(texto).match(/[a-z0-9]+/g) ?? []).filter((p) => p.length > 1 && !KARAOKE.test(p) && !LETRA.test(p));
  const pontos = (m: Musica) => {
    const titulo = chaveDaBusca(m.titulo);
    const tipo = tipoDaVersao(m.titulo);
    let p = tipo === "karaoke" ? 100 : tipo === "letra" ? 60 : /playback|instrumental/.test(titulo) ? 20 : 0;
    if (KARAOKE.test(chaveDaBusca(m.canal_video ?? ""))) p += 30;
    // Karaokê de outra música não pode passar na frente da música pedida.
    if (palavras.length) p += (120 * palavras.filter((w) => titulo.includes(w)).length) / palavras.length;
    if (ATRAPALHA.test(titulo)) p -= 80;
    // Coletâneas de uma hora e vídeos de segundos não servem para uma vez no palco.
    if (m.duracao != null && (m.duracao > 600 || m.duracao < 60)) p -= 120;
    return p;
  };
  return musicas
    .map((m, i) => ({ m, i, p: pontos(m) }))
    .sort((a, b) => b.p - a.p || a.i - b.i)
    .map(({ m }) => m);
}

/** `capa` é a miniatura do disco, do Deezer. */
export type NomeSugerido = { titulo: string; artista: string; capa?: string };

/**
 * Nomes para completar o que a pessoa digita: sem "(Ao Vivo)" e afins, sem repetir, sem pot-pourri ("A / B") e
 * sem covers de karaokê. Se a pessoa digita com acento, quem tem os mesmos acentos vem antes ("evidên" → Evidências, não Evidence).
 */
export function nomesSugeridos(faixas: NomeSugerido[], texto: string, limite = 6): NomeSugerido[] {
  const vistos = new Set<string>();
  const nomes: NomeSugerido[] = [];
  for (const f of faixas) {
    const titulo = f.titulo.replace(/\s*[([].*$/, "").replace(/\s+-\s+.*$/, "").trim();
    const chave = chaveDaBusca(`${titulo} ${f.artista}`);
    if (!titulo || !f.artista || titulo.includes(" / ") || /karaok|tribute|playback/.test(chave) || vistos.has(chave)) continue;
    vistos.add(chave);
    nomes.push({ ...f, titulo });
  }
  const digitado = texto.trim().toLowerCase();
  // Sem acento digitado não dá para saber a preferência: vale a ordem do catálogo.
  if (digitado === chaveDaBusca(digitado)) return nomes.slice(0, limite);
  const igual = (n: NomeSugerido) => Number(`${n.titulo} ${n.artista}`.toLowerCase().includes(digitado));
  return nomes.sort((a, b) => igual(b) - igual(a)).slice(0, limite);
}

/** O YouTube devolve títulos com entidades HTML ("Evid&#234;ncias", "&amp;"). */
export function semEntidades(texto: string): string {
  const nomes: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };
  return texto.replace(/&(?:#(\d+)|#x([0-9a-f]+)|(amp|lt|gt|quot|apos));/gi, (tudo, dec, hex, nome) => {
    if (nome) return nomes[nome.toLowerCase()];
    const codigo = dec ? Number(dec) : parseInt(hex, 16);
    return codigo > 0 && codigo <= 0x10ffff ? String.fromCodePoint(codigo) : tudo;
  });
}

const DURACAO_PADRAO = 240;
/** Tempo entre uma música e outra: chamar, chegar ao palco e começar. */
const INTERVALO = 30;

/** Espera estimada, em minutos, até a música na posição `indice` da fila (0 = a próxima). */
export function esperaEmMinutos(noite: Pick<Noite, "atual" | "fila">, indice: number): number {
  const antes = [...(noite.atual ? [noite.atual] : []), ...noite.fila.slice(0, indice).filter((p) => !p.problema)];
  const segundos = antes.reduce((s, p) => s + (p.duracao ?? DURACAO_PADRAO) + INTERVALO, 0);
  return Math.round(segundos / 60);
}

export function nomesDosCantores(cantores: Pick<Cantor, "nome">[]): string {
  return cantores.map((c) => c.nome).join(" e ");
}

/** O que a TV mostra sem ninguém na fila, conforme o tempo parado. */
export function cenaDaEspera(segundosParada: number): "convite" | "cenas" | "penumbra" {
  if (segundosParada >= 20 * 60) return "penumbra";
  return segundosParada >= 60 ? "cenas" : "convite";
}

export const FRASES_PALCO_VAZIO = [
  "O palco está vazio. O bardo está com sede.",
  "Silêncio demais. Até o fantasma da adega pediu música.",
  "O alaúde está afinado. Falta só a coragem.",
  "Quem canta espanta os goblins. Alguém precisa começar.",
  "O taverneiro prometeu não rir. Muito.",
  "Um dragão dormiu de tédio na terceira mesa.",
  "Cantar mal também conta experiência.",
  "A última pessoa tímida virou estátua no jardim.",
  "Role um d20 de carisma. Não importa o resultado, suba no palco.",
  "O microfone não morde. O mímico da adega, sim.",
  "Procura-se bardo. Paga-se em aplausos e amendoim.",
  "A cada minuto sem música, um elfo escreve um poema. Pare isso.",
  "O goblin da limpeza ameaçou cantar. Depressa.",
  "Desafinar em grupo é tradição. Sozinho, é coragem.",
  "O dragão aceita duetos. Ele faz a parte do fogo.",
  "O necromante ofereceu um coral. Não aceite.",
  "Seu vizinho de mesa já escolheu uma música para você.",
  "A profecia fala de alguém com um celular na mão. É você.",
  "O bárbaro quer uma balada romântica. Ninguém ousou rir.",
  "Escolher música: ação bônus. Cantar: ação heroica.",
  "O taverneiro escondeu os tomates. Alguns.",
  "O esqueleto da masmorra canta sem pulmão. Qual é a sua desculpa?",
  "Hoje o palco perdoa. Os amigos filmam.",
  "Ninguém vira lenda sentado. Tirando o rei.",
  "O mago sabe a letra toda, mas finge que é outra língua.",
  'A guilda proíbe a frase "só mais uma cerveja e eu canto".',
  "Já afinei o alaúde quatro vezes. Ele pediu para parar.",
  "O paladino jurou cantar. Juramento de paladino não prescreve.",
  "Tímidos têm vantagem: ninguém espera nada.",
  "A sereia cobrou cachê. Sobrou para vocês.",
  "O orc ensaiou a semana inteira. Não o façam esperar.",
  "Missão disponível: cantar. Recompensa: constrangimento e glória.",
  "Se ninguém subir, eu conto a história do meu primeiro alaúde.",
  "São três horas de história. O alaúde nem aparece.",
  "O ladino já roubou o seu lugar na fila. Que fila? Pois é.",
  "Não sabe a letra? Ela aparece na tela. É quase magia.",
  "O fantasma da adega só conhece música de velório. Socorro.",
  "O elfo diz que na época dele já teriam cantado. Em 1204.",
  "Beba água. O grito do refrão cobra caro.",
  'Aquecimento vocal: diga "eu pago a próxima" bem alto.',
  "O mestre da mesa pede um teste de coragem. Dificuldade 5.",
  "Dueto é igual masmorra: nunca entre sem companhia.",
  "O troll cobra pedágio na ponte. No refrão, é de graça.",
  'Um corvo trouxe um bilhete: "cantem logo". Letra feia.',
  "O anão topa cantar se baixarem o microfone.",
  "A cerveja melhora a voz. De quem escuta.",
  "O cavaleiro sem cabeça quer cantar. Ainda buscamos a solução.",
  "A banda está pronta. A banda sou eu.",
  "Os aplausos já foram pagos. Só falta o motivo.",
  "O bobo da corte está de folga. A vaga é sua.",
  "Neste palco, herói é quem começa o refrão na hora errada.",
  "Prometi à vila uma noite silenciosa. Façam de mim um mentiroso.",
  "O feitiço do microfone transforma vergonha em história.",
  "O vampiro pediu música lenta. E pescoços à mostra. Ignorem.",
  "Druida na casa: se ele cantar, a mesa floresce. Literalmente.",
  "O baú do canto tem dentes. O palco, não. Escolha bem.",
  "A bruxa previu três desafinadas e um abraço coletivo.",
  "O último a cantar lava as canecas. Acabei de inventar.",
  "Tem gente olhando o cardápio para fugir do palco. Eu vi.",
  "Grandes bardos começaram assim: empurrados pelos amigos.",
];

/** Cópia em ordem sorteada, para cada espera começar de um jeito. */
export function embaralhar<T>(lista: readonly T[]): T[] {
  const r = [...lista];
  for (let i = r.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [r[i], r[j]] = [r[j], r[i]];
  }
  return r;
}
