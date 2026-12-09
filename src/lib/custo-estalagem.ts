/**
 * Tabela de custo por pessoa de uma estalagem (pedido do dono em 09/12): quanto cada adulto paga se
 * forem 10, 11… 16 adultos, e quanto paga hoje com os adultos confirmados. Funções puras, em centavos.
 *
 * Mesma regra da Acomodação em Custos: proporcional aos dias, só adultos presentes.
 * Cada valor é arredondado ao centavo; em Custos a diferença do arredondamento vai para o núcleo do Mestre.
 */
import { diasEfetivos } from "./finance/rateio";

/** Faixa padrão de pessoas da tabela (o máximo esperado do grupo). */
export const FAIXA_PADRAO = [10, 11, 12, 13, 14, 15, 16];

export type LinhaCusto = { adultos: number; centavos: number };

export type CustoAtual = {
  adultos: number;
  /** Soma dos dias de todos os adultos confirmados. */
  diasPessoa: number;
  /** Parte de quem fica o período todo. */
  periodoTodoCentavos: number;
  /** Alguém confirmado fica menos dias (paga proporcional, e quem fica tudo paga um pouco mais). */
  temQuemFicaMenos: boolean;
};

/** Parte de cada adulto quando todos ficam o período todo: preço ÷ adultos, arredondado ao centavo. */
export function custoPorAdultoIgual(precoCentavos: number, adultos: number): number {
  if (adultos <= 0) return 0;
  return Math.round(precoCentavos / adultos);
}

export function tabelaCustoEstalagem(precoCentavos: number, faixa: number[] = FAIXA_PADRAO): LinhaCusto[] {
  return faixa.map((adultos) => ({ adultos, centavos: custoPorAdultoIgual(precoCentavos, adultos) }));
}

/**
 * Custo com os confirmados de agora. `dias` de cada adulto confirmado: null = período todo.
 * Sem período definido, conta todos como período todo (divisão igual).
 */
export function custoComConfirmados(
  precoCentavos: number,
  diasDosAdultos: (number | null)[],
  diasDoPeriodo: number | null,
): CustoAtual | null {
  if (diasDosAdultos.length === 0) return null;
  const periodo = Math.max(1, diasDoPeriodo ?? 1);
  const dias = diasDosAdultos.map((d) => (diasDoPeriodo ? diasEfetivos(d, periodo) : periodo));
  const diasPessoa = dias.reduce((s, d) => s + d, 0);
  return {
    adultos: dias.length,
    diasPessoa,
    periodoTodoCentavos: Math.round((precoCentavos * periodo) / diasPessoa),
    temQuemFicaMenos: dias.some((d) => d < periodo),
  };
}
