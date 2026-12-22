"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import { LogoBrasao } from "@/components/logo";
import { Avatar } from "@/components/personagem/avatar";
import { ranking } from "@/lib/karaoke/plateia";
import {
  cenaDaEspera,
  type EstadoTv,
  embaralhar,
  FRASES_PALCO_VAZIO,
  type Noite,
  nomesDosCantores,
  type Pedido,
} from "@/lib/karaoke/regras";
import { volumeDaTv } from "@/lib/karaoke/voz";

import { useCanalDaNoite, useOuvirRanking } from "./canal";
import { MedidorNaTv } from "./medidor";
import { useMicrofonesTv } from "./microfones-tv";
import { Qr } from "./qr";
import { Manchas, type Plateia, useReacoes, Voando } from "./reacoes-tv";
import { RankingAnimado } from "./ranking-tv";
import { ListaRanking, Veredito } from "./veredito-tv";
import { VideoYoutube } from "./video-youtube";

/** Quanto tempo o ranking animado fica na TV. */
const RANKING_NA_TELA = 25_000;

/** Fotos têm endereço temporário que muda a cada consulta: guarda o primeiro para a imagem não piscar. */
const fotos = new Map<string, string>();
function fotoEstavel(pessoa: string | null, foto?: string | null) {
  if (!pessoa || !foto) return null;
  if (!fotos.has(pessoa)) fotos.set(pessoa, foto);
  return fotos.get(pessoa)!;
}

async function chamar(caminho: string, corpo?: object): Promise<EstadoTv> {
  const r = await fetch(caminho, {
    method: corpo ? "POST" : "GET",
    headers: corpo ? { "content-type": "application/json" } : undefined,
    body: corpo ? JSON.stringify(corpo) : undefined,
    cache: "no-store",
  });
  if (!r.ok) throw new Error(String(r.status));
  return r.json();
}

/** Segundos que faltam, contados na TV a partir do que o servidor informou. */
function useContagem(restante: number | null | undefined, chave: string) {
  const [agora, setAgora] = useState(() => Date.now());
  const [fim, setFim] = useState<number | null>(null);
  useEffect(() => {
    setFim(restante == null ? null : Date.now() + restante * 1000);
    setAgora(Date.now());
  }, [restante, chave]);
  useEffect(() => {
    const t = setInterval(() => setAgora(Date.now()), 250);
    return () => clearInterval(t);
  }, []);
  return fim == null ? null : Math.max(0, Math.ceil((fim - agora) / 1000));
}

type EstadoVideo = {
  pedido: string;
  situacao: "abrindo" | "tocando" | "segurou" | "terminou" | "problema" | "sem_youtube";
};

export function PalcoTv() {
  const raiz = useRef<HTMLDivElement>(null);
  const [aberta, setAberta] = useState(false);
  const [abrindo, setAbrindo] = useState(false);
  const [estado, setEstado] = useState<EstadoTv | null>(null);
  const [recado, setRecado] = useState("");
  const [semRede, setSemRede] = useState(false);
  const [telaCheia, setTelaCheia] = useState(true);
  const [endereco, setEndereco] = useState("");
  const estadoRef = useRef<EstadoTv | null>(null);
  // Só vale a resposta do pedido mais novo: uma consulta lenta não pode voltar a tela no tempo.
  const pedidoAtual = useRef(0);

  const aplicar = useCallback(async (busca: () => Promise<EstadoTv>) => {
    const n = ++pedidoAtual.current;
    try {
      let novo = await busca();
      if (novo.fase === "sem_passe" && estadoRef.current?.fase === "aguardando") {
        novo = await chamar("/api/tv", {}); // o código venceu: mostra outro
      }
      if (n !== pedidoAtual.current) return;
      setSemRede(false);
      if (novo.fase === "sem_passe") {
        if (estadoRef.current?.fase === "palco") setRecado("Esta TV foi desconectada. Abra as portas para um novo código.");
        setAberta(false);
      }
      estadoRef.current = novo;
      setEstado(novo);
    } catch {
      if (n === pedidoAtual.current) setSemRede(true);
    }
  }, []);
  const atualizar = useCallback(() => aplicar(() => chamar("/api/tv")), [aplicar]);

  useEffect(() => {
    setEndereco(window.location.origin);
    const mudou = () => setTelaCheia(!!document.fullscreenElement || !document.fullscreenEnabled);
    document.addEventListener("fullscreenchange", mudou);
    return () => document.removeEventListener("fullscreenchange", mudou);
  }, []);

  const maximizar = useCallback(() => {
    raiz.current?.requestFullscreen?.().catch(() => setTelaCheia(false));
  }, []);

  async function abrir() {
    maximizar();
    setRecado("");
    setAbrindo(true);
    // Página recarregada: se o passe ainda vale, volta direto para a mesma noite.
    await aplicar(async () => {
      const atual = await chamar("/api/tv");
      return atual.fase === "sem_passe" || atual.fase === "encerrada" ? chamar("/api/tv", {}) : atual;
    });
    setAbrindo(false);
    if (estadoRef.current && estadoRef.current.fase !== "sem_passe") setAberta(true);
    else setRecado("Não consegui abrir as portas. Confira a internet da TV e tente de novo.");
  }

  const noite = estado && "noite" in estado ? estado.noite : null;
  const atual = estado?.fase === "palco" ? (noite?.atual ?? null) : null;
  const avisarCelulares = useCanalDaNoite(aberta ? noite?.canal : null, atualizar);

  const plateia = useReacoes(aberta && atual ? noite : null);

  // Ranking pedido pelo celular. Com música ou nota no palco, espera a vez; quando alguém começa a cantar, sai.
  const [rankingPedido, setRankingPedido] = useState(false);
  useOuvirRanking(aberta ? noite?.canal : null, () => setRankingPedido(true));
  const comecando = atual?.status === "chamando" && atual.inicio_restante != null;
  const mostraRanking = rankingPedido && estado?.fase === "palco" && (!atual || (atual.status === "chamando" && !comecando));
  useEffect(() => {
    if (comecando) setRankingPedido(false);
  }, [comecando]);
  useEffect(() => {
    if (!mostraRanking) return;
    const t = setTimeout(() => setRankingPedido(false), RANKING_NA_TELA);
    return () => clearTimeout(t);
  }, [mostraRanking]);

  // Consulta periódica: é ela que faz o palco andar. Mais rápida quando há uma contagem correndo.
  const intervalo = estado?.fase === "aguardando" || (atual && atual.status !== "cantando") ? 2000 : 5000;
  useEffect(() => {
    if (!aberta) return;
    const t = setInterval(atualizar, intervalo);
    return () => clearInterval(t);
  }, [aberta, intervalo, atualizar]);

  // A música do palco mudou por conta do relógio: conta para os celulares.
  const marca = atual ? `${atual.id}:${atual.status}:${atual.nota ? "nota" : ""}` : "vazio";
  useEffect(() => {
    if (aberta && noite?.canal) avisarCelulares();
  }, [aberta, marca, noite?.canal, avisarCelulares]);

  const avisar = useCallback(
    (evento: string, pedido: string) => aplicar(() => chamar("/api/tv/evento", { evento, pedido })),
    [aplicar],
  );

  // Não deixa a TV apagar no meio da festa (quando o navegador permite).
  useEffect(() => {
    if (!aberta || !("wakeLock" in navigator)) return;
    let trava: WakeLockSentinel | null = null;
    const pedir = () => {
      if (document.visibilityState === "visible")
        navigator.wakeLock.request("screen").then(
          (t) => (trava = t),
          () => {},
        );
    };
    pedir();
    document.addEventListener("visibilitychange", pedir);
    return () => {
      document.removeEventListener("visibilitychange", pedir);
      trava?.release().catch(() => {});
    };
  }, [aberta]);

  // O player do YouTube vive fora das cenas, para ser o mesmo a noite toda.
  const cantando = atual?.status === "cantando" ? atual : null;
  const [video, setVideo] = useState<EstadoVideo>({ pedido: "", situacao: "abrindo" });
  const [empurrao, setEmpurrao] = useState(0);
  const situacao = video.pedido === cantando?.id ? video.situacao : "abrindo";
  const mudarVideo = (situacao: EstadoVideo["situacao"]) => (pedido: string) => setVideo({ pedido, situacao });

  // Repete o aviso até o palco andar: sem isso, uma queda de internet no fim da música travaria a fila.
  const aviso = situacao === "terminou" || situacao === "problema" ? situacao : null;
  const cantandoId = cantando?.id;
  const posicao = useRef<(() => number | null) | null>(null);
  const som = useRef<((corpo: unknown) => void) | null>(null);
  const microfones = useMicrofonesTv(aberta ? noite?.canal : null, cantandoId ?? null, posicao, som);
  useEffect(() => {
    if (!aviso || !cantandoId) return;
    avisar(aviso, cantandoId);
    const t = setInterval(() => avisar(aviso, cantandoId), 4000);
    return () => clearInterval(t);
  }, [aviso, avisar, cantandoId]);

  return (
    <div ref={raiz} className="tv-raiz">
      <div className="tv-luz" aria-hidden />
      {!aberta || !estado || estado.fase === "sem_passe" ? (
        <Porta abrindo={abrindo} recado={recado} onAbrir={abrir} />
      ) : estado.fase === "aguardando" ? (
        <Senha codigo={estado.codigo} endereco={endereco} />
      ) : estado.fase === "encerrada" ? (
        <Despedida noite={estado.noite} />
      ) : mostraRanking ? (
        <RankingAnimado colocados={ranking(estado.noite)} onFechar={() => setRankingPedido(false)} />
      ) : !atual ? (
        <Espera noite={estado.noite} endereco={endereco} />
      ) : atual.status === "chamando" ? (
        <Convocacao
          key={atual.id}
          pedido={atual}
          proximo={estado.noite.fila.find((p) => !p.problema)}
          ouvido={estado.noite.ouvido ?? null}
          som={som}
          onComecar={() => avisar("comecar", atual.id)}
          onVirou={atualizar}
        />
      ) : atual.status === "veredito" ? (
        <FimDaMusica
          key={atual.id}
          pedido={atual}
          noite={estado.noite}
          plateia={plateia}
          onVirou={atualizar}
          onSeguir={() => avisar("seguir", atual.id)}
        />
      ) : (
        <Cantando
          key={atual.id}
          pedido={atual}
          noite={estado.noite}
          endereco={endereco}
          plateia={plateia}
          situacao={situacao}
          microfones={microfones.map((m) => m.nome)}
          som={som}
          onEmpurrar={() => setEmpurrao((n) => n + 1)}
        />
      )}
      {aberta && (
        <VideoYoutube
          musica={cantando && { pedido: cantando.id, video_id: cantando.video_id }}
          pausado={!!noite?.pausada}
          empurrao={empurrao}
          volume={volumeDaTv(microfones)}
          posicao={posicao}
          onTocando={mudarVideo("tocando")}
          onSegurou={mudarVideo("segurou")}
          onFim={mudarVideo("terminou")}
          onProblema={mudarVideo("problema")}
          onSemYoutube={() => cantando && setVideo({ pedido: cantando.id, situacao: "sem_youtube" })}
        />
      )}
      {aberta && semRede && <p className="tv-aviso-rede">Sem internet na TV. Tentando de novo…</p>}
      {aberta && !telaCheia && (
        <button type="button" className="tv-botao-canto" onClick={maximizar}>
          Tela cheia
        </button>
      )}
    </div>
  );
}

function Porta({ abrindo, recado, onAbrir }: { abrindo: boolean; recado: string; onAbrir: () => void }) {
  return (
    <section className="tv-centro">
      <div className="tv-brasao">
        <LogoBrasao largura={420} />
      </div>
      <h1 className="tv-titulo">Noite de karaokê</h1>
      <p className="tv-texto">O palco está montado e as velas, acesas. Aperte OK para entrar em tela cheia.</p>
      <button type="button" className="tv-botao" onClick={onAbrir} disabled={abrindo} autoFocus>
        {abrindo ? "Abrindo…" : "Abrir as portas"}
      </button>
      <p className="tv-recado" role="status">
        {recado}
      </p>
      <p className="tv-miudo">Nenhuma conta é usada nesta TV. Um membro da Taverna libera pelo celular.</p>
    </section>
  );
}

function Senha({ codigo, endereco }: { codigo: string; endereco: string }) {
  return (
    <section className="tv-duas">
      <div>
        <p className="tv-olho">Senha da porta</p>
        <h1 className="tv-titulo">Quem libera o palco?</h1>
        <ol className="tv-passos">
          <li>Aponte a câmera do celular para o QR code.</li>
          <li>Entre na Taverna com a sua conta, no celular.</li>
          <li>Confira o código e toque em “Liberar esta TV”.</li>
        </ol>
        <p className="tv-codigo" aria-label={`Código ${codigo.split("").join(" ")}`}>
          {codigo.slice(0, 3)}
          <span> </span>
          {codigo.slice(3)}
        </p>
      </div>
      {endereco && <Qr className="tv-qr tv-qr-grande" texto={`${endereco}/karaoke?tv=${codigo}`} rotulo="QR code para liberar a TV" />}
    </section>
  );
}

function Rosto({ pedido, tamanho, plateia }: { pedido: Pedido; tamanho: number; plateia?: Plateia }) {
  return (
    <span className="tv-rostos">
      {plateia && <Manchas manchas={plateia.manchas} />}
      {pedido.cantores.map((c, i) => (
        <Avatar
          key={i}
          nome={c.nome}
          avatar={c.avatar}
          cor={c.cor}
          foto={fotoEstavel(c.pessoa_id, c.foto)}
          tamanho={tamanho}
        />
      ))}
    </span>
  );
}

/** Por onde o medidor recebe o som captado pelos celulares. */
type SomDaTv = React.RefObject<((corpo: unknown) => void) | null>;

function Convocacao({
  pedido,
  proximo,
  ouvido,
  som,
  onComecar,
  onVirou,
}: {
  pedido: Pedido;
  proximo?: Pedido;
  ouvido: string | null;
  som: SomDaTv;
  onComecar: () => void;
  onVirou: () => void;
}) {
  const inicio = useContagem(pedido.inicio_restante, pedido.id);
  const chamada = useContagem(pedido.chamada_restante, pedido.id);
  const contando = inicio != null;
  // Chegou a zero: pergunta na hora, sem esperar a próxima consulta.
  const zerou = (contando ? inicio : chamada) === 0;
  useEffect(() => {
    if (!zerou) return;
    const t = setTimeout(onVirou, 250);
    return () => clearTimeout(t);
  }, [zerou, onVirou]);

  const epiteto = pedido.cantores.length === 1 ? pedido.cantores[0].epiteto : null;
  return (
    <section className="tv-centro">
      <div className="tv-pergaminho">
        <p className="tv-olho">{pedido.cantores.length > 1 ? "O palco chama a dupla" : "O palco chama"}</p>
        <Rosto pedido={pedido} tamanho={150} />
        <h1 className="tv-titulo">{nomesDosCantores(pedido.cantores)}</h1>
        {epiteto && <p className="tv-epiteto">{epiteto}</p>}
        <p className="tv-musica">{pedido.titulo}</p>
      </div>
      {contando ? (
        <p className="tv-contagem" role="status">
          {inicio || "Já!"}
        </p>
      ) : (
        <>
          <button type="button" className="tv-botao" onClick={onComecar} autoFocus>
            Estou no palco
          </button>
          <p className="tv-texto">
            Toque em “Estou indo” no celular ou aperte OK no controle. A vez passa em {chamada ?? 0} s.
          </p>
        </>
      )}
      <MedidorNaTv som={som} />
      {!ouvido && (
        <p className="tv-miudo">O bardo vai ouvir pelo celular de quem canta. Se ele pedir o microfone, toque em Permitir.</p>
      )}
      {proximo && (
        <p className="tv-miudo">
          Depois: {nomesDosCantores(proximo.cantores)} · {proximo.titulo}
        </p>
      )}
    </section>
  );
}

function FimDaMusica({
  pedido,
  noite,
  plateia,
  onVirou,
  onSeguir,
}: {
  pedido: Pedido;
  noite: Noite;
  plateia: Plateia;
  onVirou: () => void;
  onSeguir: () => void;
}) {
  const restante = useContagem(pedido.veredito_restante, pedido.id);
  return (
    <>
      <Veredito
        pedido={pedido}
        noite={noite}
        restante={restante}
        tomates={plateia.tomates}
        rosto={<Rosto pedido={pedido} tamanho={110} plateia={plateia} />}
        onVirou={onVirou}
        onSeguir={onSeguir}
      />
      {/* O vídeo já saiu: aqui as reações podem ocupar a tela inteira. */}
      <Voando voos={plateia.voos} />
    </>
  );
}

function Cantando({
  pedido,
  noite,
  endereco,
  plateia,
  situacao,
  microfones,
  som,
  onEmpurrar,
}: {
  pedido: Pedido;
  noite: Noite;
  endereco: string;
  plateia: Plateia;
  situacao: EstadoVideo["situacao"];
  microfones: string[];
  som: SomDaTv;
  onEmpurrar: () => void;
}) {
  const proximo = noite.fila.find((p) => !p.problema);
  const esperando = noite.fila.filter((p) => !p.problema).length;
  const segurou = situacao === "segurou" && !noite.pausada;

  // O OK do controle solta o som, mesmo que o foco esteja em outro lugar.
  const empurrar = useRef(onEmpurrar);
  useEffect(() => {
    empurrar.current = onEmpurrar;
  });
  useEffect(() => {
    if (situacao !== "abrindo" && situacao !== "segurou") return;
    const tecla = (e: KeyboardEvent) => e.key === "Enter" && !(e.target instanceof HTMLButtonElement) && empurrar.current();
    window.addEventListener("keydown", tecla);
    return () => window.removeEventListener("keydown", tecla);
  }, [situacao]);

  return (
    <section className="tv-palco">
      <div className="tv-cortina tv-cortina-e" aria-hidden>
        <span className="tv-vela" />
        <Voando voos={plateia.voos} lado="e" />
      </div>
      {/* Lugar do vídeo: o player fica por cima, fora desta cena. */}
      <div className="tv-video" />
      <div className="tv-cortina tv-cortina-d" aria-hidden>
        <span className="tv-vela" />
        <Voando voos={plateia.voos} lado="d" />
      </div>
      <div className="tv-placa tv-cantor">
        <Rosto pedido={pedido} tamanho={84} plateia={plateia} />
        <div>
          <p className="tv-olho">{noite.pausada
              ? "Pausado"
              : microfones.length
                ? `No palco · microfone: ${microfones.join(" e ")}`
                : noite.ouvido
                  ? "No palco · bardo ouvindo"
                  : "No palco · bardo à procura de um celular"}</p>
          <p className="tv-nome">{nomesDosCantores(pedido.cantores)}</p>
          <p className="tv-linha">
            {situacao === "sem_youtube"
              ? "O YouTube não abriu nesta TV. Pule a música pelo celular ou recarregue a página."
              : segurou
                ? "O navegador segurou o som. Basta um OK, só nesta vez."
                : pedido.titulo}
          </p>
        </div>
        {segurou && (
          <button type="button" className="tv-botao tv-botao-menor" onClick={onEmpurrar} autoFocus>
            Tocar
          </button>
        )}
        {!segurou && !noite.pausada && <MedidorNaTv som={som} />}
      </div>
      <div className="tv-placa">
        <div>
          <p className="tv-olho">A seguir</p>
          <p className="tv-nome">{proximo ? nomesDosCantores(proximo.cantores) : "Quem se arrisca?"}</p>
          <p className="tv-linha">
            {proximo ? `${proximo.titulo}${esperando > 1 ? ` · ${esperando} na fila` : ""}` : "Peça uma música pelo celular."}
          </p>
        </div>
      </div>
      <div className="tv-placa tv-placa-qr">
        {endereco && <Qr className="tv-qr" texto={`${endereco}/karaoke`} rotulo="QR code para pedir música" />}
      </div>
    </section>
  );
}

function Espera({ noite, endereco }: { noite: Noite; endereco: string }) {
  const [parada, setParada] = useState(0);
  const [frases] = useState(() => embaralhar(FRASES_PALCO_VAZIO));
  useEffect(() => {
    const inicio = Date.now();
    const t = setInterval(() => setParada(Math.floor((Date.now() - inicio) / 1000)), 1000);
    return () => clearInterval(t);
  }, []);
  const cena = cenaDaEspera(parada);
  const frase = frases[Math.floor(parada / 12) % frases.length];
  const colocados = ranking(noite).slice(0, 5);
  const comProblema = noite.fila.find((p) => p.problema);
  const hora = new Date().toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit", timeZone: "America/Sao_Paulo" });

  return (
    <section className={`tv-duas ${cena === "penumbra" ? "tv-penumbra" : ""}`}>
      <div>
        <p className="tv-olho">Taverna em espera{noite.anfitriao ? ` · anfitrião: ${noite.anfitriao}` : ""}</p>
        {cena === "penumbra" ? (
          <p className="tv-relogio">{hora}</p>
        ) : (
          <h1 className="tv-titulo tv-frase" key={frase}>
            {frase}
          </h1>
        )}
        {cena !== "penumbra" && colocados.length > 0 && (
          <div className="tv-ranking-solto">
            <p className="tv-olho">Ranking da noite</p>
            <ListaRanking colocados={colocados.slice(0, 3)} />
          </div>
        )}
        <p className="tv-texto">
          {comProblema
            ? `“${comProblema.titulo}” não toca fora do YouTube. ${nomesDosCantores(comProblema.cantores)}, escolha outra versão no celular.`
            : `Aponte a câmera para o QR code e peça ${noite.cantadas.length ? "a próxima" : "a primeira"} música.`}
        </p>
      </div>
      {endereco && <Qr className="tv-qr tv-qr-grande" texto={`${endereco}/karaoke`} rotulo="QR code para pedir música" />}
    </section>
  );
}

function Despedida({ noite }: { noite: Noite }) {
  const n = noite.cantadas.length;
  const podio = ranking(noite).slice(0, 3);
  return (
    <section className="tv-centro">
      <p className="tv-olho">As velas se apagam</p>
      <h1 className="tv-titulo">Fim da noite de karaokê</h1>
      <p className="tv-texto">
        {n === 0
          ? "Ninguém cantou, e o fantasma da adega agradece o silêncio."
          : `${n} ${n === 1 ? "música cantada" : "músicas cantadas"}. O taverneiro nunca mais será o mesmo.`}
      </p>
      {podio.length > 0 && (
        <div className="tv-pergaminho">
          <p className="tv-olho">Pódio da noite</p>
          <ListaRanking colocados={podio} />
        </div>
      )}
      <p className="tv-miudo">Esta TV já não tem acesso à noite.</p>
    </section>
  );
}
