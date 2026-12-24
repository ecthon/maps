"use client";

import { useEffect, useRef, useState } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import type { Feature, FeatureCollection, Geometry } from "geojson";
import { corDoBairro } from "@/lib/cores";

type PropsBairro = { nome: string };

export default function MapaBairros() {
  const containerRef = useRef<HTMLDivElement>(null);
  const [selecionado, setSelecionado] = useState<string | null>(null);
  const [total, setTotal] = useState<number | null>(null);
  const [erro, setErro] = useState(false);

  useEffect(() => {
    if (!containerRef.current) return;

    const mapa = L.map(containerRef.current).setView([-3.06, -60.0], 12);

    L.tileLayer("https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png", {
      attribution:
        '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> &copy; <a href="https://carto.com/">CARTO</a>',
      maxZoom: 19,
    }).addTo(mapa);

    let camada: L.GeoJSON | null = null;
    let cancelado = false;

    fetch("/data/bairros-manaus.geojson")
      .then((r) => {
        if (!r.ok) throw new Error(String(r.status));
        return r.json() as Promise<FeatureCollection<Geometry, PropsBairro>>;
      })
      .then((dados) => {
        if (cancelado) return;
        setTotal(dados.features.length);

        camada = L.geoJSON(dados, {
          style: (feature?: Feature<Geometry, PropsBairro>) => ({
            color: "#ffffff",
            weight: 2,
            fillColor: corDoBairro(feature?.properties.nome ?? ""),
            fillOpacity: 0.65,
          }),
          onEachFeature: (feature, layer) => {
            const nome = feature.properties.nome;
            layer.bindTooltip(nome, { sticky: true });
            layer.on({
              mouseover: (e) =>
                (e.target as L.Path).setStyle({ weight: 3, fillOpacity: 0.9 }),
              mouseout: () => camada?.resetStyle(layer as L.Path),
              click: () => setSelecionado(nome),
            });
          },
        }).addTo(mapa);

        mapa.fitBounds(camada.getBounds(), { padding: [16, 16] });
      })
      .catch(() => {
        if (!cancelado) setErro(true);
      });

    return () => {
      cancelado = true;
      mapa.remove();
    };
  }, []);

  return (
    <div className="relative h-dvh w-full">
      <div ref={containerRef} className="h-full w-full" />

      <div className="pointer-events-none absolute left-4 top-4 z-[1000] rounded-2xl bg-white/90 px-4 py-3 shadow-sm backdrop-blur">
        <h1 className="text-base font-semibold text-zinc-900">
          Bairros de Manaus
        </h1>
        <p className="text-sm text-zinc-600">
          {erro
            ? "Não consegui carregar os bairros."
            : selecionado
              ? selecionado
              : total
                ? `${total} bairros — toque em um deles`
                : "Carregando bairros…"}
        </p>
      </div>
    </div>
  );
}
