import { SOURCES, type SourceId } from "../shared/types.ts";

export const siteName = (id: SourceId) => SOURCES.find((source) => source.id === id)?.name ?? id;

export const price = (value: number | null) =>
  value === null ? "No price" : `${value.toLocaleString("fi-FI")} €`;

const relative = new Intl.RelativeTimeFormat("en", { numeric: "auto" });

export function ago(time: number): string {
  const minutes = Math.round((time - Date.now()) / 60_000);
  if (minutes > -1) return "just now";
  if (minutes > -60) return relative.format(minutes, "minute");
  if (minutes > -24 * 60) return relative.format(Math.round(minutes / 60), "hour");
  return relative.format(Math.round(minutes / 1440), "day");
}
