import type { Metadata, Viewport } from "next";
import Link from "next/link";
import localFont from "next/font/local";

import { DefsBrasoes } from "@/components/conquistas/brasao";
import { FundoTaverna } from "@/components/fundo-taverna";
import { IndicadorNavegacao } from "@/components/indicador-navegacao";
import { RegistrarServiceWorker } from "@/components/registrar-sw";
import { SiteHeader } from "@/components/site-header";
import { VoltarAoTopo } from "@/components/voltar-ao-topo";
import { atributosEfeitos, EFEITOS_PADRAO } from "@/lib/efeitos";

import "./globals.css";

// Direção visual A · "Taverna à luz de vela": Grenze (letreiro de taverna) nos títulos, Nunito no texto.
// Arquivos em src/fontes: baixá-las do Google a cada publicação derrubava a montagem de vez em quando (decisão 151).
const grenze = localFont({
  variable: "--font-titulo",
  src: [
    { path: "../fontes/grenze-latin-500-normal.woff2", weight: "500" },
    { path: "../fontes/grenze-latin-600-normal.woff2", weight: "600" },
    { path: "../fontes/grenze-latin-700-normal.woff2", weight: "700" },
  ],
  display: "swap",
  adjustFontFallback: "Times New Roman",
});

const nunito = localFont({
  variable: "--font-texto",
  src: "../fontes/nunito-latin-wght-normal.woff2",
  weight: "200 1000",
  display: "swap",
});

// Endereço público usado nos links absolutos (cartão do WhatsApp/Discord precisa de https completo).
const SITE_URL =
  process.env.NEXT_PUBLIC_SITE_URL ??
  (process.env.VERCEL_PROJECT_PRODUCTION_URL
    ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
    : "http://localhost:3000");

// Cartão do link (Open Graph): imagem estática em /public, mais confiável no WhatsApp que imagem gerada na hora.
// Arte gerada a partir de scripts/og/cartao.html. Ao trocar a imagem, mude o ?v= para furar o cache dos apps.
const CARTAO = {
  titulo: "Taverna O Lobby · As portas se abriram",
  descricao:
    "A party tem um novo ponto de encontro! Entre na taverna para votar nas datas, escolher a estalagem, confirmar presença e acompanhar os custos e o Baú.",
  imagem: {
    url: "/og/taverna-convite.jpg?v=1",
    width: 1200,
    height: 630,
    type: "image/jpeg",
    alt: "Brasão da Taverna O Lobby à luz de velas, com a frase \"As portas se abriram\"",
  },
};

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: "Taverna O Lobby",
    template: "%s · Taverna O Lobby",
  },
  description: "Onde a party organiza as aventuras: datas, estalagens, presença, custos e caixinha.",
  applicationName: "Taverna O Lobby",
  robots: { index: false, follow: false },
  icons: {
    icon: [{ url: "/favicon.ico" }, { url: "/icons/logo.svg", type: "image/svg+xml" }],
    apple: [{ url: "/icons/apple-touch-icon.png", sizes: "180x180" }],
  },
  appleWebApp: {
    capable: true,
    title: "Taverna",
    statusBarStyle: "black-translucent",
  },
  formatDetection: { telephone: false },
  openGraph: {
    type: "website",
    locale: "pt_BR",
    siteName: "Taverna O Lobby",
    url: "/",
    title: CARTAO.titulo,
    description: CARTAO.descricao,
    images: [CARTAO.imagem],
  },
  twitter: {
    card: "summary_large_image",
    title: CARTAO.titulo,
    description: CARTAO.descricao,
    images: [CARTAO.imagem],
  },
};

export const viewport: Viewport = {
  themeColor: "#1A130E",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="pt-BR" className={`${grenze.variable} ${nunito.variable}`} {...atributosEfeitos(EFEITOS_PADRAO)}>
      <body className="min-h-dvh">
        <a
          href="#conteudo"
          className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-md focus:bg-parchment focus:px-3 focus:py-2"
        >
          Pular para o conteúdo
        </a>
        <FundoTaverna />
        <DefsBrasoes />
        <SiteHeader />
        <main id="conteudo" className="mx-auto w-full max-w-screen-2xl px-4 pt-5 pb-8 sm:px-6 lg:px-8">
          {children}
        </main>
        <footer className="mx-auto flex w-full max-w-screen-2xl flex-wrap gap-4 px-4 pb-[calc(5.5rem+env(safe-area-inset-bottom))] text-xs sm:pb-[max(1.5rem,env(safe-area-inset-bottom))] text-muted-foreground sm:px-6 lg:px-8">
          <Link href="/privacidade" className="underline-offset-4 hover:underline">
            Privacidade
          </Link>
          <Link href="/termos" className="underline-offset-4 hover:underline">
            Termos de uso
          </Link>
        </footer>
        <RegistrarServiceWorker />
        <IndicadorNavegacao />
        <VoltarAoTopo />
      </body>
    </html>
  );
}
