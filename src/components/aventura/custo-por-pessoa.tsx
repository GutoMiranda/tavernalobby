import { formatarCentavos } from "@/lib/format";
import { type CustoAtual, type LinhaCusto } from "@/lib/custo-estalagem";

/** Tabela de custo por adulto (10 a 16) e a linha com os confirmados de agora. */
export function CustoPorPessoa({ tabela, atual }: { tabela: LinhaCusto[]; atual: CustoAtual | null }) {
  return (
    <div className="rounded-md border border-border bg-surface p-2 text-sm">
      <p className="font-medium">Custo por adulto (período todo)</p>
      <p className="mt-1 rounded-md bg-bottle/10 px-2 py-1.5">
        {atual ? (
          <>
            Com os <strong>{atual.adultos}</strong> {atual.adultos === 1 ? "adulto confirmado" : "adultos confirmados"}{" "}
            agora: <strong className="text-bottle">{formatarCentavos(atual.periodoTodoCentavos)}</strong> cada
            {atual.temQuemFicaMenos && (
              <span className="text-muted-foreground"> (quem fica menos dias paga menos)</span>
            )}
          </>
        ) : (
          <span className="text-muted-foreground">Ninguém confirmou presença ainda.</span>
        )}
      </p>
      <dl className="mt-2 grid grid-cols-[repeat(auto-fill,minmax(6.5rem,1fr))] gap-1 text-center">
        {tabela.map((l) => (
          <div key={l.adultos} className="rounded bg-muted/60 px-1 py-1">
            <dt className="text-xs text-muted-foreground">{l.adultos} pessoas</dt>
            <dd className="font-medium whitespace-nowrap tabular-nums">{formatarCentavos(l.centavos)}</dd>
          </div>
        ))}
      </dl>
      <p className="mt-1 text-xs text-muted-foreground">
        Crianças não pagam. Muda sozinho conforme o pessoal confirma em Presença.
      </p>
    </div>
  );
}
