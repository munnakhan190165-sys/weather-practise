
import type { Compass, Coordinates, TemperatureUnit } from "./types.mts";

export function assertNever(value: never): never {
  throw new Error(`Необработанное значение: ${String(value)}`);
}

export function convertTemperature(celsius: number, unit: TemperatureUnit): number {
  switch (unit) {
    case "celsius":
      return celsius;
    case "fahrenheit":
      return (celsius * 9) / 5 + 32;
    default:
      return assertNever(unit);
  }
}

export function formatTemperature(celsius: number, unit: TemperatureUnit = "celsius"): string {
  if (!Number.isFinite(celsius)) return "нет данных";

  const value = Math.round(convertTemperature(celsius, unit));
  const normalized = Object.is(value, -0) ? 0 : value;
  const sign = normalized > 0 ? "+" : "";
  const symbol = unit === "celsius" ? "°C" : "°F";

  return `${sign}${normalized} ${symbol}`;
}

export function formatPrecipitation(mm: number | null | undefined): string {
  if (mm === null || mm === undefined || !Number.isFinite(mm)) {
    return "нет данных";
  }

  if (mm === 0) return "без осадков";

  return `${mm} мм`;
}

export function windDirection(degrees: number): Compass {
  const directions: Compass[] = [
    "С", "СВ", "В", "ЮВ", "Ю", "ЮЗ", "З", "СЗ"
  ];

  const normalized = ((degrees % 360) + 360) % 360;
  const index = Math.round(normalized / 45) % 8;

  return directions[index];
}

export function formatWind(speed: number, degrees: number): string {
  const roundedSpeed = Math.round(speed);

  if (roundedSpeed === 0) return "штиль";

  return `${roundedSpeed} м/с, ${windDirection(degrees)}`;
}

export function conditionIcon(id: number): string {
  switch (Math.floor(id / 100)) {
    case 2: return "⚡";
    case 3: return "💧";
    case 5: return "☔";
    case 6: return "❄";
    case 7: return "🌫";
    case 8: return id === 800 ? "☀" : "☁";
    default: return "?";
  }
}

export function parseCoordinate(
  input: string,
  kind: "latitude" | "longitude"
): number | undefined {
  const normalized = input.trim().replace(",", ".");

  if (normalized === "") return undefined;

  const value = Number(normalized);
  if (!Number.isFinite(value)) return undefined;

  const limit = kind === "latitude" ? 90 : 180;

  if (value < -limit || value > limit) return undefined;

  return value;
}

export function parseCoordinates(
  latitude: string,
  longitude: string
): Coordinates | undefined {
  const lat = parseCoordinate(latitude, "latitude");
  const lon = parseCoordinate(longitude, "longitude");

  if (lat === undefined || lon === undefined) return undefined;

  return [lat, lon];
}
