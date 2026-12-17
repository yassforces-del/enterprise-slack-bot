import axios from 'axios';
import logger from '../src/utils/logger';
import { retry } from '../src/utils/retry';
import { weatherCircuitBreaker } from '../src/utils/circuitBreaker';
import * as weatherModule from '../src/infrastructure/external-apis/weather' ;
import { cache, CACHE_DURATION, getApiKey } from '../src/infrastructure/external-apis/weather' ;

jest.mock('axios');
const mockedAxios = jest.mocked(axios);

jest.mock('../src/utils/logger', () => ({
  __esModule: true,
  default: {
    info: jest.fn(),
    error: jest.fn(),
    warn: jest.fn(),
  },
}));
const mockLogger = jest.mocked(logger);

jest.mock('../src/utils/retry', () => ({
  retry: jest.fn().mockImplementation(async (fn: () => Promise<unknown>) => fn()),
}));
const mockRetry = jest.mocked(retry);

jest.mock('../src/utils/circuitBreaker', () => ({
  weatherCircuitBreaker: {
    execute: jest.fn().mockImplementation(async (fn: () => Promise<unknown>) => fn()),
  },
}));
const mockCircuitBreaker = jest.mocked(weatherCircuitBreaker);

interface WeatherData {
  main: { temp: number; feels_like: number; humidity: number };
  weather: Array<{ description: string; icon: string }>;
  wind: { speed: number };
}

interface MockAxiosResponse {
  data: WeatherData;
  status: number;
  statusText: string;
  headers: Record<string, string>;
  config: Record<string, unknown>;
}

interface MockCityResponse {
  data: {
    list: Array<{
      name: string;
      sys: { country: string };
    }>;
  };
  status: number;
  statusText: string;
  headers: Record<string, string>;
  config: Record<string, unknown>;
}

describe('getWeatherByCity', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    cache.clear();
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  test('returns weather data for a city', async () => {
    const mockResponse: MockAxiosResponse = {
      data: {
        main: { temp: 20, feels_like: 20, humidity: 80 },
        weather: [{ description: 'clear', icon: '01d' }],
        wind: { speed: 5 },
      },
      status: 200,
      statusText: 'OK',
      headers: {},
      config: {},
    };

    (mockedAxios.get as unknown as jest.Mock).mockResolvedValue(mockResponse);

    const result = await weatherModule.getWeatherByCity('Paris', 'test_key');

    expect(result).toEqual({
      main: { temp: 20, feels_like: 20, humidity: 80 },
      weather: [{ description: 'clear', icon: '01d' }],
      wind: { speed: 5 },
    });
    expect(mockCircuitBreaker.execute).toHaveBeenCalledTimes(1);
    expect(mockRetry).toHaveBeenCalledTimes(1);
    expect(mockRetry).toHaveBeenCalledWith(expect.any(Function), 3, 1000);
  });

  test('cache hit - returns data from cache', async () => {
    const cachedData: WeatherData = {
      main: { temp: 25, feels_like: 25, humidity: 80 },
      weather: [{ description: 'cloudy', icon: '04d' }],
      wind: { speed: 5 },
    };
    cache.set('weather_Paris', { data: cachedData, timestamp: Date.now() });

    const result = await weatherModule.getWeatherByCity('Paris', 'test_key');

    expect(result).toEqual(cachedData);
    expect(mockLogger.info).toHaveBeenCalledWith('Cache hit', { city: 'Paris' });
    expect(mockCircuitBreaker.execute).not.toHaveBeenCalled();
  });

  test('cache expired - refetch from API', async () => {
    const cachedData: WeatherData = {
      main: { temp: 25, feels_like: 25, humidity: 80 },
      weather: [{ description: 'cloudy', icon: '04d' }],
      wind: { speed: 5 },
    };
    const now = 1000000;
    jest.spyOn(Date, 'now').mockReturnValue(now);
    cache.set('weather_Paris', {
      data: cachedData,
      timestamp: now - (CACHE_DURATION + 1),
    });

    const mockResponse: MockAxiosResponse = {
      data: {
        main: { temp: 20, feels_like: 20, humidity: 80 },
        weather: [{ description: 'clear', icon: '01d' }],
        wind: { speed: 5 },
      },
      status: 200,
      statusText: 'OK',
      headers: {},
      config: {},
    };

    (mockedAxios.get as unknown as jest.Mock).mockResolvedValue(mockResponse);

    const result = await weatherModule.getWeatherByCity('Paris', 'test_key');

    expect(result).toEqual({
      main: { temp: 20, feels_like: 20, humidity: 80 },
      weather: [{ description: 'clear', icon: '01d' }],
      wind: { speed: 5 },
    });
    expect(mockLogger.info).toHaveBeenCalledWith('Cache miss - fetching from API', {
      city: 'Paris',
    });
  });

  test('cache expired - API error', async () => {
    const cachedData: WeatherData = {
      main: { temp: 20, feels_like: 20, humidity: 80 },
      weather: [{ description: 'clear', icon: '01d' }],
      wind: { speed: 5 },
    };
    const now = 1000000;
    jest.spyOn(Date, 'now').mockReturnValue(now);
    cache.set('weather_Paris', {
      data: cachedData,
      timestamp: now - (CACHE_DURATION + 1),
    });

    (mockRetry as unknown as jest.Mock).mockRejectedValue(new Error('API error'));

    await expect(weatherModule.getWeatherByCity('Paris', 'test_key')).rejects.toThrow(
      'API error'
    );
    expect(mockRetry).toHaveBeenCalledTimes(1);
  });
});

describe('searchCities', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    cache.clear();
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  test('returns list of cities', async () => {
    const query = 'par';
    const mockResponse: MockCityResponse = {
      data: {
        list: [{ name: 'Paris', sys: { country: 'FR' } }],
      },
      status: 200,
      statusText: 'OK',
      headers: {},
      config: {},
    };

    (mockedAxios.get as unknown as jest.Mock).mockResolvedValue(mockResponse);

    const result = await weatherModule.searchCities(query, 'test_key');

    expect(result).toEqual([{ name: 'Paris', country: 'FR' }]);
    expect(mockLogger.info).toHaveBeenCalledWith('Searching for cities', { query });
  });

  test('returns empty list if query is too short', async () => {
    const query = 'p';
    const result = await weatherModule.searchCities(query, 'test_key');

    expect(result).toEqual([]);
    expect(mockedAxios.get).not.toHaveBeenCalled();
  });

  test('handles API errors', async () => {
    const query = 'par';
    const error = new Error('API error');

    (mockedAxios.get as unknown as jest.Mock).mockRejectedValue(error);

    await expect(weatherModule.searchCities(query, 'test_key')).rejects.toThrow('API error');
    expect(mockLogger.error).toHaveBeenCalledWith('Error searching cities', {
      query,
      error: 'API error',
    });
  });
});

describe('getApiKey', () => {
  const originalEnv = process.env.OPENWEATHER_API_KEY;

  afterEach(() => {
    process.env.OPENWEATHER_API_KEY = originalEnv;
  });

  test('returns API key from environment variables', () => {
    process.env.OPENWEATHER_API_KEY = 'my-test-key';
    expect(getApiKey()).toBe('my-test-key');
  });

  test('returns empty string if key is missing', () => {
    delete process.env.OPENWEATHER_API_KEY;
    expect(getApiKey()).toBe('');
  });
});