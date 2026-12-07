
// Часть 5. Консольное приложение: разбор команд и их выполнение.
import { loadMany } from "./api.mts";
import { describeError } from "./errors.mts";
import {
  addCity,
  cityLabel,
  rankByTemperature,
  removeCity,
  sameCity,
} from "./forecast.mts";
import {
  CompactFormatter,
  DetailedFormatter,
  formatCard,
  formatCurrent,
} from "./formatters.mts";
import type {
  City,
  CityWeather,
  Command,
  TemperatureUnit,
  WeatherProvider,
} from "./types.mts";
import {
  assertNever,
  formatTemperature,
  parseCoordinates,
} from "./units.mts";

export const DEFAULT_DAYS = 3;
export const MAX_DAYS = 5;

export const EMPTY_LIST_TEXT =
  "Список пуст. Добавьте город: add Москва";

export const HELP_TEXT = [
  "Команды:",
  "  add <город>       добавить город в список",
  "  remove <город>    убрать город из списка",
  "  list              показать список городов",
  "  show              погода сейчас во всех городах списка",
  "  top               рейтинг городов списка: где сейчас теплее",
  "  forecast [дней]   краткий прогноз по всем городам (1–5 дней, по умолчанию 3)",
  "  city <город>      погода сейчас и подробный прогноз для любого города",
  "  at <шир> <долг>   то же по координатам",
  "  units c|f         градусы Цельсия или Фаренгейта",
  "  help              эта справка",
  "  exit              выход",
].join("\n");

export function parseCommand(line: string): Command {
  const trimmed = line.trim();

  if (!trimmed) {
    return { type: "empty" };
  }

  const parts = trimmed.split(/\s+/);
  const action = parts[0].toLowerCase();
  const argument = parts.slice(1).join(" ");

  switch (action) {
    case "add":
      return argument
        ? { type: "add", name: argument }
        : { type: "invalid", message: "Используйте: add <город>" };

    case "remove":
      return argument
        ? { type: "remove", name: argument }
        : { type: "invalid", message: "Используйте: remove <город>" };

    case "city":
      return argument
        ? { type: "city", name: argument }
        : { type: "invalid", message: "Используйте: city <город>" };

    case "forecast": {
      if (!argument) {
        return { type: "forecast", days: DEFAULT_DAYS };
      }

      if (!/^\d+$/.test(argument)) {
        return {
          type: "invalid",
          message: `Укажите число дней от 1 до ${MAX_DAYS}: forecast 3`,
        };
      }

      const days = Number(argument);

      if (days < 1 || days > MAX_DAYS) {
        return {
          type: "invalid",
          message: `Количество дней должно быть от 1 до ${MAX_DAYS}`,
        };
      }

      return { type: "forecast", days };
    }

    case "units": {
      const unit = argument.toLowerCase();

      if (unit === "c" || unit === "celsius") {
        return { type: "units", unit: "celsius" };
      }

      if (unit === "f" || unit === "fahrenheit") {
        return { type: "units", unit: "fahrenheit" };
      }

      return {
        type: "invalid",
        message: "Используйте: units c или units f",
      };
    }

    case "at": {
      const coordinates = parts.length === 3
        ? parseCoordinates(parts[1], parts[2])
        : undefined;

      return coordinates
        ? { type: "at", coordinates }
        : {
            type: "invalid",
            message: "Используйте: at <широта> <долгота>",
          };
    }

    case "list":
    case "show":
    case "top":
    case "help":
    case "exit":
      if (parts.length > 1) {
        return {
          type: "invalid",
          message: `Команда ${action} не принимает аргументы`,
        };
      }

      return { type: action };

    default:
      return { type: "unknown", input: trimmed };
  }
}

export class WeatherApp {
  private cityList: City[];
  private currentUnit: TemperatureUnit = "celsius";

  constructor(
    private readonly provider: WeatherProvider,
    cities: readonly City[] = [],
  ) {
    this.cityList = [...cities];
  }

  get cities(): City[] {
    return [...this.cityList];
  }

  get unit(): TemperatureUnit {
    return this.currentUnit;
  }

  async execute(command: Command): Promise<string> {
    try {
      switch (command.type) {
        case "add":
          return await this.add(command.name);

        case "remove":
          return this.remove(command.name);

        case "list":
          return this.list();

        case "show":
          return await this.show();

        case "top":
          return await this.top();

        case "forecast":
          return await this.forecast(command.days);

        case "city":
          return await this.city(command.name);

        case "at":
          return await this.at(command.coordinates);

        case "units":
          return this.units(command.unit);

        case "help":
          return HELP_TEXT;

        case "exit":
          return "До встречи!";

        case "empty":
          return "";

        case "invalid":
          return command.message;

        case "unknown":
          return `Неизвестная команда: ${command.input}. Список команд: help`;

        default:
          return assertNever(command);
      }
    } catch (error) {
      return describeError(error);
    }
  }

  private async add(name: string): Promise<string> {
    const city = await this.provider.findCity(name);

    if (this.cityList.some((item) => sameCity(item, city))) {
      return `Уже в списке: ${cityLabel(city)}`;
    }

    this.cityList = addCity(this.cityList, city);

    return `Добавлен: ${cityLabel(city)}`;
  }

  private remove(name: string): string {
    const existing = this.cityList.find(
      (city) =>
        city.name.trim().toLowerCase() === name.trim().toLowerCase(),
    );

    if (!existing) {
      return `Нет в списке: ${name}`;
    }

    this.cityList = removeCity(this.cityList, name);

    return `Удалён: ${existing.name}`;
  }

  private list(): string {
    if (this.cityList.length === 0) {
      return EMPTY_LIST_TEXT;
    }

    return this.cityList
      .map((city, index) => `${index + 1}. ${cityLabel(city)}`)
      .join("\n");
  }

  private async show(): Promise<string> {
    if (this.cityList.length === 0) {
      return EMPTY_LIST_TEXT;
    }

    const results = await loadMany(
      this.cityList,
      (city) => this.provider.getCurrent(city),
    );

    return results
      .map((result) => {
        if (result.status === "error") {
          return `${cityLabel(result.city)}: ${describeError(result.error)}`;
        }

        return `${cityLabel(result.city)}: ${formatCurrent(result.value, this.currentUnit).join(" | ")}`;
      })
      .join("\n");
  }

  private async top(): Promise<string> {
    if (this.cityList.length === 0) {
      return EMPTY_LIST_TEXT;
    }

    const results = await loadMany(
      this.cityList,
      (city) => this.provider.getCurrent(city),
    );

    const successful: CityWeather[] = [];
    const errors: string[] = [];

    for (const result of results) {
      if (result.status === "ok") {
        successful.push({
          city: result.city,
          current: result.value,
        });
      } else {
        errors.push(
          `${cityLabel(result.city)}: ${describeError(result.error)}`,
        );
      }
    }

    const ranking = rankByTemperature(successful);

    const lines = ranking.map(
      (item, index) =>
        `${index + 1}. ${item.city.name}  ${formatTemperature(item.current.temperature, this.currentUnit)}`,
    );

    return [...lines, ...errors].join("\n");
  }

  private async forecast(days: number): Promise<string> {
    if (this.cityList.length === 0) {
      return EMPTY_LIST_TEXT;
    }

    const results = await loadMany(
      this.cityList,
      (city) => this.provider.getForecast(city),
    );

    const formatter = new CompactFormatter(this.currentUnit);

    return results
      .map((result) => {
        if (result.status === "error") {
          return `${cityLabel(result.city)}: ${describeError(result.error)}`;
        }

        return formatter.format({
          city: result.city,
          days: result.value.slice(0, days),
        }).join("\n");
      })
      .join("\n\n");
  }

  private async city(name: string): Promise<string> {
    const foundCity = await this.provider.findCity(name);

    const [current, forecast] = await Promise.all([
      this.provider.getCurrent(foundCity),
      this.provider.getForecast(foundCity),
    ]);

    const card = formatCard(
      foundCity,
      current,
      this.currentUnit,
    );

    const details = new DetailedFormatter(this.currentUnit).format({
      city: foundCity,
      days: forecast,
    });

    return [...card, "", ...details].join("\n");
  }

  private async at(
    coordinates: readonly [number, number],
  ): Promise<string> {
    const [latitude, longitude] = coordinates;

    const foundCity: City = {
      name: `${latitude}, ${longitude}`,
      latitude,
      longitude,
    };

    const [current, forecast] = await Promise.all([
      this.provider.getCurrent(foundCity),
      this.provider.getForecast(foundCity),
    ]);

    const card = formatCard(
      foundCity,
      current,
      this.currentUnit,
    );

    const details = new DetailedFormatter(this.currentUnit).format({
      city: foundCity,
      days: forecast,
    });

    return [...card, "", ...details].join("\n");
  }

  private units(unit: TemperatureUnit): string {
    this.currentUnit = unit;

    return unit === "celsius"
      ? "Единицы: °C"
      : "Единицы: °F";
  }
}
