import { useEffect, useMemo, useRef, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import MapView, { Circle, Marker, Polygon, UrlTile } from "react-native-maps";
import * as Location from "expo-location";
import type { FeatureCollection, Geometry } from "geojson";
import { StatusBar } from "expo-status-bar";

import dadosBrutos from "./data/bairros-manaus.json";
import { corDoBairro } from "./lib/cores";
import { bairroDoPonto } from "./lib/bairro-do-ponto";

type PropsBairro = { nome: string };
type Coordenada = { latitude: number; longitude: number };

const dados = dadosBrutos as unknown as FeatureCollection<
  Geometry,
  PropsBairro
>;

// Trajeto simulado cruzando vários bairros (Centro -> zona leste).
const TRAJETO: Coordenada[] = [
  { latitude: -3.119, longitude: -60.0217 },
  { latitude: -3.102, longitude: -60.01 },
  { latitude: -3.089, longitude: -60.015 },
  { latitude: -3.075, longitude: -60.03 },
  { latitude: -3.062, longitude: -60.005 },
  { latitude: -3.045, longitude: -59.985 },
  { latitude: -3.03, longitude: -59.965 },
];

function aneisDoBairro(geometria: Geometry): Coordenada[][] {
  const poligonos =
    geometria.type === "Polygon"
      ? [geometria.coordinates]
      : geometria.type === "MultiPolygon"
        ? geometria.coordinates
        : [];
  return poligonos.map((poligono) =>
    poligono[0].map(([longitude, latitude]) => ({ latitude, longitude })),
  );
}

export default function App() {
  const mapaRef = useRef<MapView>(null);
  const assinaturaRef = useRef<Location.LocationSubscription | null>(null);
  const simulacaoRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const [selecionado, setSelecionado] = useState<string | null>(null);
  const [meuBairro, setMeuBairro] = useState<string | null>(null);
  const [posicao, setPosicao] = useState<Coordenada | null>(null);
  const [precisao, setPrecisao] = useState<number | null>(null);
  const [seguindo, setSeguindo] = useState(false);
  const [simulando, setSimulando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  const bairros = useMemo(
    () =>
      dados.features.flatMap((feature) =>
        aneisDoBairro(feature.geometry).map((anel) => ({
          nome: feature.properties.nome,
          anel,
        })),
      ),
    [],
  );

  const mascara = useMemo(
    () => ({
      externo: [
        { latitude: -10, longitude: -70 },
        { latitude: -10, longitude: -50 },
        { latitude: 5, longitude: -50 },
        { latitude: 5, longitude: -70 },
      ],
      buracos: bairros.map((b) => b.anel),
    }),
    [bairros],
  );

  function atualizarPosicao(latitude: number, longitude: number) {
    setPosicao({ latitude, longitude });
    const bairro = bairroDoPonto(dados, latitude, longitude);
    setMeuBairro(bairro ?? "fora dos bairros mapeados");
    if (bairro) setSelecionado(bairro);
    mapaRef.current?.animateCamera(
      { center: { latitude, longitude }, zoom: 15 },
      { duration: 600 },
    );
  }

  function pararDeSeguir() {
    assinaturaRef.current?.remove();
    assinaturaRef.current = null;
    setSeguindo(false);
  }

  async function seguir() {
    if (seguindo) {
      pararDeSeguir();
      return;
    }
    pararSimulacao();
    setErro(null);
    const { status } = await Location.requestForegroundPermissionsAsync();
    if (status !== "granted") {
      setErro("Permissão de localização negada.");
      return;
    }
    setSeguindo(true);
    assinaturaRef.current = await Location.watchPositionAsync(
      { accuracy: Location.Accuracy.High, distanceInterval: 5 },
      (local) => {
        setPrecisao(local.coords.accuracy ?? null);
        atualizarPosicao(local.coords.latitude, local.coords.longitude);
      },
    );
  }

  function pararSimulacao() {
    if (simulacaoRef.current) clearInterval(simulacaoRef.current);
    simulacaoRef.current = null;
    setSimulando(false);
  }

  function simular() {
    if (simulando) {
      pararSimulacao();
      return;
    }
    pararDeSeguir();
    setErro(null);
    setSimulando(true);
    setPrecisao(null);

    let trecho = 0;
    let fracao = 0;
    atualizarPosicao(TRAJETO[0].latitude, TRAJETO[0].longitude);
    simulacaoRef.current = setInterval(() => {
      fracao += 0.02;
      if (fracao >= 1) {
        fracao = 0;
        trecho++;
        if (trecho >= TRAJETO.length - 1) {
          const fim = TRAJETO[TRAJETO.length - 1];
          atualizarPosicao(fim.latitude, fim.longitude);
          pararSimulacao();
          return;
        }
      }
      const a = TRAJETO[trecho];
      const b = TRAJETO[trecho + 1];
      atualizarPosicao(
        a.latitude + (b.latitude - a.latitude) * fracao,
        a.longitude + (b.longitude - a.longitude) * fracao,
      );
    }, 100);
  }

  useEffect(
    () => () => {
      assinaturaRef.current?.remove();
      if (simulacaoRef.current) clearInterval(simulacaoRef.current);
    },
    [],
  );

  return (
    <View style={styles.container}>
      <StatusBar style="dark" />
      <MapView
        ref={mapaRef}
        style={styles.mapa}
        mapType="none"
        initialRegion={{
          latitude: -3.06,
          longitude: -60.0,
          latitudeDelta: 0.25,
          longitudeDelta: 0.25,
        }}
      >
        <UrlTile
          urlTemplate="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
          maximumZ={19}
        />
        {bairros.map((bairro, i) => (
          <Polygon
            key={`${bairro.nome}-${i}`}
            coordinates={bairro.anel}
            fillColor={`${corDoBairro(bairro.nome)}A6`}
            strokeColor="#ffffff"
            strokeWidth={2}
            tappable
            onPress={() => setSelecionado(bairro.nome)}
          />
        ))}
        <Polygon
          coordinates={mascara.externo}
          holes={mascara.buracos}
          fillColor="#eef2f7"
          strokeColor="transparent"
        />
        {posicao && precisao ? (
          <Circle
            center={posicao}
            radius={precisao}
            fillColor="rgba(37, 99, 235, 0.12)"
            strokeColor="#2563eb"
            strokeWidth={1}
          />
        ) : null}
        {posicao ? (
          <Marker coordinate={posicao} anchor={{ x: 0.5, y: 0.5 }}>
            <View style={styles.pontinho} />
          </Marker>
        ) : null}
      </MapView>

      <View style={styles.card}>
        <Text style={styles.titulo}>Bairros de Manaus</Text>
        <Text style={styles.subtitulo}>
          {erro ??
            (meuBairro
              ? `Você está em: ${meuBairro}`
              : (selecionado ?? `${dados.features.length} bairros — toque em um deles`))}
        </Text>
      </View>

      <View style={styles.botoes}>
        <Pressable style={styles.botaoClaro} onPress={simular}>
          <Text style={styles.textoBotaoClaro}>
            {simulando ? "Parar simulação" : "Simular trajeto"}
          </Text>
        </Pressable>
        <Pressable style={styles.botaoEscuro} onPress={seguir}>
          <Text style={styles.textoBotaoEscuro}>
            {seguindo ? "Parar de me seguir" : "Me seguir em tempo real"}
          </Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#eef2f7" },
  mapa: { flex: 1 },
  card: {
    position: "absolute",
    top: 56,
    left: 16,
    backgroundColor: "rgba(255,255,255,0.92)",
    borderRadius: 16,
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  titulo: { fontSize: 16, fontWeight: "600", color: "#18181b" },
  subtitulo: { fontSize: 14, color: "#52525b" },
  botoes: {
    position: "absolute",
    bottom: 32,
    left: 16,
    right: 16,
    flexDirection: "row",
    justifyContent: "space-between",
    gap: 12,
  },
  botaoClaro: {
    backgroundColor: "#ffffff",
    borderRadius: 999,
    paddingHorizontal: 20,
    paddingVertical: 12,
    elevation: 3,
  },
  botaoEscuro: {
    backgroundColor: "#18181b",
    borderRadius: 999,
    paddingHorizontal: 20,
    paddingVertical: 12,
    elevation: 3,
  },
  textoBotaoClaro: { color: "#18181b", fontSize: 14, fontWeight: "500" },
  textoBotaoEscuro: { color: "#ffffff", fontSize: 14, fontWeight: "500" },
  pontinho: {
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: "#2563eb",
    borderWidth: 3,
    borderColor: "#ffffff",
  },
});
