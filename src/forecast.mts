
import type {
  City,
  CityWeather,
  CurrentWeather,
  DayForecast,
  RawCurrent,
  RawForecast,
} from "./types.mts";

export function cityLabel(city: City): string {
  return city.country
    ? `${city.name}, ${city.country}`
    : city.name;
}

export function sameCity(a: City, b: City): boolean {
  return (
    a.latitude === b.latitude &&
    a.longitude === b.longitude
  );
}

export function toCurrentWeather(raw: RawCurrent): CurrentWeather {
  return {
    temperature: raw.main.temp,
    feelsLike: raw.main.feels_like,
    humidity: raw.main.humidity,
    windSpeed: raw.wind.speed,
    windDegrees: raw.wind.deg ?? 0,
    conditionId: raw.weather[0]?.id ?? 0,
    description: raw.weather[0]?.description ?? "нет данных",
    precipitation:
      (raw.rain?.["1h"] ?? 0) +
      (raw.snow?.["1h"] ?? 0),
  };
}

export function localDate(
  unixSeconds: number,
  timezoneSeconds: number
): string {
  return new Date(
    (unixSeconds + timezoneSeconds) * 1000
  )
    .toISOString()
    .slice(0, 10);
}

export function mostFrequent(
  items: readonly string[]
): string | undefined {
  if (items.length === 0) return undefined;

  const counts = items.reduce<Record<string, number>>(
    (result, item) => {
      result[item] = (result[item] ?? 0) + 1;
      return result;
    },
    {}
  );

  let mostCommon: string | undefined;
  let maxCount = 0;

  for (const item of items) {
    if (counts[item] > maxCount) {
      mostCommon = item;
      maxCount = counts[item];
    }
  }

  return mostCommon;
}

export function groupByDay(raw: RawForecast): DayForecast[] {
  const groups = new Map<string, typeof raw.list>();

  for (const entry of raw.list) {
    const date = localDate(entry.dt, raw.city.timezone);

    if (!groups.has(date)) {
      groups.set(date, []);
    }

    groups.get(date)!.push(entry);
  }

  return Array.from(groups.entries()).map(([date, entries]) => {
    const temperatures = entries.map(
      (entry) => entry.main.temp
    );

    const precipitation = entries.reduce(
      (sum, entry) =>
        sum +
        (entry.rain?.["3h"] ?? 0) +
        (entry.snow?.["3h"] ?? 0),
      0
    );

    const descriptions = entries
      .map((entry) => entry.weather[0]?.description)
      .filter((description): description is string =>
        description !== undefined
      );

    return {
      date,
      min: Math.min(...temperatures),
      max: Math.max(...temperatures),
      precipitation: Math.round(precipitation * 10) / 10,
      description: mostFrequent(descriptions) ?? "нет данных",
    };
  });
}

export function warmestDay(
  days: readonly DayForecast[]
): DayForecast | undefined {
  if (days.length === 0) return undefined;

  return days.reduce((warmest, day) =>
    day.max > warmest.max ? day : warmest
  );
}

export interface WeekSummary {
  min: number;
  max: number;
  totalPrecipitation: number;
  rainyDays: number;
  warmestDate: string;
}

export function summarize(
  days: readonly DayForecast[]
): WeekSummary | undefined {
  if (days.length === 0) return undefined;

  const warmest = warmestDay(days)!;

  const min = Math.min(...days.map((day) => day.min));
  const max = Math.max(...days.map((day) => day.max));

  const totalPrecipitation = days.reduce(
    (sum, day) => sum + day.precipitation,
    0
  );

  const rainyDays = days.filter(
    (day) => day.precipitation >= 1
  ).length;

  return {
    min,
    max,
    totalPrecipitation:
      Math.round(totalPrecipitation * 10) / 10,
    rainyDays,
    warmestDate: warmest.date,
  };
}

export function rankByTemperature(
  items: readonly CityWeather[]
): CityWeather[] {
  return [...items].sort(
    (a, b) => b.current.temperature - a.current.temperature
  );
}

export function addCity(
  cities: readonly City[],
  city: City
): City[] {
  if (cities.some((existing) => sameCity(existing, city))) {
    return [...cities];
  }

  return [...cities, city];
}

export function removeCity(
  cities: readonly City[],
  name: string
): City[] {
  const normalizedName = name.trim().toLowerCase();

  return cities.filter(
    (city) => city.name.trim().toLowerCase() !== normalizedName
  );
}

export function serializeCities(
  cities: readonly City[]
): string {
  return JSON.stringify(cities, null, 2);
}
