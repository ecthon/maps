import type { FeatureCollection, Geometry, Position } from "geojson";

type PropsBairro = { nome: string };

// Ray casting: o ponto está dentro do anel?
function dentroDoAnel(lng: number, lat: number, anel: Position[]): boolean {
  let dentro = false;
  for (let i = 0, j = anel.length - 1; i < anel.length; j = i++) {
    const [xi, yi] = anel[i];
    const [xj, yj] = anel[j];
    const cruza =
      yi > lat !== yj > lat &&
      lng < ((xj - xi) * (lat - yi)) / (yj - yi) + xi;
    if (cruza) dentro = !dentro;
  }
  return dentro;
}

export function bairroDoPonto(
  dados: FeatureCollection<Geometry, PropsBairro>,
  lat: number,
  lng: number,
): string | null {
  for (const feature of dados.features) {
    const geometria = feature.geometry;
    const poligonos =
      geometria.type === "Polygon"
        ? [geometria.coordinates]
        : geometria.type === "MultiPolygon"
          ? geometria.coordinates
          : [];
    for (const poligono of poligonos) {
      const [externo, ...buracos] = poligono;
      if (
        dentroDoAnel(lng, lat, externo) &&
        !buracos.some((buraco) => dentroDoAnel(lng, lat, buraco))
      ) {
        return feature.properties.nome;
      }
    }
  }
  return null;
}
