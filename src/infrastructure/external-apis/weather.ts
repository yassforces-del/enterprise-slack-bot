import axios from 'axios';
import logger from '..//../utils/logger';
import { retry } from '../../utils/retry';
import { weatherCircuitBreaker } from '../../utils/circuitBreaker';

export function getApiKey() {
  return process.env.OPENWEATHER_API_KEY || '';
}

const OPENWEATHER_BASE_URL = 'https://api.openweathermap.org/data/2.5';

interface WeatherData {
  main: { temp: number; feels_like: number; humidity: number };
  weather: Array<{ description: string; icon: string }>;
  wind: { speed: number };
}

interface CitySearchResponse {
  list: Array<{
    name: string;
    sys: { country: string };
  }>;
}

export const cache = new Map<string, { data: WeatherData; timestamp: number }>();
export const CACHE_DURATION = 5 * 60 * 1000;

export async function getWeatherByCity(city: string, apiKey = getApiKey()) {
  const cacheKey = `weather_${city}`;
  const now = Date.now();

  const cached = cache.get(cacheKey);
  if (cached && now - cached.timestamp < CACHE_DURATION) {
    logger.info('Cache hit', { city });
    return cached.data;
  }

  logger.info('Cache miss - fetching from API', { city });

  const weatherData = await weatherCircuitBreaker.execute(
    () => retry(
      async () => {
        const res = await axios.get<WeatherData>(`${OPENWEATHER_BASE_URL}/weather`, {
          params: { q: city, appid: apiKey, units: 'metric', lang: 'en' },
          timeout: 5000
        });
        return res.data;
      },
      3,
      1000
    )
  );

  cache.set(cacheKey, { data: weatherData, timestamp: now });
  return weatherData;
}

export async function searchCities(query: string, apiKey = getApiKey()): Promise<Array<{ name: string; country: string }>> {
  if (!query || query.length < 2) return [];

  try {
    logger.info('Searching for cities', { query });

    const response = await axios.get<CitySearchResponse>(`${OPENWEATHER_BASE_URL}/find`, {
      params: { q: query, appid: apiKey, type: 'like', cnt: 10 },
      timeout: 5000
    });

    return response.data.list.map((city) => ({
      name: city.name,
      country: city.sys.country
    }));

  } catch (error) {
    logger.error('Error searching cities', { error: (error instanceof Error) ? error.message : 'Unknown error', query });
    throw error;
  }
}