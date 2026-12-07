"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";

import { efeitoAtivo } from "@/lib/efeitos";

const CHAVE = "taverna:recolhidos";
const MARCA = "data-lacre";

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
 * Efeito "Recolher cards com lacre" (decisão 122): põe um lacre de cera na borda de cada card
 * com título e conteúdo; tocar recolhe ou abre o conteúdo. O aparelho lembra o que ficou fechado
 * (por tela e título). Cards dentro de outro card e o banner da aventura ficam de fora.
 */
export function CardsRecolhiveis() {
  const caminho = usePathname();

  useEffect(() => {
    if (efeitoAtivo("recolher") !== "lacre") return;
    const main = document.querySelector("main");
    if (!main) return;
    const tela = caminho.replace(/[0-9a-f]{8}-[0-9a-f-]{27}/gi, ":id");

    const preparar = () => {
      const recolhidos = lerRecolhidos();
      main.querySelectorAll<HTMLElement>('[data-slot="card"]').forEach((card) => {
        if (card.hasAttribute(MARCA) || card.parentElement?.closest('[data-slot="card"]')) return;
        const titulo = card.querySelector(':scope > [data-slot="card-header"] [data-slot="card-title"]');
        if (!titulo || !card.querySelector(':scope > [data-slot="card-content"]')) return;
        const chave = `${tela}|${titulo.textContent?.trim().slice(0, 80)}`;
        card.setAttribute(MARCA, "");
        const botao = document.createElement("button");
        botao.type = "button";
        botao.className = "lacre-recolher";
        botao.innerHTML = '<span aria-hidden="true">⚜</span>';
        const aplicar = (fechado: boolean) => {
          card.toggleAttribute("data-recolhido", fechado);
          botao.setAttribute("aria-expanded", String(!fechado));
          botao.setAttribute("aria-label", `${fechado ? "Abrir" : "Recolher"} ${titulo.textContent?.trim() ?? "card"}`);
          botao.title = fechado ? "Abrir" : "Recolher";
        };
        aplicar(recolhidos.has(chave));
        botao.addEventListener("click", () => {
          const atuais = lerRecolhidos();
          const fechar = !card.hasAttribute("data-recolhido");
          if (fechar) atuais.add(chave);
          else atuais.delete(chave);
          guardar(atuais);
          aplicar(fechar);
        });
        card.appendChild(botao);
      });
    };

    preparar();
    const obs = new MutationObserver(() => preparar());
    obs.observe(main, { childList: true, subtree: true });
    return () => obs.disconnect();
  }, [caminho]);

  return null;
}
