"use client";

import { type RefObject, useEffect, useRef, useState } from "react";

import { type Captacao, captacaoDe, nivelDoSom } from "@/lib/karaoke/robo";
import { lerSom, type Som } from "@/lib/karaoke/voz";

/** Situação do som, com memória curta: uma pausa entre versos não conta como microfone sem som. */
function useCaptacao(nivel: number): Captacao {
  const [captacao, setCaptacao] = useState<Captacao>("captando");
  const vistos = useRef<{ nivel: number; em: number }[]>([]);
  const agora = useRef(nivel);
  useEffect(() => {
    agora.current = nivel;
    vistos.current.push({ nivel, em: Date.now() });
  }, [nivel]);
  useEffect(() => {
    const t = setInterval(() => {
      const limite = Date.now() - 4000;
      vistos.current = vistos.current.filter((v) => v.em >= limite);
      setCaptacao(captacaoDe(Math.max(agora.current, ...vistos.current.map((v) => v.nivel))));
    }, 500);
    return () => clearInterval(t);
  }, []);
  return captacao;
}

const NO_CELULAR: Record<Captacao, string> = {
  captando: "Microfone captando o som",
  baixo: "Som baixo. Chegue o celular mais perto de quem canta",
  nada: "Nenhum som chegando no microfone",
};

/** Celular: barra que acompanha o som e a situação por escrito. */
export function MedidorDeSom({ volume }: { volume: number }) {
  const nivel = nivelDoSom(volume);
  const captacao = useCaptacao(nivel);
  const porcento = Math.round(nivel * 100);
  return (
    <div className="flex flex-col gap-2">
      <p role="status" className={`font-bold ${captacao === "captando" ? "text-bottle" : "text-alert"}`}>
        {NO_CELULAR[captacao]}
      </p>
      <div
        role="meter"
        aria-label="Som captado pelo microfone"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={porcento}
        className="h-5 overflow-hidden rounded-full border border-border bg-surface"
      >
        <div className="h-full bg-gold transition-[width] duration-150" style={{ width: `${porcento}%` }} />
      </div>
    </div>
  );
}

/** Celular: conta para a TV a altura do som, duas vezes por segundo. Só um número: o áudio não sai daqui. */
export function useMandarSom(enviar: (evento: string, corpo: object) => void, ligado: boolean, volume: number) {
  const pico = useRef(0);
  useEffect(() => {
    pico.current = Math.max(pico.current, volume);
  }, [volume]);
  useEffect(() => {
    if (!ligado) return;
    const id = Math.random().toString(36).slice(2, 10);
    const t = setInterval(() => {
      enviar("som", { id, nivel: Math.round(nivelDoSom(pico.current) * 100) / 100 });
      pico.current = 0;
    }, 500);
    return () => clearInterval(t);
  }, [enviar, ligado]);
}

const NA_TV: Record<Captacao, string> = {
  captando: "Microfone captando",
  baixo: "Som baixo: chegue mais perto",
  nada: "Sem som no microfone",
};
/** Altura de cada barra em relação ao som: o meio sobe mais. */
const BARRAS = [0.45, 0.7, 0.9, 1, 0.8, 1, 0.9, 0.7, 0.45];

/**
 * TV: barras que sobem com o som que o celular está captando. Guarda o próprio estado para não redesenhar o
 * palco inteiro. Sem notícia de nenhum celular, não mostra nada.
 */
export function MedidorNaTv({ som }: { som: RefObject<((corpo: unknown) => void) | null> }) {
  const [nivel, setNivel] = useState<number | null>(null);
  const celulares = useRef(new Map<string, Som & { em: number }>());
  useEffect(() => {
    const vistos = celulares.current;
    const mostrar = () => {
      const limite = Date.now() - 3000;
      vistos.forEach((c, id) => c.em < limite && vistos.delete(id));
      // Num dueto com dois celulares, vale o mais alto.
      setNivel(vistos.size ? Math.max(...[...vistos.values()].map((c) => c.nivel)) : null);
    };
    som.current = (corpo) => {
      const s = lerSom(corpo);
      if (!s || (!vistos.has(s.id) && vistos.size >= 4)) return;
      vistos.set(s.id, { ...s, em: Date.now() });
      mostrar();
    };
    const t = setInterval(mostrar, 1000);
    return () => {
      som.current = null;
      clearInterval(t);
    };
  }, [som]);
  return nivel == null ? null : <Barras nivel={nivel} />;
}

function Barras({ nivel }: { nivel: number }) {
  const captacao = useCaptacao(nivel);
  return (
    <div className={`tv-som tv-som-${captacao}`} role="status">
      <span className="tv-som-barras" aria-hidden>
        {BARRAS.map((b, i) => (
          <i key={i} style={{ transform: `scaleY(${Math.max(0.08, nivel * b)})` }} />
        ))}
      </span>
      {NA_TV[captacao]}
    </div>
  );
}
