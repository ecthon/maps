"use client";

import { useEffect, useRef, useState } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import type { Feature, FeatureCollection, Geometry } from "geojson";
import { corDoBairro } from "@/lib/cores";
import { bairroDoPonto } from "@/lib/bairro-do-ponto";

type PropsBairro = { nome: string };

export default function MapaBairros() {
  const containerRef = useRef<HTMLDivElement>(null);
  const [selecionado, setSelecionado] = useState<string | null>(null);
  const [total, setTotal] = useState<number | null>(null);
  const [erro, setErro] = useState(false);
  const [meuBairro, setMeuBairro] = useState<string | null>(null);
  const [localizando, setLocalizando] = useState(false);
  const [erroLocalizacao, setErroLocalizacao] = useState<string | null>(null);
  const mapaRef = useRef<L.Map | null>(null);
  const dadosRef = useRef<FeatureCollection<Geometry, PropsBairro> | null>(
    null,
  );
  const marcadorRef = useRef<L.CircleMarker | null>(null);
  const precisaoRef = useRef<L.Circle | null>(null);
  const watchRef = useRef<number | null>(null);
  const [seguindo, setSeguindo] = useState(false);
  const [simulando, setSimulando] = useState(false);
  const simulacaoRef = useRef<number | null>(null);

  useEffect(() => {
    if (!containerRef.current) return;

    const mapa = L.map(containerRef.current).setView([-3.06, -60.0], 12);
    mapaRef.current = mapa;

    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution:
        '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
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
        dadosRef.current = dados;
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

        // Máscara: um retângulo gigante com os bairros como "buracos".
        // Tudo fora da cidade fica coberto pelo fundo clarinho.
        const aneis: L.LatLngExpression[][] = [];
        for (const feature of dados.features) {
          const geometria = feature.geometry;
          const poligonos =
            geometria.type === "Polygon"
              ? [geometria.coordinates]
              : geometria.type === "MultiPolygon"
                ? geometria.coordinates
                : [];
          for (const poligono of poligonos) {
            aneis.push(
              poligono[0].map(
                ([lng, lat]) => [lat, lng] as L.LatLngExpression,
              ),
            );
          }
        }
        L.polygon(
          [
            [
              [-90, -180],
              [-90, 180],
              [90, 180],
              [90, -180],
            ],
            ...aneis,
          ],
          {
            color: "transparent",
            fillColor: "#eef2f7",
            fillOpacity: 1,
            interactive: false,
          },
        ).addTo(mapa);
        camada.bringToFront();

        const limites = camada.getBounds();
        mapa.fitBounds(limites, { padding: [16, 16] });
        mapa.setMaxBounds(limites.pad(0.15));
        mapa.options.maxBoundsViscosity = 1;
        mapa.setMinZoom(mapa.getZoom());
      })
      .catch(() => {
        if (!cancelado) setErro(true);
      });

    return () => {
      cancelado = true;
      if (watchRef.current !== null) {
        navigator.geolocation.clearWatch(watchRef.current);
        watchRef.current = null;
      }
      if (simulacaoRef.current !== null) {
        cancelAnimationFrame(simulacaoRef.current);
        simulacaoRef.current = null;
      }
      mapa.remove();
    };
  }, []);

  function pararDeSeguir() {
    if (watchRef.current !== null) {
      navigator.geolocation.clearWatch(watchRef.current);
      watchRef.current = null;
    }
    setSeguindo(false);
  }

  function localizar() {
    if (seguindo) {
      pararDeSeguir();
      return;
    }
    if (!navigator.geolocation) {
      setErroLocalizacao("Seu navegador não suporta localização.");
      return;
    }
    setLocalizando(true);
    setErroLocalizacao(null);

    let primeiraVez = true;
    watchRef.current = navigator.geolocation.watchPosition(
      (posicao) => {
        setLocalizando(false);
        setSeguindo(true);
        const { latitude, longitude, accuracy } = posicao.coords;
        const mapa = mapaRef.current;
        if (mapa) {
          if (!marcadorRef.current) {
            marcadorRef.current = L.circleMarker([latitude, longitude], {
              radius: 8,
              color: "#ffffff",
              weight: 3,
              fillColor: "#2563eb",
              fillOpacity: 1,
            })
              .addTo(mapa)
              .bindTooltip("Você está aqui");
            precisaoRef.current = L.circle([latitude, longitude], {
              radius: accuracy,
              color: "#2563eb",
              weight: 1,
              fillColor: "#2563eb",
              fillOpacity: 0.12,
              interactive: false,
            }).addTo(mapa);
          } else {
            marcadorRef.current.setLatLng([latitude, longitude]);
            precisaoRef.current?.setLatLng([latitude, longitude]);
            precisaoRef.current?.setRadius(accuracy);
          }
          if (primeiraVez) {
            mapa.flyTo([latitude, longitude], Math.max(mapa.getZoom(), 15));
            primeiraVez = false;
          } else {
            mapa.panTo([latitude, longitude], { animate: true });
          }
        }
        const bairro = dadosRef.current
          ? bairroDoPonto(dadosRef.current, latitude, longitude)
          : null;
        setMeuBairro(bairro ?? "fora dos bairros mapeados");
        if (bairro) setSelecionado(bairro);
      },
      () => {
        setLocalizando(false);
        pararDeSeguir();
        setErroLocalizacao(
          "Não consegui acessar sua localização. Verifique a permissão do navegador.",
        );
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 },
    );
  }

  // Trajeto simulado cruzando vários bairros (Centro -> Cidade Nova).
  const TRAJETO: [number, number][] = [
    [-3.119, -60.0217], // Centro
    [-3.102, -60.01], // Adrianópolis
    [-3.089, -60.015], // Parque Dez
    [-3.075, -60.03], // Flores
    [-3.062, -60.005], // Cidade Nova
    [-3.045, -59.985], // Novo Aleixo
    [-3.03, -59.965], // Armando Mendes
  ];

  function pararSimulacao() {
    if (simulacaoRef.current !== null) {
      cancelAnimationFrame(simulacaoRef.current);
      simulacaoRef.current = null;
    }
    setSimulando(false);
  }

  function simular() {
    if (simulando) {
      pararSimulacao();
      return;
    }
    pararDeSeguir();
    setErroLocalizacao(null);
    setSimulando(true);

    const mapa = mapaRef.current;
    if (!mapa) return;
    if (!marcadorRef.current) {
      marcadorRef.current = L.circleMarker(TRAJETO[0], {
        radius: 8,
        color: "#ffffff",
        weight: 3,
        fillColor: "#2563eb",
        fillOpacity: 1,
      }).addTo(mapa);
    }
    mapa.flyTo(TRAJETO[0], 14);

    // Comprimento de cada trecho, pra velocidade constante.
    const trechos = TRAJETO.slice(1).map((ponto, i) =>
      mapa.distance(TRAJETO[i], ponto),
    );
    const totalMetros = trechos.reduce((a, b) => a + b, 0);
    const velocidade = 400; // metros por segundo (simulação acelerada)
    const inicio = performance.now();

    const passo = (agora: number) => {
      const percorrido = ((agora - inicio) / 1000) * velocidade;
      if (percorrido >= totalMetros) {
        const [lat, lng] = TRAJETO[TRAJETO.length - 1];
        marcadorRef.current?.setLatLng([lat, lng]);
        const bairro = dadosRef.current
          ? bairroDoPonto(dadosRef.current, lat, lng)
          : null;
        setMeuBairro(bairro ?? "fora dos bairros mapeados");
        pararSimulacao();
        return;
      }
      let restante = percorrido;
      let i = 0;
      while (restante > trechos[i]) {
        restante -= trechos[i];
        i++;
      }
      const fracao = restante / trechos[i];
      const [latA, lngA] = TRAJETO[i];
      const [latB, lngB] = TRAJETO[i + 1];
      const lat = latA + (latB - latA) * fracao;
      const lng = lngA + (lngB - lngA) * fracao;
      marcadorRef.current?.setLatLng([lat, lng]);
      mapa.panTo([lat, lng], { animate: false });
      const bairro = dadosRef.current
        ? bairroDoPonto(dadosRef.current, lat, lng)
        : null;
      setMeuBairro(bairro ?? "fora dos bairros mapeados");
      simulacaoRef.current = requestAnimationFrame(passo);
    };
    simulacaoRef.current = requestAnimationFrame(passo);
  }

  return (
    <div className="relative h-dvh w-full">
      <div ref={containerRef} className="h-full w-full bg-[#eef2f7]" />

      <div className="pointer-events-none absolute left-4 top-4 z-[1000] rounded-2xl bg-white/90 px-4 py-3 shadow-sm backdrop-blur">
        <h1 className="text-base font-semibold text-zinc-900">
          Bairros de Manaus
        </h1>
        <p className="text-sm text-zinc-600">
          {erro
            ? "Não consegui carregar os bairros."
            : erroLocalizacao
              ? erroLocalizacao
              : meuBairro
                ? `Você está em: ${meuBairro}`
                : selecionado
                  ? selecionado
                  : total
                    ? `${total} bairros — toque em um deles`
                    : "Carregando bairros…"}
        </p>
      </div>

      <button
        type="button"
        onClick={simular}
        className="absolute bottom-6 left-4 z-[1000] rounded-full bg-white px-5 py-3 text-sm font-medium text-zinc-900 shadow-md ring-1 ring-zinc-200 transition hover:bg-zinc-50"
      >
        {simulando ? "Parar simulação" : "Simular trajeto"}
      </button>

      <button
        type="button"
        onClick={localizar}
        disabled={localizando}
        className="absolute bottom-6 right-4 z-[1000] rounded-full bg-zinc-900 px-5 py-3 text-sm font-medium text-white shadow-md transition hover:bg-zinc-700 disabled:opacity-60"
      >
        {localizando
          ? "Localizando…"
          : seguindo
            ? "Parar de me seguir"
            : "Me seguir em tempo real"}
      </button>
    </div>
  );
}
