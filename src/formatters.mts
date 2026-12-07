
import { ART_WIDTH, WEATHER_ART } from "./art.mts";
import { cityLabel, summarize } from "./forecast.mts";
import type {
  City,
  CityForecast,
  CurrentWeather,
  DayForecast,
  TemperatureUnit,
} from "./types.mts";
import {
  conditionIcon,
  formatPrecipitation,
  formatTemperature,
  formatWind,
} from "./units.mts";

export function formatCurrent(
  current: CurrentWeather,
  unit: TemperatureUnit = "celsius",
): string[] {
  const lines = [
    `${conditionIcon(current.conditionId)} ${formatTemperature(current.temperature, unit)} (ощущается как ${formatTemperature(current.feelsLike, unit)})`,
    current.description,
    `Ветер: ${formatWind(current.windSpeed, current.windDegrees)}`,
    `Влажность: ${current.humidity}%`,
  ];

  if (current.precipitation > 0) {
    lines.push(`Осадки: ${formatPrecipitation(current.precipitation)}`);
  }

  return lines;
}

export function weatherArt(id: number): readonly string[] {
  if (id >= 200 && id < 300) return WEATHER_ART.storm;
  if (id >= 300 && id < 400) return WEATHER_ART.drizzle;
  if (id >= 500 && id < 600) return WEATHER_ART.rain;
  if (id >= 600 && id < 700) return WEATHER_ART.snow;
  if (id >= 700 && id < 800) return WEATHER_ART.fog;
  if (id === 800) return WEATHER_ART.clear;
  if (id >= 801 && id < 900) return WEATHER_ART.clouds;

  return WEATHER_ART.unknown;
}

export function besideArt(
  art: readonly string[],
  lines: readonly string[],
): string[] {
  const count = Math.max(art.length, lines.length);
  const result: string[] = [];

  for (let i = 0; i < count; i++) {
    const pictureLine = art[i] ?? "";
    const textLine = lines[i] ?? "";

    result.push(
      `${pictureLine.padEnd(ART_WIDTH)}  ${textLine}`.trimEnd(),
    );
  }

  return result;
}

export function formatCard(
  city: City,
  current: CurrentWeather,
  unit: TemperatureUnit = "celsius",
): string[] {
  return besideArt(
    weatherArt(current.conditionId),
    [cityLabel(city), ...formatCurrent(current, unit)],
  );
}

export abstract class ForecastFormatter {
  constructor(protected readonly unit: TemperatureUnit = "celsius") {}

  protected abstract formatDay(day: DayForecast): string;

  format(forecast: CityForecast): string[] {
    return [
      cityLabel(forecast.city),
      ...forecast.days.map((day) => this.formatDay(day)),
    ];
  }
}

export class CompactFormatter extends ForecastFormatter {
  protected formatDay(day: DayForecast): string {
    const date = day.date.slice(5);
    const min = formatTemperature(day.min, this.unit);
    const max = formatTemperature(day.max, this.unit);

    return `${date}  ${min} … ${max}  ${day.description}`;
  }
}


export class DetailedFormatter extends ForecastFormatter {
  protected formatDay(day: DayForecast): string {
    const min = formatTemperature(day.min, this.unit);
    const max = formatTemperature(day.max, this.unit);
    const precipitation = formatPrecipitation(day.precipitation);

    return `${day.date}: ${day.description}, ${min} … ${max}, осадки: ${precipitation}`;
  }

  override format(forecast: CityForecast): string[] {
    const lines = super.format(forecast);
    const summary = summarize(forecast.days);

    if (summary) {
      lines.push(
        `Итого: минимум ${formatTemperature(summary.min, this.unit)}, максимум ${formatTemperature(summary.max, this.unit)}`,
        `Осадки всего: ${formatPrecipitation(summary.totalPrecipitation)}, дождливых дней: ${summary.rainyDays}`,
        `Самый тёплый день: ${summary.warmestDate}`,
      );
    }

    return lines;
  }
}
