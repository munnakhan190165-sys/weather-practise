
import { HttpError } from "./errors.mts";
import { groupByDay, toCurrentWeather } from "./forecast.mts";
import type {
  City,
  CurrentWeather,
  DayForecast,
  LoadResult,
  RawAmount,
  RawCondition,
  RawCurrent,
  RawForecast,
} from "./types.mts";

export const GEOCODING_URL = "https://api.openweathermap.org/geo/1.0/direct";
export const CURRENT_URL = "https://api.openweathermap.org/data/2.5/weather";
export const FORECAST_URL = "https://api.openweathermap.org/data/2.5/forecast";

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

export function isConditions(value: unknown): value is RawCondition[] {
  return (
    Array.isArray(value) &&
    value.every(
      (item) =>
        isRecord(item) &&
        typeof item.id === "number" &&
        typeof item.description === "string"
    )
  );
}

export function isOptionalAmount(value: unknown): value is RawAmount | undefined {
  if (value === undefined) return true;

  return (
    isRecord(value) &&
    (value["1h"] === undefined || typeof value["1h"] === "number") &&
    (value["3h"] === undefined || typeof value["3h"] === "number")
  );
}

export async function fetchJson(url: URL): Promise<unknown> {
  const response = await fetch(url);

  if (!response.ok) {
    throw new HttpError(
      `HTTP ${response.status}: ${url.origin + url.pathname}`
    );
  }

  return await response.json();
}

export function isCity(value: unknown): value is City {
  if (!isRecord(value)) return false;

  return (
    typeof value.name === "string" &&
    typeof value.latitude === "number" &&
    typeof value.longitude === "number" &&
    (value.country === undefined || typeof value.country === "string") &&
    (value.state === undefined || typeof value.state === "string")
  );
}

export function isRawCurrent(value: unknown): value is RawCurrent {
  if (!isRecord(value)) return false;
  if (!isRecord(value.main) || !isRecord(value.wind)) return false;

  return (
    isConditions(value.weather) &&
    typeof value.main.temp === "number" &&
    typeof value.main.feels_like === "number" &&
    typeof value.main.humidity === "number" &&
    typeof value.wind.speed === "number" &&
    (value.wind.deg === undefined || typeof value.wind.deg === "number") &&
    isOptionalAmount(value.rain) &&
    isOptionalAmount(value.snow)
  );
}

export function isRawForecast(value: unknown): value is RawForecast {
  if (!isRecord(value) || !isRecord(value.city)) return false;
  if (typeof value.city.timezone !== "number") return false;
  if (!Array.isArray(value.list)) return false;

  return value.list.every((entry) => {
    if (!isRecord(entry) || !isRecord(entry.main)) return false;

    return (
      typeof entry.dt === "number" &&
      typeof entry.main.temp === "number" &&
      isConditions(entry.weather) &&
      isOptionalAmount(entry.rain) &&
      isOptionalAmount(entry.snow)
    );
  });
}

export function parseCities(json: string): City[] {
  try {
    const parsed: unknown = JSON.parse(json);

    if (!Array.isArray(parsed)) return [];

    return parsed.filter(isCity);
  } catch {
    return [];
  }
}

export async function searchCity(
  name: string,
  apiKey: string
): Promise<City | undefined> {
  const url = new URL(GEOCODING_URL);

  url.searchParams.set("q", name);
  url.searchParams.set("limit", "1");
  url.searchParams.set("appid", apiKey);

  const data = await fetchJson(url);

  if (!Array.isArray(data) || data.length === 0) {
    return undefined;
  }

  const first = data[0];

  if (!isRecord(first)) return undefined;

  if (
    typeof first.name !== "string" ||
    typeof first.lat !== "number" ||
    typeof first.lon !== "number"
  ) {
    return undefined;
  }

  const localNames = isRecord(first.local_names)
    ? first.local_names
    : undefined;

  const city: City = {
    name:
      typeof localNames?.ru === "string"
        ? localNames.ru
        : first.name,
    latitude: first.lat,
    longitude: first.lon,
  };

  if (typeof first.country === "string") {
    city.country = first.country;
  }

  if (typeof first.state === "string") {
    city.state = first.state;
  }

  return city;
}

export function weatherUrl(
  base: string,
  city: City,
  apiKey: string
): URL {
  const url = new URL(base);

  url.searchParams.set("lat", String(city.latitude));
  url.searchParams.set("lon", String(city.longitude));
  url.searchParams.set("appid", apiKey);
  url.searchParams.set("units", "metric");
  url.searchParams.set("lang", "ru");

  return url;
}

export async function fetchCurrent(
  city: City,
  apiKey: string
): Promise<CurrentWeather> {
  const url = weatherUrl(CURRENT_URL, city, apiKey);
  const data = await fetchJson(url);

  if (!isRawCurrent(data)) {
    throw new Error("Неожиданный формат ответа");
  }

  return toCurrentWeather(data);
}

export async function fetchForecast(
  city: City,
  apiKey: string
): Promise<DayForecast[]> {
  const url = weatherUrl(FORECAST_URL, city, apiKey);
  const data = await fetchJson(url);

  if (!isRawForecast(data)) {
    throw new Error("Неожиданный формат ответа");
  }

  return groupByDay(data);
}

export function withTimeout<T>(
  promise: Promise<T>,
  ms: number
): Promise<T> {
  let timer: ReturnType<typeof setTimeout>;

  const timeoutPromise = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      reject(new Error("Превышено время ожидания"));
    }, ms);
  });

  return Promise.race([promise, timeoutPromise]).finally(() => {
    clearTimeout(timer);
  });
}

export async function loadMany<T>(
  cities: readonly City[],
  load: (city: City) => Promise<T>
): Promise<LoadResult<T>[]> {
  const results = await Promise.allSettled(
    cities.map((city) => load(city))
  );

  return results.map((result, index) => {
    const city = cities[index];

    if (result.status === "fulfilled") {
      return {
        status: "ok",
        city,
        value: result.value,
      };
    }

    return {
      status: "error",
      city,
      error: result.reason,
    };
  });
}
