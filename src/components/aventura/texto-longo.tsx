"use client";

import { useState } from "react";

import { cn } from "@/lib/utils";

/** A partir deste tamanho o texto ganha "ver mais" no celular. */
const LIMITE = 220;

/**
 * Texto da estalagem: no computador aparece inteiro; no celular, textos longos começam cortados em
 * 4 linhas com "ver mais" (pedido do dono em 09/12).
 */
export function TextoLongo({ texto, className }: { texto: string; className?: string }) {
  const [aberto, setAberto] = useState(false);
  const longo = texto.length > LIMITE || texto.split("\n").length > 5;
  return (
    <div className={className}>
      <p className={cn("text-sm whitespace-pre-line", longo && !aberto && "max-sm:line-clamp-4")}>{texto}</p>
      {longo && (
        <button
          type="button"
          onClick={() => setAberto((a) => !a)}
          aria-expanded={aberto}
          className="mt-1 text-sm font-medium text-bottle underline underline-offset-4 sm:hidden"
        >
          {aberto ? "ver menos" : "ver mais"}
        </button>
      )}
    </div>
  );
}
