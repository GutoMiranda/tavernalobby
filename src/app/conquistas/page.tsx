import type { Metadata } from "next";

import { Brasao } from "@/components/conquistas/brasao";
import { SalaoTrofeus } from "@/components/conquistas/salao-trofeus";
import { Dica } from "@/components/dica";
import { exigirMembro } from "@/lib/auth";
import { NIVEIS, type NivelConquista } from "@/lib/conquistas/catalogo";
import { carregarSalao } from "@/lib/conquistas/dados";

export const metadata: Metadata = { title: "Conquistas" };
export const dynamic = "force-dynamic";

const ICONE_NIVEL: Record<NivelConquista, string> = {
  bronze: "M4 5h16v11H10l-4.5 4V16H4z",
  prata: "M12 3a9 9 0 1 1 0 18a9 9 0 1 1 0-18 M15.5 8.5l-2 5-5 2 2-5z",
  ouro: "M4 18.5h16 M5 15.5L4 7.5l5 4 3-6.5 3 6.5 5-4-1 8z",
  lendaria: "M12 3.5l2.6 5.4 5.9.8-4.3 4.1 1 5.9L12 16.9l-5.2 2.8 1-5.9-4.3-4.1 5.9-.8z",
};

export default async function ConquistasPage() {
  const { supabase, pessoa } = await exigirMembro();
  const salao = await carregarSalao(supabase, pessoa.id);

  return (
    <div className="flex flex-col gap-7">
      <section className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:items-stretch">
        <div className="flex flex-col justify-center gap-2">
          <p className="text-sm font-extrabold tracking-[0.2em] text-gold uppercase">Conquistas · troféus</p>
          <h1 className="font-display text-4xl leading-none font-bold text-wood sm:text-5xl">Salão de Troféus</h1>
          <p className="max-w-xl text-muted-foreground">
            Tudo o que você já aprontou na Taverna. As que faltam mostram como conseguir; as secretas só se revelam
            quando acontecem.
            <Dica>
              As conquistas chegam sozinhas: o site percebe o que você faz (votar, confirmar, conversar…) e avisa na hora.
              As do Baú são só comemoração: depositar é opcional.
            </Dica>
          </p>
        </div>
        <div className="flex flex-col gap-3.5 rounded-2xl border border-input bg-[linear-gradient(180deg,#2a1f17,#1d1611)] p-5 shadow-[inset_0_0_0_1px_rgb(242_165_65/0.12),0_12px_30px_rgb(0_0_0/0.4)]">
          <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <span className="font-display text-6xl leading-[0.9] text-gold">{salao.feitas}</span>
            <span className="font-display text-2xl text-muted-foreground">de {salao.total} conquistas</span>
            <span className="ml-auto font-extrabold text-wood">{salao.pct}%</span>
          </div>
          <div
            role="progressbar"
            aria-label="Conquistas desbloqueadas"
            aria-valuemin={0}
            aria-valuemax={salao.total}
            aria-valuenow={salao.feitas}
            className="h-3 overflow-hidden rounded-full border border-border bg-field"
          >
            <div
              className="h-full rounded-full bg-[linear-gradient(90deg,#b36b34,var(--gold)_70%,#ffe08a)]"
              style={{ width: `${salao.pct}%` }}
            />
          </div>
          <ul className="grid grid-cols-2 gap-2 text-sm sm:grid-cols-4">
            {(Object.keys(NIVEIS) as NivelConquista[]).map((n) => (
              <li key={n} className="flex items-center gap-2">
                <Brasao nivel={n} icone={ICONE_NIVEL[n]} tamanho={26} />
                <span>
                  <b>
                    {salao.porNivel[n].feitas}/{salao.porNivel[n].total}
                  </b>{" "}
                  {NIVEIS[n].nome}
                </span>
              </li>
            ))}
          </ul>
          {salao.maisPerto?.progresso && (
            <p className="text-sm text-muted-foreground">
              Mais perto agora: <b className="text-parchment">{salao.maisPerto.nome}</b> ({salao.maisPerto.progresso.atual}{" "}
              de {salao.maisPerto.progresso.alvo})
            </p>
          )}
        </div>
      </section>

      <SalaoTrofeus secoes={salao.secoes} />
    </div>
  );
}
