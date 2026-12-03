export function formaterDistance(metres: number): string {
  return metres < 1000 ? `${Math.round(metres)} m` : `${(metres / 1000).toFixed(1).replace(".", ",")} km`;
}

export function formaterDuree(heures: number): string {
  const minutes = Math.round(heures * 60);
  if (minutes < 60) return `${minutes} min`;
  const entieres = `${Math.floor(minutes / 60)} h`;
  const reste = minutes % 60;
  return reste ? `${entieres} ${String(reste).padStart(2, "0")}` : entieres;
}
