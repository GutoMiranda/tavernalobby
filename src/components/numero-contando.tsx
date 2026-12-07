"use client";

import { useEffect, useRef, useState } from "react";

import { efeitoAtivo, movimentoReduzido } from "@/lib/efeitos";
import { porcentagemDaMeta } from "@/lib/finance/tesouro";
import { formatarCentavos } from "@/lib/format";

type Props = { tipo: "moeda"; centavos: number } | { tipo: "porcentagem"; parte: number; total: number };

function texto(p: Props, fracao: number): string {
  if (p.tipo === "moeda") return formatarCentavos(Math.round(p.centavos * fracao));
  return porcentagemDaMeta(Math.round(p.parte * fracao), p.total);
}

/**
 * Efeito "Números contando" (decisão 121): o valor sobe de zero até o valor exato quando aparece na tela.
 * O servidor já entrega o valor final (e é ele que o leitor de tela lê); o último quadro é sempre o exato.
 */
export function NumeroContando(props: Props) {
  const final = texto(props, 1);
  const [mostrado, setMostrado] = useState(final);
  const ref = useRef<HTMLSpanElement>(null);
  const chave = props.tipo === "moeda" ? `m${props.centavos}` : `p${props.parte}/${props.total}`;

  useEffect(() => {
    setMostrado(final);
    const el = ref.current;
    const modo = efeitoAtivo("numeros");
    if (!el || modo === "desligado" || movimentoReduzido()) return;
    const duracao = modo === "rapido" ? 500 : 1000;
    if ((props.tipo === "moeda" ? props.centavos : props.parte) <= 0) return;
    let quadro = 0;
    const obs = new IntersectionObserver(([e]) => {
      if (!e.isIntersecting) return;
      obs.disconnect();
      const inicio = performance.now();
      const passo = (agora: number) => {
        const t = Math.min(1, (agora - inicio) / duracao);
        const suave = 1 - (1 - t) ** 3;
        setMostrado(t >= 1 ? final : texto(props, suave));
        if (t < 1) quadro = requestAnimationFrame(passo);
      };
      setMostrado(texto(props, 0));
      quadro = requestAnimationFrame(passo);
    });
    obs.observe(el);
    return () => {
      obs.disconnect();
      cancelAnimationFrame(quadro);
    };
    // A animação recomeça só quando o valor muda.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chave]);

  return (
    <span ref={ref} className="tabular-nums">
      <span aria-hidden>{mostrado}</span>
      <span className="sr-only">{final}</span>
    </span>
  );
}
