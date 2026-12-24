// Paleta suave: cada bairro recebe uma cor fixa a partir do nome,
// então a cor não muda entre recarregamentos.
export const PALETA = [
  "#93c5fd", "#fca5a5", "#86efac", "#fde68a", "#c4b5fd",
  "#f9a8d4", "#67e8f9", "#fdba74", "#a5b4fc", "#6ee7b7",
  "#fda4af", "#fcd34d", "#7dd3fc", "#d8b4fe", "#bef264",
];

export function corDoBairro(nome: string): string {
  let hash = 0;
  for (let i = 0; i < nome.length; i++) {
    hash = (hash * 31 + nome.charCodeAt(i)) >>> 0;
  }
  return PALETA[hash % PALETA.length];
}
