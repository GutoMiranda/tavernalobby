"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import { lerLeva, REACOES, reacoesLiberadas, type TipoReacao } from "@/lib/karaoke/plateia";
import type { Noite } from "@/lib/karaoke/regras";

import { useOuvirPlateia } from "./canal";

export type Voo = { id: number; tipo: TipoReacao; lado: "e" | "d"; x: number; espera: number };
export type Mancha = { id: number; emoji: string; x: number; y: number; giro: number };
export type Plateia = { voos: Voo[]; manchas: Mancha[]; tomates: number };

const NADA: Plateia = { voos: [], manchas: [], tomates: 0 };
/** Muita coisa voando ao mesmo tempo trava o navegador de uma TV simples. */
const MAX_VOOS = 24;
const MAX_MANCHAS = 7;
const DURACAO = 2600;
const QUEDA = 900;

/** Reações que chegam dos celulares para a música do palco. */
export function useReacoes(noite: Noite | null): Plateia {
  const [plateia, setPlateia] = useState(NADA);
  const contador = useRef(0);
  const relogios = useRef(new Set<ReturnType<typeof setTimeout>>());
  const atual = noite?.atual;
  const id = atual?.id;

  useEffect(() => {
    const todos = relogios.current;
    return () => {
      todos.forEach(clearTimeout);
      todos.clear();
      setPlateia(NADA);
    };
  }, [id]);

  const depois = useCallback((ms: number, f: () => void) => {
    const t = setTimeout(() => {
      relogios.current.delete(t);
      f();
    }, ms);
    relogios.current.add(t);
  }, []);

  useOuvirPlateia(noite?.canal, (corpo) => {
    const leva = lerLeva(corpo);
    if (!leva || !atual || leva.pedido !== atual.id) return;
    const pode = reacoesLiberadas(noite?.zoeiras !== false, !!atual.timido);
    const novos = leva.reacoes
      .filter((t) => pode.includes(t))
      .map((tipo, i): Voo => {
        const n = ++contador.current;
        return { id: n, tipo, lado: n % 2 ? "e" : "d", x: Math.random() * 100, espera: i * 140 };
      });
    if (!novos.length) return;
    setPlateia((p) => ({ ...p, voos: [...p.voos, ...novos].slice(-MAX_VOOS) }));
    for (const v of novos) {
      depois(v.espera + DURACAO, () => setPlateia((p) => ({ ...p, voos: p.voos.filter((o) => o.id !== v.id) })));
      if (!REACOES[v.tipo].voa) continue;
      // Chegou: suja o avatar de quem canta.
      depois(v.espera + QUEDA, () =>
        setPlateia((p) => ({
          ...p,
          tomates: p.tomates + 1,
          manchas: [
            ...p.manchas,
            { id: v.id, emoji: REACOES[v.tipo].emoji, x: Math.random() * 70, y: Math.random() * 60, giro: Math.random() * 360 },
          ].slice(-MAX_MANCHAS),
        })),
      );
    }
  });
  return plateia;
}

/** Reações voando numa área. Sem `lado`, mostra todas (entre as músicas, na tela inteira). */
export function Voando({ voos, lado }: { voos: Voo[]; lado?: "e" | "d" }) {
  return (
    <span className="tv-voos" aria-hidden>
      {voos
        // O que é arremessado cai sempre pela esquerda, em cima da placa do cantor.
        .filter((v) => !lado || (REACOES[v.tipo].voa ? "e" : v.lado) === lado)
        .map((v) => (
          <span
            key={v.id}
            className={REACOES[v.tipo].voa ? "tv-voo tv-voo-cai" : "tv-voo"}
            style={{ left: `${v.x * (lado ? 0.55 : 0.94)}%`, animationDelay: `${v.espera}ms` }}
          >
            {REACOES[v.tipo].emoji}
          </span>
        ))}
    </span>
  );
}

/** Tomates e afins grudados no avatar. */
export function Manchas({ manchas }: { manchas: Mancha[] }) {
  return (
    <span className="tv-manchas" aria-hidden>
      {manchas.map((m) => (
        <span key={m.id} style={{ left: `${m.x}%`, top: `${m.y}%`, transform: `rotate(${m.giro}deg)` }}>
          {m.emoji}
        </span>
      ))}
    </span>
  );
}
