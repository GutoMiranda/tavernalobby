/** Tipos de aviso no Discord que o Mestre liga e desliga (Salão do Mestre → Discord). */
export const TIPOS_AVISO_DISCORD = [
  { id: "pedido_entrada", rotulo: "Pedido de entrada", dica: "Alguém pediu para entrar na taverna." },
  { id: "membro_aprovado", rotulo: "Novo membro", dica: "O Mestre aprovou a entrada de alguém." },
  { id: "nova_aventura", rotulo: "Nova aventura", dica: "Uma aventura nova entrou no quadro de missões." },
  { id: "deposito", rotulo: "Depósito no baú", dica: "Um depósito foi confirmado, com o total guardado." },
  { id: "meta_batida", rotulo: "Meta do baú batida", dica: "O baú chegou à meta." },
  { id: "nova_estalagem", rotulo: "Nova estalagem", dica: "Alguém sugeriu uma hospedagem." },
  { id: "estalagem_definida", rotulo: "Estalagem definida", dica: "A hospedagem foi decidida." },
  {
    id: "estalagem_disponibilidade",
    rotulo: "Estalagem indisponível ou de volta",
    dica: "Uma hospedagem deixou de estar disponível nas datas ou voltou a ser opção.",
  },
  { id: "data_definida", rotulo: "Data definida", dica: "A data da aventura foi fechada." },
  { id: "voto_data", rotulo: "Votos nas datas", dica: "Alguém votou nas datas pela primeira vez." },
  { id: "voto_estalagem", rotulo: "Votos nas estalagens", dica: "Alguém reagiu às estalagens pela primeira vez." },
  { id: "presenca", rotulo: "Presença", dica: "Alguém confirmou que vai (ou que não vai)." },
  {
    id: "conquista_lendaria",
    rotulo: "Conquista lendária",
    dica: "Alguém desbloqueou uma conquista lendária (as antigas, ganhas de uma vez ao abrir o Salão, não avisam).",
  },
] as const;

export type TipoAvisoDiscord = (typeof TIPOS_AVISO_DISCORD)[number]["id"];

export const IDS_AVISO_DISCORD: TipoAvisoDiscord[] = TIPOS_AVISO_DISCORD.map((t) => t.id);

/** Intervalos oferecidos para o resumo (0 = desligado). */
export const INTERVALOS_RESUMO = [0, 1, 2, 3, 5, 7, 10, 14, 15, 30] as const;

/** Só os tipos conhecidos, sem repetir. */
export function tiposValidos(lista: unknown[]): TipoAvisoDiscord[] {
  const ok = new Set<string>(IDS_AVISO_DISCORD);
  return [...new Set(lista.map(String).filter((t) => ok.has(t)))] as TipoAvisoDiscord[];
}

/**
 * O resumo sai quando nunca foi enviado ou quando já passaram N dias (com 1 hora de folga,
 * porque o agendamento da Vercel pode rodar alguns minutos antes ou depois).
 */
export function resumoVencido(intervaloDias: number, ultimoEnvio: string | null, agora: Date = new Date()): boolean {
  if (!intervaloDias || intervaloDias <= 0) return false;
  if (!ultimoEnvio) return true;
  const passou = agora.getTime() - Date.parse(ultimoEnvio);
  return passou >= intervaloDias * 86_400_000 - 3_600_000;
}
