import type { Workbook, Worksheet } from "exceljs";

import {
  CABECALHO_CUSTO,
  CABECALHOS,
  type Celula,
  type ItemExistente,
  LIMITE_LINHAS,
  linhaExportacao,
} from "@/lib/armazem-planilha";
import { CATEGORIAS_ARMAZEM, custosDoArmazem, UNIDADES_ARMAZEM } from "@/lib/finance/armazem";

/**
 * Gera e lê a planilha .xlsx do Armazém com a ExcelJS, carregada só quando alguém usa a planilha
 * (não pesa no carregamento da página). Funciona no navegador e no Node (testes).
 */

async function novaPasta(): Promise<Workbook> {
  const ExcelJS = (await import("exceljs")).default;
  const wb = new ExcelJS.Workbook();
  wb.creator = "Taverna O Lobby";
  return wb;
}

const FORMATO_REAIS = '"R$" #,##0.00';
const FORMATO_QTD = "#,##0.##";

/** Aba "Lista" com cabeçalho, larguras, formatos e listas suspensas (Categoria, Unidade, Alcoólico). */
function montarLista(wb: Workbook, comCusto: boolean): Worksheet {
  const ws = wb.addWorksheet("Lista", { views: [{ state: "frozen", ySplit: 1 }] });
  // Listas da validação numa aba escondida: evita o limite de 255 caracteres da lista direta.
  const listas = wb.addWorksheet("Listas", { state: "veryHidden" });
  CATEGORIAS_ARMAZEM.forEach((c, i) => (listas.getCell(i + 1, 1).value = c));
  UNIDADES_ARMAZEM.forEach((u, i) => (listas.getCell(i + 1, 2).value = u.id));

  ws.columns = [
    { header: CABECALHOS[0], width: 32 },
    { header: CABECALHOS[1], width: 24 },
    { header: CABECALHOS[2], width: 12 },
    { header: CABECALHOS[3], width: 22, style: { numFmt: FORMATO_REAIS } },
    { header: CABECALHOS[4], width: 13, style: { numFmt: FORMATO_QTD } },
    { header: CABECALHOS[5], width: 26, style: { numFmt: FORMATO_QTD } },
    { header: CABECALHOS[6], width: 19 },
    ...(comCusto ? [{ header: CABECALHO_CUSTO, width: 30, style: { numFmt: FORMATO_REAIS } }] : []),
  ];
  const cab = ws.getRow(1);
  cab.font = { bold: true, color: { argb: "FFFFFFFF" } };
  cab.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF5B3A1E" } };
  cab.alignment = { vertical: "middle", wrapText: true };
  cab.height = 30;

  const categorias = `Listas!$A$1:$A$${CATEGORIAS_ARMAZEM.length}`;
  const unidades = `Listas!$B$1:$B$${UNIDADES_ARMAZEM.length}`;
  for (let r = 2; r <= LIMITE_LINHAS + 1; r++) {
    ws.getCell(r, 2).dataValidation = { type: "list", allowBlank: true, formulae: [categorias] };
    ws.getCell(r, 3).dataValidation = {
      type: "list",
      allowBlank: true,
      formulae: [unidades],
      showErrorMessage: true,
      errorTitle: "Unidade",
      error: "Escolha uma unidade da lista.",
    };
    ws.getCell(r, 7).dataValidation = { type: "list", allowBlank: true, formulae: ['"Sim,Não"'] };
  }
  return ws;
}

function montarAjuda(wb: Workbook) {
  const ws = wb.addWorksheet("Como preencher");
  ws.getColumn(1).width = 110;
  const linhas = [
    "Como preencher a lista do Armazém",
    "",
    "• Uma linha por item, na aba “Lista”. Não mude os títulos da primeira linha.",
    "  Exemplo: Picanha | Carnes | kg | 69,90 | 3 | 0,4 | Não",
    "• Item: nome do produto (obrigatório). Ex.: Picanha, Cerveja lata, Carvão.",
    "• Categoria: escolha na lista (pode ficar vazia).",
    "• Unidade: escolha na lista (kg, L, lata, pacote...). Vazia = unidade.",
    "• Preço por unidade (R$): quanto custa 1 unidade. Ex.: 69,90. O custo total é calculado pelo site (preço × quantidade).",
    "• Quantidade: quanto comprar. Ex.: 8,5. Pode ficar vazia e ser preenchida depois pela sugestão do site.",
    "• Consumo por pessoa por dia: opcional. Ex.: 0,4 kg de carne. O site usa para sugerir a quantidade.",
    "• Alcoólico: Sim ou Não. Bebida alcoólica só é dividida entre quem marcou que bebe.",
    "",
    "Ao importar, o site mostra uma prévia antes de gravar. Se um item já existir na lista (mesmo nome),",
    "ele pergunta se é para substituir pelos valores do arquivo ou manter o que está no site.",
    "Importar nunca apaga itens. A coluna de custo total do arquivo exportado é só para consulta e não é importada.",
    `Limite: ${LIMITE_LINHAS} itens por arquivo.`,
  ];
  linhas.forEach((t, i) => (ws.getCell(i + 1, 1).value = t));
  ws.getCell(1, 1).font = { bold: true, size: 14 };
}

async function baixar(wb: Workbook, nomeArquivo: string) {
  const buffer = await wb.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = nomeArquivo;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Modelo vazio (o exemplo fica na aba "Como preencher", para não ser importado sem querer). */
export async function gerarModelo(): Promise<Workbook> {
  const wb = await novaPasta();
  montarLista(wb, false);
  montarAjuda(wb);
  return wb;
}

/** Lista atual, com o custo total de cada item e um resumo dos totais. */
export async function gerarExportacao(itens: ItemExistente[]): Promise<Workbook> {
  const wb = await novaPasta();
  const ws = montarLista(wb, true);
  // getRow em vez de addRow: as listas suspensas já "ocupam" as linhas 2 a 501.
  itens.forEach((i, n) => {
    ws.getRow(n + 2).values = linhaExportacao(i);
  });

  const { alimentacaoCentavos, alcoolCentavos } = custosDoArmazem(itens);
  const resumo = wb.addWorksheet("Resumo");
  resumo.columns = [{ width: 32 }, { width: 18, style: { numFmt: FORMATO_REAIS } }];
  resumo.addRows([
    ["Resumo do Armazém", null],
    ["Total", (alimentacaoCentavos + alcoolCentavos) / 100],
    ["Comida e bebidas sem álcool", alimentacaoCentavos / 100],
    ["Bebidas alcoólicas", alcoolCentavos / 100],
    ["Itens", itens.length],
  ]);
  resumo.getCell("B5").numFmt = "0";
  resumo.getCell("A1").font = { bold: true, size: 14 };
  montarAjuda(wb);
  return wb;
}

export async function baixarModelo() {
  await baixar(await gerarModelo(), "armazem-modelo.xlsx");
}

export async function baixarExportacao(itens: ItemExistente[], dataTexto: string) {
  await baixar(await gerarExportacao(itens), `armazem-lista-${dataTexto}.xlsx`);
}

/** Converte o valor de uma célula da ExcelJS (texto rico, fórmula, link...) num valor simples. */
function valorSimples(v: unknown): Celula {
  if (v == null) return null;
  if (typeof v === "string" || typeof v === "number" || typeof v === "boolean") return v;
  if (v instanceof Date) return null;
  if (typeof v === "object") {
    const o = v as Record<string, unknown>;
    if ("result" in o) return valorSimples(o.result);
    if (Array.isArray(o.richText)) return (o.richText as { text: string }[]).map((p) => p.text).join("");
    if (typeof o.text === "string") return o.text;
  }
  return null;
}

/** Lê a aba "Lista" (ou a primeira aba visível) como linhas de valores simples. */
export async function lerPlanilha(dados: ArrayBuffer): Promise<Celula[][] | { erroGeral: string }> {
  const wb = await novaPasta();
  try {
    await wb.xlsx.load(dados);
  } catch {
    return { erroGeral: "Não consegui abrir o arquivo. Use um .xlsx (Excel ou Google Planilhas › Baixar › .xlsx)." };
  }
  const ws = wb.getWorksheet("Lista") ?? wb.worksheets.find((w) => w.state === "visible");
  if (!ws) return { erroGeral: "A planilha não tem nenhuma aba com itens." };
  if (ws.actualRowCount > LIMITE_LINHAS + 1) {
    return { erroGeral: `O arquivo tem mais de ${LIMITE_LINHAS} itens. Divida em arquivos menores.` };
  }
  const linhas: Celula[][] = [];
  for (let r = 1; r <= ws.rowCount; r++) {
    const row = ws.getRow(r);
    const celulas: Celula[] = [];
    for (let c = 1; c <= 8; c++) celulas.push(valorSimples(row.getCell(c).value));
    linhas.push(celulas);
  }
  return linhas;
}
