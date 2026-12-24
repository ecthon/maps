"use client";

import dynamic from "next/dynamic";

const MapaBairros = dynamic(() => import("@/components/mapa-bairros"), {
  ssr: false,
  loading: () => (
    <div className="flex h-dvh items-center justify-center text-sm text-zinc-600">
      Carregando mapa…
    </div>
  ),
});

export default function Home() {
  return (
    <main>
      <MapaBairros />
    </main>
  );
}
