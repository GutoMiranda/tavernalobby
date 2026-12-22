"use client";

import { type RefObject, useEffect, useRef, useState } from "react";

import { type Posicao, Ritmo, segundoDaTv } from "@/lib/karaoke/voz";

import { carregarApi, type Player } from "./video-youtube";

const TOCANDO = 1;
const PAUSADO = 2;

/**
 * A música tocando neste celular, para sair na mesma caixa que a voz. Começa muda, alinha com a TV e só então solta
 * o som; a TV abaixa em seguida. Se algo falhar, a TV continua com o som dela.
 */
export function MusicaDoCelular({
  musica,
  receber,
  diferenca,
  desvio,
  onTocando,
}: {
  musica: { pedido: string; video_id: string } | null;
  /** Preenchido aqui: quem recebe as mensagens da TV chama a cada posição. */
  receber: RefObject<((p: Posicao) => void) | null>;
  /** Relógio da TV menos o deste celular, em ms. */
  diferenca: RefObject<number | null>;
  desvio: number;
  onTocando: (sim: boolean) => void;
}) {
  const caixa = useRef<HTMLDivElement>(null);
  const player = useRef<Player | null>(null);
  const pronto = useRef(false);
  const estado = useRef(-1);
  const soltou = useRef(false);
  const ritmo = useRef(new Ritmo());
  const carregada = useRef("");
  const ultima = useRef(0);
  const [situacao, setSituacao] = useState<"esperando" | "alinhando" | "tocando" | "segurou" | "falhou">("esperando");
  const avisar = useRef(onTocando);
  const agora = useRef({ musica, desvio });
  useEffect(() => {
    avisar.current = onTocando;
    agora.current = { musica, desvio };
  });
  useEffect(() => avisar.current(situacao === "tocando"), [situacao]);

  // Mudou o ajuste: alinha de novo.
  useEffect(() => {
    ritmo.current = new Ritmo();
  }, [desvio]);

  const pedido = musica?.pedido ?? null;
  const videoId = musica?.video_id ?? null;
  useEffect(() => {
    if (!pedido || !videoId) return;
    let vivo = true;
    ritmo.current = new Ritmo();
    soltou.current = false;
    setSituacao("alinhando");
    const carregar = (p: Player) => {
      carregada.current = pedido;
      p.mute();
      p.loadVideoById(videoId);
    };
    if (player.current && pronto.current) carregar(player.current);
    else if (!player.current) {
      carregarApi()
        .then((YT) => {
          if (!vivo || player.current || !caixa.current) return;
          const alvo = document.createElement("div");
          caixa.current.appendChild(alvo);
          player.current = new YT.Player(alvo, {
            videoId,
            width: "100%",
            height: "100%",
            playerVars: { autoplay: 1, mute: 1, playsinline: 1, rel: 0, iv_load_policy: 3, fs: 0, origin: window.location.origin },
            events: {
              onReady: (e) => {
                if (!caixa.current) return;
                pronto.current = true;
                player.current = e.target;
                const m = agora.current.musica;
                if (!m) return e.target.stopVideo();
                carregada.current = m.pedido;
                e.target.mute();
                if (m.video_id !== videoId) e.target.loadVideoById(m.video_id);
                else e.target.playVideo();
              },
              onStateChange: (e) => {
                estado.current = e.data;
                // Soltar o som fez o navegador parar o vídeo: precisa de um toque nele, uma vez só.
                if (e.data === PAUSADO && soltou.current && Date.now() - ultima.current < 2500) setSituacao("segurou");
                else if (e.data === TOCANDO && soltou.current) setSituacao("tocando");
              },
              onError: () => setSituacao("falhou"),
            },
          });
        })
        .catch(() => vivo && setSituacao("falhou"));
    }
    return () => {
      vivo = false;
      carregada.current = "";
      setSituacao("esperando");
      if (pronto.current) player.current?.stopVideo();
    };
  }, [pedido, videoId]);

  useEffect(() => {
    receber.current = (pos) => {
      const p = player.current;
      if (!p || !pronto.current || pos.pedido !== carregada.current) return;
      if (!pos.tocando) {
        if (estado.current === TOCANDO) {
          ultima.current = 0; // pausa pedida pela TV, não pelo navegador
          p.pauseVideo();
        }
        return;
      }
      ultima.current = Date.now();
      if (estado.current !== TOCANDO) {
        if (estado.current === PAUSADO) p.playVideo();
        return;
      }
      if (diferenca.current == null) return;
      const alvo = Math.max(0, segundoDaTv(pos, Date.now(), diferenca.current) + agora.current.desvio);
      const pulo = ritmo.current.passo(p.getCurrentTime() - alvo);
      if (pulo != null) p.seekTo(Math.max(0, alvo + pulo), true);
      else if (ritmo.current.firme && !soltou.current) {
        soltou.current = true;
        p.unMute();
        setSituacao("tocando");
      }
    };
    // A TV parou de responder: não deixa a música correndo sozinha.
    const t = setInterval(() => {
      if (ultima.current && Date.now() - ultima.current > 5000 && estado.current === TOCANDO) {
        ultima.current = 0;
        player.current?.pauseVideo();
        setSituacao("alinhando");
      }
    }, 1000);
    return () => {
      receber.current = null;
      clearInterval(t);
    };
  }, [receber, diferenca]);

  useEffect(() => {
    const area = caixa.current;
    return () => {
      try {
        player.current?.destroy();
      } catch {
        // O player pode ainda não ter terminado de montar.
      }
      player.current = null;
      pronto.current = false;
      area?.replaceChildren();
    };
  }, []);

  return (
    <div className="flex flex-col gap-2">
      <div
        ref={caixa}
        className={musica ? "aspect-video w-full overflow-hidden rounded-xl bg-black [&_iframe]:block [&_iframe]:size-full" : "hidden"}
      />
      <p role="status" className="text-sm text-muted-foreground">
        {
          {
            esperando: "A música toca aqui quando começar na TV.",
            alinhando: "Acertando o ritmo com a TV. O som passa para a caixa em alguns segundos.",
            tocando: "No ritmo da TV. Música e voz saem juntas por aqui.",
            segurou: "O navegador segurou o som. Toque no ▶ do vídeo acima, só nesta vez.",
            falhou: "A música não abriu neste celular. Ela continua na TV e a sua voz sai na caixa.",
          }[situacao]
        }
      </p>
    </div>
  );
}
