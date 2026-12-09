import type { NivelConquista } from "@/lib/conquistas/catalogo";
import { ICONE_SECRETA } from "@/lib/conquistas/catalogo";
import { cn } from "@/lib/utils";

/** Cor do ícone em cada metal (claro, para ler no miolo escuro). */
const TINTA: Record<NivelConquista | "bloqueado", string> = {
  bronze: "#ffdcb6",
  prata: "#ffffff",
  ouro: "#fff1c2",
  lendaria: "#efe6ff",
  bloqueado: "#a8957c",
};

/**
 * Gradientes dos metais, uma vez por página (no layout). Os brasões usam url(#brasao-…).
 * Fica escondido e fora do fluxo.
 */
export function DefsBrasoes() {
  return (
    <svg width="0" height="0" aria-hidden className="absolute">
      <defs>
        <Metal id="bronze" cores={["#f3b883", "#b36b34", "#6b3a19"]} />
        <Metal id="prata" cores={["#fbfcfe", "#a8aebb", "#555a66"]} />
        <Metal id="ouro" cores={["#fff0b0", "#e6a83a", "#8a560e"]} />
        <Metal id="lendaria" cores={["#e6dcff", "#9068f5", "#36208a"]} />
        <Metal id="bloqueado" cores={["#7a6853", "#4a3b2c", "#2a2016"]} />
        <radialGradient id="brasao-miolo" cx=".5" cy=".3" r=".75">
          <stop offset="0" stopColor="#3d2d20" />
          <stop offset="1" stopColor="#110b07" />
        </radialGradient>
      </defs>
    </svg>
  );
}

function Metal({ id, cores }: { id: string; cores: [string, string, string] }) {
  return (
    <linearGradient id={`brasao-${id}`} x1="0" y1="0" x2="0.3" y2="1">
      <stop offset="0" stopColor={cores[0]} />
      <stop offset=".5" stopColor={cores[1]} />
      <stop offset="1" stopColor={cores[2]} />
    </linearGradient>
  );
}

/**
 * Brasão de conquista: escudo hexagonal facetado (diferente do avatar redondo), metal do nível,
 * miolo de madeira queimada e ícone de traço. Bloqueado: metal apagado; oculto (secreta): cadeado com "?".
 */
export function Brasao({
  nivel,
  icone,
  tamanho = 72,
  estado = "ganha",
  rotulo,
  className,
}: {
  nivel: NivelConquista;
  icone: string;
  tamanho?: number;
  estado?: "ganha" | "bloqueada" | "oculta";
  /** Nome para leitores de tela; sem ele, o brasão é decorativo. */
  rotulo?: string;
  className?: string;
}) {
  const metal = estado === "ganha" ? nivel : "bloqueado";
  return (
    <svg
      viewBox="0 0 100 112"
      width={tamanho}
      height={Math.round(tamanho * 1.12)}
      role={rotulo ? "img" : undefined}
      aria-label={rotulo}
      aria-hidden={rotulo ? undefined : true}
      className={cn(
        "brasao shrink-0",
        estado === "ganha" && nivel === "lendaria" && "brasao-lendario",
        estado !== "ganha" && "opacity-80",
        className,
      )}
    >
      <polygon points="50,3 95,28 95,84 50,109 5,84 5,28" fill={`url(#brasao-${metal})`} />
      <polygon
        points="50,10 89,32 89,80 50,102 11,80 11,32"
        fill="none"
        stroke="#000"
        strokeOpacity=".3"
        strokeWidth="1.2"
      />
      <polygon points="50,15 84,34.5 84,77.5 50,97 16,77.5 16,34.5" fill="url(#brasao-miolo)" />
      <path d="M5 28 L50 3 L95 28" fill="none" stroke="#fff" strokeOpacity=".35" strokeWidth="1.5" />
      <path d="M50 97 L50 109 M5 56 L16 56 M84 56 L95 56" stroke="#000" strokeOpacity=".25" strokeWidth="1.2" />
      <g transform="translate(26 32) scale(2)">
        <path
          d={estado === "oculta" ? ICONE_SECRETA : icone}
          fill="none"
          stroke={TINTA[metal]}
          strokeWidth="1.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </g>
    </svg>
  );
}
