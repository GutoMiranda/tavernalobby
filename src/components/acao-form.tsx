"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { useFormStatus } from "react-dom";

import { Button } from "@/components/ui/button";
import { vibrar } from "@/lib/efeitos";
import type { EstadoAcao } from "@/lib/erros";
import { cn } from "@/lib/utils";

type Props = {
  action: (estado: EstadoAcao, dados: FormData) => Promise<EstadoAcao>;
  children?: React.ReactNode;
  textoBotao: string;
  textoEnviando?: string;
  variante?: React.ComponentProps<typeof Button>["variant"];
  tamanho?: React.ComponentProps<typeof Button>["size"];
  className?: string;
  limparAoConcluir?: boolean;
  /** Chamado a cada sucesso (ex.: fechar a gaveta). */
  aoConcluir?: () => void;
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
  aoConcluir,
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
      aoConcluir?.();
    }
    // aoConcluir de propósito fora das dependências: só reage a um resultado novo.
    // eslint-disable-next-line react-hooks/exhaustive-deps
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
