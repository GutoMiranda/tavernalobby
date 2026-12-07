"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { useFormStatus } from "react-dom";

import { Button } from "@/components/ui/button";
import { vibrar } from "@/lib/efeitos";
import type { EstadoAcao } from "@/lib/erros";
import { cn } from "@/lib/utils";

/** Destino de cada faísca (variação "faiscas" do efeito "botoes"). */
const FAISCAS: [number, number][] = [
  [-46, -30],
  [-20, -44],
  [12, -46],
  [42, -32],
  [58, -6],
  [44, 22],
  [-52, 8],
  [-36, 30],
  [8, 36],
  [30, 40],
];

type Props = {
  action: (estado: EstadoAcao, dados: FormData) => Promise<EstadoAcao>;
  children?: React.ReactNode;
  textoBotao: string;
  textoEnviando?: string;
  variante?: React.ComponentProps<typeof Button>["variant"];
  tamanho?: React.ComponentProps<typeof Button>["size"];
  className?: string;
  limparAoConcluir?: boolean;
};

/** Formulário de server action com botão de envio e mensagem de sucesso/erro acessível. */
export function AcaoForm({
  action,
  children,
  textoBotao,
  textoEnviando = "Salvando…",
  variante,
  tamanho,
  className,
  limparAoConcluir = false,
}: Props) {
  const [estado, executar] = useActionState(action, {});
  const formRef = useRef<HTMLFormElement>(null);
  // Cada sucesso ganha um número novo, para o selo "Feito!" (efeito "botoes", decisão 121) animar de novo.
  const [selo, setSelo] = useState(0);

  useEffect(() => {
    if (limparAoConcluir && estado.ok) formRef.current?.reset();
    if (estado.ok) {
      setSelo((n) => n + 1);
      vibrar();
    }
  }, [estado, limparAoConcluir]);

  return (
    <form ref={formRef} action={executar} className={cn("flex flex-col gap-3", className)}>
      {children}
      <div className="flex flex-wrap items-center gap-3">
        <span className="relative inline-flex">
          <BotaoEnviar texto={textoBotao} textoEnviando={textoEnviando} variante={variante} tamanho={tamanho} />
          {selo > 0 && estado.ok && (
            <span key={selo} className="selo-feito" aria-hidden>
              <span className="selo-feito-cera">✓</span>
              Feito!
            </span>
          )}
          {selo > 0 && estado.ok && (
            <span key={`f${selo}`} className="faiscas-feito" aria-hidden>
              {FAISCAS.map(([x, y], i) => (
                <span
                  key={i}
                  style={{ "--fx": `${x}px`, "--fy": `${y}px`, animationDelay: `${i * 18}ms` } as React.CSSProperties}
                />
              ))}
            </span>
          )}
        </span>
        <p role="status" aria-live="polite" className="text-sm">
          {estado.ok && <span className="text-bottle">{estado.ok}</span>}
          {estado.erro && <span className="font-medium text-alert">{estado.erro}</span>}
        </p>
      </div>
    </form>
  );
}

function BotaoEnviar({
  texto,
  textoEnviando,
  variante,
  tamanho,
}: {
  texto: string;
  textoEnviando: string;
  variante?: Props["variante"];
  tamanho?: Props["tamanho"];
}) {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" disabled={pending} variant={variante} size={tamanho}>
      {pending ? textoEnviando : texto}
    </Button>
  );
}
