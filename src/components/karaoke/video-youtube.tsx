"use client";

import { type RefObject, useEffect, useRef } from "react";

export type Player = {
  playVideo(): void;
  pauseVideo(): void;
  stopVideo(): void;
  loadVideoById(id: string): void;
  mute(): void;
  unMute(): void;
  setVolume(v: number): void;
  seekTo(segundos: number, podeCarregar: boolean): void;
  getCurrentTime(): number;
  destroy(): void;
};
type ApiYoutube = {
  Player: new (
    alvo: HTMLElement,
    opcoes: {
      videoId: string;
      width: string;
      height: string;
      playerVars: Record<string, string | number>;
      events: {
        onReady(e: { target: Player }): void;
        onStateChange(e: { data: number }): void;
        onError(e: { data: number }): void;
      };
    },
  ) => Player;
};
declare global {
  interface Window {
    YT?: ApiYoutube;
    onYouTubeIframeAPIReady?: () => void;
  }
}

let carregando: Promise<ApiYoutube> | null = null;

/** Player oficial do YouTube, carregado uma vez só. */
export function carregarApi(): Promise<ApiYoutube> {
  if (window.YT?.Player) return Promise.resolve(window.YT);
  carregando ??= new Promise((resolver, recusar) => {
    window.onYouTubeIframeAPIReady = () => resolver(window.YT!);
    const s = document.createElement("script");
    s.src = "https://www.youtube.com/iframe_api";
    s.onerror = () => {
      carregando = null;
      s.remove();
      recusar(new Error("YouTube fora do ar"));
    };
    document.head.appendChild(s);
  });
  return carregando;
}

const TERMINOU = 0;
const TOCANDO = 1;
const PAUSADO = 2;
/** Tempo para o vídeo começar sozinho antes de tentar pelo caminho sem som. */
const ESPERA = 2500;

type Props = {
  /** Música do palco. Sem música, o player fica parado e escondido, mas não é desmontado. */
  musica: { pedido: string; video_id: string } | null;
  pausado: boolean;
  /** Muda a cada OK no controle: tenta tocar de novo se o navegador segurou o som. */
  empurrao: number;
  /** 0 a 100: abaixa quando a música sai na caixa de um celular. */
  volume: number;
  /** Segundo em que a música está, ou null se não está tocando. */
  posicao: RefObject<(() => number | null) | null>;
  onTocando: (pedido: string) => void;
  /** O navegador segurou o som: precisa de um OK no controle. */
  onSegurou: (pedido: string) => void;
  onFim: (pedido: string) => void;
  onProblema: (pedido: string) => void;
  onSemYoutube: () => void;
};

/**
 * Vídeo da música. Nada fica por cima dele (regra do YouTube): os efeitos vão em volta.
 *
 * O player é um só durante a noite toda: navegadores seguram som até alguém clicar, e essa permissão fica
 * com o player. Recriado a cada música, ele pediria um clique em todas.
 */
export function VideoYoutube({ musica, pausado, empurrao, volume, posicao, ...eventos }: Props) {
  const caixa = useRef<HTMLDivElement>(null);
  const player = useRef<Player | null>(null);
  const pronto = useRef(false);
  const avisos = useRef(eventos);
  const agora = useRef({ musica, pausado, volume });
  const tocandoAgora = useRef(false);
  /** A música que o player está tocando ou tentando tocar. */
  const carregada = useRef<{ pedido: string; tocou: boolean; muda: boolean } | null>(null);
  const relogio = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    avisos.current = eventos;
    agora.current = { musica, pausado, volume };
  });

  /** Manda tocar. Se o som for segurado, começa sem som (sempre permitido) e devolve o som em seguida. */
  const tocar = useRef(() => {
    const p = player.current;
    if (!p || !pronto.current || agora.current.pausado) return;
    p.playVideo();
    if (relogio.current) clearTimeout(relogio.current);
    relogio.current = setTimeout(() => {
      const c = carregada.current;
      if (!c || c.tocou || agora.current.pausado) return;
      c.muda = true;
      p.mute();
      p.playVideo();
      relogio.current = setTimeout(() => !c.tocou && avisos.current.onSegurou(c.pedido), ESPERA);
    }, ESPERA);
  });

  const pedido = musica?.pedido ?? null;
  const videoId = musica?.video_id ?? null;
  useEffect(() => {
    if (!pedido || !videoId) return;
    let vivo = true;
    carregada.current = { pedido, tocou: false, muda: false };
    if (player.current && pronto.current) {
      player.current.unMute();
      player.current.loadVideoById(videoId);
      tocar.current();
    } else if (!player.current) {
      carregarApi()
        .then((YT) => {
          if (!vivo || player.current || !caixa.current) return;
          // O YouTube troca este elemento pelo iframe dele; fica fora do controle do React.
          const alvo = document.createElement("div");
          caixa.current.appendChild(alvo);
          player.current = new YT.Player(alvo, {
            videoId,
            width: "100%",
            height: "100%",
            playerVars: { autoplay: 1, playsinline: 1, rel: 0, iv_load_policy: 3, fs: 0, origin: window.location.origin },
            events: {
              onReady: (e) => {
                if (!caixa.current) return;
                pronto.current = true;
                player.current = e.target;
                const m = agora.current.musica;
                if (!m) return e.target.stopVideo();
                // A música pode ter mudado enquanto o player carregava.
                if (m.video_id !== videoId) e.target.loadVideoById(m.video_id);
                tocar.current();
              },
              onStateChange: (e) => {
                tocandoAgora.current = e.data === TOCANDO;
                const c = carregada.current;
                if (!c) return;
                if (e.data === TOCANDO) {
                  c.tocou = true;
                  player.current?.setVolume(agora.current.volume);
                  if (c.muda) player.current?.unMute();
                  avisos.current.onTocando(c.pedido);
                } else if (e.data === PAUSADO && c.muda && !agora.current.pausado) {
                  // Devolver o som fez o navegador parar o vídeo.
                  c.tocou = false;
                  avisos.current.onSegurou(c.pedido);
                } else if (e.data === TERMINOU && c.tocou) avisos.current.onFim(c.pedido);
              },
              onError: () => carregada.current && avisos.current.onProblema(carregada.current.pedido),
            },
          });
        })
        .catch(() => vivo && avisos.current.onSemYoutube());
    }
    return () => {
      vivo = false;
      carregada.current = null;
      if (relogio.current) clearTimeout(relogio.current);
      if (pronto.current) player.current?.stopVideo();
    };
  }, [pedido, videoId]);

  useEffect(() => {
    if (pronto.current) player.current?.setVolume(volume);
  }, [volume]);

  useEffect(() => {
    posicao.current = () => (tocandoAgora.current && player.current ? player.current.getCurrentTime() : null);
    return () => {
      posicao.current = null;
    };
  }, [posicao]);

  useEffect(() => {
    if (!carregada.current || !pronto.current) return;
    if (pausado) player.current?.pauseVideo();
    else {
      // Depois de um OK, o som já pode sair direto.
      if (carregada.current.muda) player.current?.unMute();
      carregada.current.muda = false;
      tocar.current();
    }
  }, [pausado, empurrao]);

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
    <div className={musica ? "tv-video tv-video-fixo" : "tv-video tv-video-fixo tv-video-guardado"}>
      <div ref={caixa} className="tv-video-area" />
    </div>
  );
}
