
import {
  fetchCurrent,
  fetchForecast,
  searchCity,
  withTimeout,
} from "./api.mts";
import { CityNotFoundError } from "./errors.mts";
import {
  groupByDay,
  sameCity,
  toCurrentWeather,
} from "./forecast.mts";
import type { SampleEntry } from "./sample.mts";
import type {
  City,
  CurrentWeather,
  DayForecast,
  WeatherProvider,
} from "./types.mts";

export class OpenWeatherProvider implements WeatherProvider {
  constructor(
    private readonly apiKey: string,
    private readonly timeoutMs = 8000,
  ) {}

  async findCity(name: string): Promise<City> {
    const city = await withTimeout(
      searchCity(name, this.apiKey),
      this.timeoutMs,
    );

    if (!city) {
      throw new CityNotFoundError(name);
    }

    return city;
  }

  getCurrent(city: City): Promise<CurrentWeather> {
    return withTimeout(
      fetchCurrent(city, this.apiKey),
      this.timeoutMs,
    );
  }

  getForecast(city: City): Promise<DayForecast[]> {
    return withTimeout(
      fetchForecast(city, this.apiKey),
      this.timeoutMs,
    );
  }
}

export class FixtureProvider implements WeatherProvider {
  constructor(private readonly entries: readonly SampleEntry[]) {}

  async findCity(name: string): Promise<City> {
    const normalizedName = name.trim().toLocaleLowerCase();

    const entry = this.entries.find(
      (item) =>
        item.city.name.trim().toLocaleLowerCase() === normalizedName,
    );

    if (!entry) {
      throw new CityNotFoundError(name);
    }

    return entry.city;
  }

  async getCurrent(city: City): Promise<CurrentWeather> {
    const entry = this.lookup(city);

    return toCurrentWeather(entry.current);
  }

  async getForecast(city: City): Promise<DayForecast[]> {
    const entry = this.lookup(city);

    return groupByDay(entry.forecast);
  }

  private lookup(city: City): SampleEntry {
    const entry = this.entries.find(
      (item) => sameCity(item.city, city),
    );

    if (!entry) {
      throw new Error("Нет данных для этого города");
    }

    return entry;
  }
}

export class CachedProvider implements WeatherProvider {
  private readonly cityCache = new Map<string, Promise<City>>();
  private readonly currentCache = new Map<string, Promise<CurrentWeather>>();
  private readonly forecastCache = new Map<string, Promise<DayForecast[]>>();

  constructor(private readonly inner: WeatherProvider) {}

  findCity(name: string): Promise<City> {
    const key = name.trim().toLocaleLowerCase();

    return this.cached(
      this.cityCache,
      key,
      () => this.inner.findCity(name),
    );
  }

  getCurrent(city: City): Promise<CurrentWeather> {
    const key = this.cityKey(city);

    return this.cached(
      this.currentCache,
      key,
      () => this.inner.getCurrent(city),
    );
  }

  getForecast(city: City): Promise<DayForecast[]> {
    const key = this.cityKey(city);

    return this.cached(
      this.forecastCache,
      key,
      () => this.inner.getForecast(city),
    );
  }

  private cityKey(city: City): string {
    return `${city.latitude},${city.longitude}`;
  }

  private cached<T>(
    cache: Map<string, Promise<T>>,
    key: string,
    load: () => Promise<T>,
  ): Promise<T> {
    const existing = cache.get(key);

    if (existing) {
      return existing;
    }

    let promise: Promise<T>;

    promise = load().catch((error: unknown) => {
      if (cache.get(key) === promise) {
        cache.delete(key);
      }

      throw error;
    });

    cache.set(key, promise);

    return promise;
  }
}
