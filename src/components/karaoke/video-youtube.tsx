"use client";

import { useEffect, useRef } from "react";

type Player = { playVideo(): void; pauseVideo(): void; destroy(): void };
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
function carregarApi(): Promise<ApiYoutube> {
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

type Props = {
  videoId: string;
  pausado: boolean;
  /** Muda a cada OK no controle: tenta tocar de novo se o navegador segurou o som. */
  empurrao: number;
  onTocando: () => void;
  onFim: () => void;
  onProblema: () => void;
  onSemYoutube: () => void;
};

/** Vídeo da música. Nada fica por cima dele (regra do YouTube): os efeitos vão em volta. */
export function VideoYoutube({ videoId, pausado, empurrao, ...eventos }: Props) {
  const caixa = useRef<HTMLDivElement>(null);
  const player = useRef<Player | null>(null);
  const avisos = useRef(eventos);
  const pausa = useRef(pausado);
  useEffect(() => {
    avisos.current = eventos;
    pausa.current = pausado;
  });

  useEffect(() => {
    let vivo = true;
    let atual: Player | null = null;
    const area = caixa.current!;
    carregarApi()
      .then((YT) => {
        if (!vivo) return;
        // O YouTube troca este elemento pelo iframe dele; fica fora do controle do React.
        const alvo = document.createElement("div");
        area.appendChild(alvo);
        atual = new YT.Player(alvo, {
          videoId,
          width: "100%",
          height: "100%",
          playerVars: { autoplay: 1, playsinline: 1, rel: 0, iv_load_policy: 3, fs: 0, origin: window.location.origin },
          events: {
            onReady: (e) => {
              if (!vivo) return;
              player.current = e.target;
              if (!pausa.current) e.target.playVideo();
            },
            onStateChange: (e) => {
              if (!vivo) return;
              if (e.data === TOCANDO) avisos.current.onTocando();
              if (e.data === TERMINOU) avisos.current.onFim();
            },
            onError: () => vivo && avisos.current.onProblema(),
          },
        });
      })
      .catch(() => vivo && avisos.current.onSemYoutube());
    return () => {
      vivo = false;
      player.current = null;
      try {
        atual?.destroy();
      } catch {
        // O player pode ainda não ter terminado de montar.
      }
      area.replaceChildren();
    };
  }, [videoId]);

  useEffect(() => {
    if (pausado) player.current?.pauseVideo();
    else player.current?.playVideo();
  }, [pausado, empurrao]);

  return <div ref={caixa} className="tv-video-area" />;
}
