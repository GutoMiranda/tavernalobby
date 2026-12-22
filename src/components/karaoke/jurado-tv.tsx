import "./bardo.css";

export type Humor = "tambores" | "lenda" | "bom" | "medio" | "ruim" | "surdo";

/** As mesmas faixas das frases do veredito. */
export function humorDaNota(final: number | null): Humor {
  if (final == null) return "surdo";
  return final >= 90 ? "lenda" : final >= 70 ? "bom" : final >= 40 ? "medio" : "ruim";
}

const DESCRICAO: Record<Humor, string> = {
  tambores: "O bardo toca rápido, de olho arregalado",
  lenda: "O bardo pula e ri de alegria",
  bom: "O bardo pisca e toca o alaúde",
  medio: "O bardo torce a boca, em dúvida",
  ruim: "O bardo faz careta, com a corda arrebentada",
  surdo: "O bardo cochila em pé",
};

const TRACO = "#24130c";
const BRANCO = "#fbf6ea";
const PELE = "#e9b48b";

/** Olho aberto que olha para um lado e pisca. `palpebra` cobre a parte de cima (0 a 1). */
function Olho({ x, y, rx, ry, olhar, palpebra = 0 }: { x: number; y: number; rx: number; ry: number; olhar: [number, number]; palpebra?: number }) {
  const corte = y - ry + 2 * ry * palpebra;
  const id = `bardo-olho-${x}`;
  return (
    <g className="bardo-olho" style={{ transformOrigin: `${x}px ${y}px` }}>
      <clipPath id={id}>
        <ellipse cx={x} cy={y} rx={rx} ry={ry} />
      </clipPath>
      <ellipse cx={x} cy={y} rx={rx} ry={ry} fill={BRANCO} />
      <g clipPath={`url(#${id})`}>
        <circle cx={x + olhar[0]} cy={y + olhar[1]} r={ry * 0.52} fill="#3b2012" />
        <circle cx={x + olhar[0] - 1.6} cy={y + olhar[1] - 2} r="1.5" fill={BRANCO} />
        {palpebra > 0 && <rect x={x - rx} y={y - ry} width={rx * 2} height={corte - y + ry} fill={PELE} stroke={TRACO} strokeWidth="2.4" />}
      </g>
      <ellipse cx={x} cy={y} rx={rx} ry={ry} fill="none" stroke={TRACO} strokeWidth="2.2" />
    </g>
  );
}

/** Sobrancelhas, olhos e boca, desenhados sobre o rosto limpo. No humor "bom" vale o rosto original, piscando. */
function Expressao({ humor }: { humor: Exclude<Humor, "bom"> }) {
  const sobrancelhas: Record<typeof humor, [string, string]> = {
    tambores: ["M463 207Q483 190 514 202", "M535 198Q547 184 560 190"],
    lenda: ["M462 209Q484 191 515 203", "M534 199Q547 183 561 190"],
    medio: ["M464 215Q487 209 516 213", "M534 197Q548 179 561 186"],
    ruim: ["M463 219Q487 210 514 200", "M534 200Q548 200 560 209"],
    surdo: ["M464 211Q488 201 514 209", "M535 205Q548 196 559 201"],
  };
  return (
    <g fill="none" stroke={TRACO} strokeLinecap="round" strokeLinejoin="round">
      {/* A linha do nariz que nascia junto do olho. */}
      <path d="M532 215Q530 230 539 244" strokeWidth="2.2" />
      {sobrancelhas[humor].map((d) => (
        <g key={d}>
          <path d={d} strokeWidth="8" />
          <path d={d} stroke="#5a3520" strokeWidth="4" />
        </g>
      ))}
      {humor === "tambores" && (
        <>
          <Olho x={491} y={228} rx={14} ry={12} olhar={[4, 0]} />
          <Olho x={547} y={225} rx={10} ry={11.5} olhar={[2, 0]} />
          <path d="M516 279Q525 272 535 278Q537 289 526 290Q515 290 516 279Z" fill="#5b1f1f" strokeWidth="2.6" />
        </>
      )}
      {humor === "lenda" && (
        <>
          <path d="M476 234Q490 215 507 233M538 230Q547 213 557 229" strokeWidth="3.6" />
          <path d="M478 241Q490 238 503 241" strokeWidth="1.4" opacity="0.6" />
          <path d="M490 266Q521 281 553 265Q553 299 527 302Q498 301 490 266Z" fill="#5b1f1f" strokeWidth="3" />
          <path d="M494 270Q521 283 550 269Q550 276 548 279Q521 288 497 279Z" fill={BRANCO} stroke="none" />
          <path d="M508 295Q526 284 541 294Q527 303 508 295Z" fill="#c9605a" stroke="none" />
          <path d="M483 262Q485 268 490 266M556 260Q556 265 553 265" strokeWidth="2.2" />
        </>
      )}
      {humor === "medio" && (
        <>
          <Olho x={491} y={229} rx={14} ry={10} olhar={[6, 1]} palpebra={0.5} />
          <Olho x={547} y={225} rx={10} ry={10.5} olhar={[4, 1]} palpebra={0.28} />
          <path d="M498 286Q510 279 521 284Q534 290 548 276" strokeWidth="3.2" />
          <path d="M517 295Q525 298 533 294" strokeWidth="1.6" opacity="0.7" />
        </>
      )}
      {humor === "ruim" && (
        <>
          <path d="M477 221L503 230L478 239M558 218L540 227L557 235" strokeWidth="3.4" />
          <path d="M495 276Q522 264 551 273L549 290Q523 283 498 295Z" fill={BRANCO} strokeWidth="3" />
          <path d="M496 285Q522 274 550 282M509 272L511 290M523 269L524 286M537 270L538 286" strokeWidth="1.6" />
        </>
      )}
      {humor === "surdo" && (
        <>
          <path d="M476 227Q490 240 506 229M538 225Q548 236 557 225" strokeWidth="3.4" />
          <ellipse cx="526" cy="282" rx="9" ry="7.5" fill="#5b1f1f" strokeWidth="2.6" />
        </>
      )}
    </g>
  );
}

const IMAGEM = "/karaoke/bardo";
const NOTAS = [
  { arquivo: "nota1", x: 634, y: 312, w: 35, h: 46 },
  { arquivo: "nota2", x: 684, y: 266, w: 27, h: 46 },
  { arquivo: "nota3", x: 753, y: 387, w: 33, h: 40 },
];

/**
 * Jurado do karaokê: o bardo criado pelo dono (decisão 156). O desenho foi separado em partes (corpo, cabeça, pena,
 * mão e notas musicais) para o CSS animar cada uma. As medidas são as da arte original, de 1024 por 1024.
 */
export function Jurado({ humor, grande = humor === "tambores" }: { humor: Humor; grande?: boolean }) {
  return (
    <svg className={`bardo bardo-${humor} ${grande ? "bardo-grande" : ""}`} viewBox="170 50 700 910" role="img" aria-label={DESCRICAO[humor]}>
      <ellipse className="bardo-sombra" cx="475" cy="932" rx="200" ry="16" fill="#000" opacity="0.35" />
      <g className="bardo-todo">
        <image href={`${IMAGEM}/corpo.webp`} x="180" y="290" width="680" height="670" />
        {humor === "ruim" && (
          <g className="bardo-cordas" fill="none" stroke="#f3e3c0" strokeWidth="2.6" strokeLinecap="round">
            <path d="M590 446Q560 400 585 380Q606 366 598 392Q590 410 575 396" />
            <path d="M606 432Q622 392 648 396Q668 402 650 414Q636 420 634 404" />
          </g>
        )}
        <g className="bardo-mao">
          <image href={`${IMAGEM}/mao.webp`} x="435" y="475" width="105" height="90" />
        </g>
        <g className="bardo-cabeca">
          <g className="bardo-pena">
            <image href={`${IMAGEM}/pena.webp`} x="270" y="95" width="160" height="110" />
          </g>
          {/* As duas cabeças ficam sempre na página: a troca de humor não espera imagem carregar. */}
          <image href={`${IMAGEM}/cabeca.webp`} x="365" y="80" width="285" height="260" opacity={humor === "bom" ? 0 : 1} />
          <image href={`${IMAGEM}/cabeca-pisca.webp`} x="365" y="80" width="285" height="260" opacity={humor === "bom" ? 1 : 0} />
          {humor !== "bom" && <Expressao humor={humor} />}
          {humor === "ruim" && <path className="bardo-gota" d="M448 176Q436 194 440 201Q448 210 456 201Q460 194 448 176Z" fill="#8fd3f0" stroke={TRACO} strokeWidth="2" />}
        </g>
      </g>
      {(humor === "tambores" || humor === "bom" || humor === "lenda") &&
        NOTAS.map((n) => (
          <g key={n.arquivo} className={`bardo-${n.arquivo}`}>
            {/* As notas da arte são escuras; o fundo claro faz aparecerem na TV. */}
            <circle cx={n.x + n.w / 2} cy={n.y + n.h / 2} r="31" fill="#f6c879" />
            <image href={`${IMAGEM}/${n.arquivo}.webp`} x={n.x} y={n.y} width={n.w} height={n.h} />
          </g>
        ))}
      {humor === "lenda" && (
        <g className="bardo-faiscas" fill="#ffd76a">
          {[
            [235, 250, 1.3],
            [300, 80, 0.9],
            [700, 130, 1.2],
            [800, 230, 0.8],
            [215, 430, 0.8],
            [790, 560, 1.1],
          ].map(([x, y, e]) => (
            <path key={x} transform={`translate(${x} ${y}) scale(${e})`} d="M0-26L6-6L26 0L6 6L0 26L-6 6L-26 0L-6-6Z" />
          ))}
        </g>
      )}
      {humor === "surdo" && (
        <g className="bardo-sono" fill="#f6c879" fontWeight="800" fontFamily="Georgia, serif">
          {[
            [640, 200, 46],
            [690, 150, 62],
            [755, 95, 80],
          ].map(([x, y, t]) => (
            <text key={x} x={x} y={y} fontSize={t}>
              Z
            </text>
          ))}
        </g>
      )}
    </svg>
  );
}
