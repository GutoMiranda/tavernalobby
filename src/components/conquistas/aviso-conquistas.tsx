"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { Brasao } from "@/components/conquistas/brasao";
import { NIVEIS } from "@/lib/conquistas/catalogo";
import { type Aviso, avisosParaMostrar, type Desbloqueio } from "@/lib/conquistas/salao";
import { vibrar } from "@/lib/efeitos";
import { createClient } from "@/lib/supabase/client";

const DURACAO = 6500;

type Mostrado = Aviso & { chave: string };

/**
 * Aviso de conquista, como num jogo: desliza da lateral (no celular, desce do topo), o brasão
 * "carimba", passa um brilho e saem faíscas. Some sozinho em alguns segundos; tocar abre o Salão de Troféus.
 * Chega na hora (Supabase Realtime) e também mostra, ao abrir o site, o que a pessoa ainda não viu.
 */
export function AvisoConquistas({ pessoaId }: { pessoaId: string }) {
  const supabase = useMemo(() => createClient(), []);
  const [fila, setFila] = useState<Mostrado[]>([]);
  const [sobra, setSobra] = useState(0);
  const total = useRef(0);
  const processadas = useRef(new Set<string>());

  const mostrar = useCallback(
    async (novas: Desbloqueio[]) => {
      const ineditas = novas.filter((n) => !processadas.current.has(n.achievement_id));
      if (ineditas.length === 0) return;
      ineditas.forEach((n) => processadas.current.add(n.achievement_id));
      const { avisos, sobra: resto } = avisosParaMostrar(ineditas, total.current);
      setFila((f) => [...f, ...avisos.map((a, i) => ({ ...a, chave: `${Date.now()}-${i}` }))].slice(-3));
      setSobra(resto);
      if (avisos.length) vibrar();
      await supabase
        .from("person_achievements")
        .update({ seen_at: new Date().toISOString() })
        .eq("person_id", pessoaId)
        .in(
          "achievement_id",
          ineditas.map((n) => n.achievement_id),
        );
    },
    [pessoaId, supabase],
  );

  useEffect(() => {
    let vivo = true;
    (async () => {
      const [{ count }, { data }] = await Promise.all([
        supabase
          .from("person_achievements")
          .select("achievement_id", { count: "exact", head: true })
          .eq("person_id", pessoaId),
        supabase
          .from("person_achievements")
          .select("achievement_id, unlocked_at, retroativa, seen_at")
          .eq("person_id", pessoaId)
          .is("seen_at", null)
          .returns<Desbloqueio[]>(),
      ]);
      if (!vivo) return;
      total.current = count ?? 0;
      if (data?.length) await mostrar(data);
    })().catch(() => undefined);

    const canal = supabase
      .channel(`conquistas-${pessoaId}`)
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "person_achievements", filter: `person_id=eq.${pessoaId}` },
        (msg) => {
          total.current += 1;
          mostrar([msg.new as Desbloqueio]).catch(() => undefined);
        },
      )
      .subscribe();
    return () => {
      vivo = false;
      supabase.removeChannel(canal);
    };
  }, [mostrar, pessoaId, supabase]);

  const fechar = useCallback((chave: string) => setFila((f) => f.filter((a) => a.chave !== chave)), []);

  useEffect(() => {
    if (fila.length === 0) {
      setSobra(0);
      return;
    }
    const t = setTimeout(() => fechar(fila[0].chave), DURACAO);
    return () => clearTimeout(t);
  }, [fila, fechar]);

  if (fila.length === 0) return null;

  return (
    <div className="avisos-conquista" role="region" aria-label="Conquistas desbloqueadas">
      {fila.map((a) => (
        <CartaoAviso key={a.chave} aviso={a} aoFechar={() => fechar(a.chave)} />
      ))}
      {sobra > 0 && (
        <Link href="/conquistas" className="aviso-conquista-sobra">
          e mais {sobra} {sobra === 1 ? "conquista" : "conquistas"}
        </Link>
      )}
    </div>
  );
}

function CartaoAviso({ aviso, aoFechar }: { aviso: Mostrado; aoFechar: () => void }) {
  const lendaria = aviso.tipo === "conquista" && aviso.conquista.nivel === "lendaria";
  return (
    <div
      className="aviso-conquista"
      data-nivel={aviso.tipo === "conquista" ? aviso.conquista.nivel : "ouro"}
      role="status"
    >
      <span className="aviso-conquista-brilho" aria-hidden />
      <Link
        href="/conquistas"
        onClick={aoFechar}
        className="flex min-w-0 flex-1 items-center gap-3.5 focus-visible:outline-none"
      >
        <span className="aviso-conquista-selo relative">
          {aviso.tipo === "conquista" ? (
            <Brasao nivel={aviso.conquista.nivel} icone={aviso.conquista.icone} tamanho={60} />
          ) : (
            <Brasao
              nivel="ouro"
              icone="M12 3.5l2.6 5.4 5.9.8-4.3 4.1 1 5.9L12 16.9l-5.2 2.8 1-5.9-4.3-4.1 5.9-.8z"
              tamanho={60}
            />
          )}
          <span className="aviso-conquista-faiscas" aria-hidden>
            {Array.from({ length: 7 }, (_, i) => (
              <span key={i} style={{ "--i": i } as React.CSSProperties} />
            ))}
          </span>
        </span>
        <span className="flex min-w-0 flex-col gap-0.5">
          {aviso.tipo === "conquista" ? (
            <>
              <span className="aviso-conquista-rotulo">
                {lendaria ? "Conquista lendária!" : `Conquista desbloqueada · ${NIVEIS[aviso.conquista.nivel].nome}`}
              </span>
              <span className="font-display text-[1.35rem] leading-tight text-wood">{aviso.conquista.nome}</span>
              <span className="text-sm leading-snug text-parchment/90 italic">“{aviso.conquista.frase}”</span>
              <span className="text-xs font-bold text-muted-foreground">
                {aviso.numero}ª conquista · toque para ver todas
              </span>
            </>
          ) : (
            <>
              <span className="aviso-conquista-rotulo">Salão de Troféus aberto</span>
              <span className="font-display text-[1.35rem] leading-tight text-wood">
                Você já tinha {aviso.quantidade} {aviso.quantidade === 1 ? "conquista" : "conquistas"}!
              </span>
              <span className="text-sm leading-snug text-parchment/90 italic">
                “O que você aprontou antes de contarmos também vale. Vem ver.”
              </span>
            </>
          )}
        </span>
      </Link>
      <button type="button" onClick={aoFechar} aria-label="Fechar aviso" className="aviso-conquista-fechar">
        ×
      </button>
    </div>
  );
}
