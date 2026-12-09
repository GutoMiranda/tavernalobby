/** Graus de parentesco oferecidos ao chamar alguém que já tem cadastro (dá para digitar outro). */
export const PARENTESCOS = [
  "cônjuge",
  "companheiro(a)",
  "namorado(a)",
  "filho(a)",
  "pai",
  "mãe",
  "irmão(ã)",
  "avô/avó",
  "neto(a)",
  "tio(a)",
  "sobrinho(a)",
  "primo(a)",
  "sogro(a)",
  "genro/nora",
  "cunhado(a)",
  "amigo(a)",
] as const;

/** Nome sem acentos, maiúsculas e espaços repetidos (para achar quem já tem cadastro). */
export function normalizarNome(nome: string): string {
  return nome
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Antes de criar um dependente: se já existe um membro com login e o mesmo nome em outra família,
 * devolve esse membro (para o site sugerir "Chamar quem já tem cadastro" em vez de duplicar a pessoa).
 */
export function membroComMesmoNome<T extends { name: string; household_id: string; user_id: string | null }>(
  nome: string,
  membros: T[],
  meuNucleo: string,
): T | null {
  const alvo = normalizarNome(nome);
  if (!alvo) return null;
  return membros.find((m) => m.user_id && m.household_id !== meuNucleo && normalizarNome(m.name) === alvo) ?? null;
}
