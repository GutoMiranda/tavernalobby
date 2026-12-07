"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";

import { efeitoAtivo } from "@/lib/efeitos";

const CHAVE = "taverna:recolhidos";

function lerRecolhidos(): Set<string> {
  try {
    const lista = JSON.parse(localStorage.getItem(CHAVE) ?? "[]");
    return new Set(Array.isArray(lista) ? lista.filter((x) => typeof x === "string") : []);
  } catch {
    return new Set();
  }
}

function guardar(recolhidos: Set<string>) {
  // Guarda no máximo 200 cards, para o aparelho não acumular lixo.
  localStorage.setItem(CHAVE, JSON.stringify([...recolhidos].slice(-200)));
}

/**
 * Efeito "Recolher cards com lacre" (decisão 122): lacre de cera na borda de cima do card;
 * tocar recolhe ou abre o conteúdo, e o aparelho lembra o que ficou fechado (por tela e título).
 * Fica dentro do Card e só aparece depois de montar (sem diferença entre servidor e navegador).
 * Só em cards com título e conteúdo, fora de outro card e dentro do conteúdo principal.
 */
export function LacreCard() {
  const ref = useRef<HTMLButtonElement>(null);
  const caminho = usePathname();
  const [info, setInfo] = useState<{ chave: string; titulo: string } | null>(null);
  const [fechado, setFechado] = useState(false);

  useEffect(() => {
    if (efeitoAtivo("recolher") !== "lacre") return;
    const card = ref.current?.parentElement;
    if (!card || !card.closest("main") || card.parentElement?.closest('[data-slot="card"]')) return;
    const titulo = card.querySelector(':scope > [data-slot="card-header"] [data-slot="card-title"]');
    if (!titulo || !card.querySelector(':scope > [data-slot="card-content"]')) return;
    const texto = titulo.textContent?.trim().slice(0, 80) ?? "card";
    const chave = `${caminho.replace(/[0-9a-f]{8}-[0-9a-f-]{27}/gi, ":id")}|${texto}`;
    setInfo({ chave, titulo: texto });
    setFechado(lerRecolhidos().has(chave));
  }, [caminho]);

  useEffect(() => {
    ref.current?.parentElement?.toggleAttribute("data-recolhido", !!info && fechado);
  }, [info, fechado]);

  return (
    <button
      ref={ref}
      type="button"
      hidden={!info}
      className="lacre-recolher"
      aria-expanded={!fechado}
      aria-label={`${fechado ? "Abrir" : "Recolher"} ${info?.titulo ?? "card"}`}
      title={fechado ? "Abrir" : "Recolher"}
      onClick={() => {
        if (!info) return;
        const atuais = lerRecolhidos();
        if (fechado) atuais.delete(info.chave);
        else atuais.add(info.chave);
        guardar(atuais);
        setFechado(!fechado);
      }}
    >
      <span aria-hidden>⚜</span>
    </button>
  );
}
