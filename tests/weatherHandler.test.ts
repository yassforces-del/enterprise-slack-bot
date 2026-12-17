import { App } from '@slack/bolt';
import logger from '../src/utils/logger';
import { getWeatherByCity, searchCities, cache } from '../src/infrastructure/external-apis/weather';
import { registerWeatherHandlers } from '../src/handlers/weatherHandler';
import type { WebClient } from '@slack/web-api';

jest.mock('../src/utils/logger', () => ({
  __esModule: true,
  default: {
    info: jest.fn(),
    warn: jest.fn(),
    error: jest.fn(),
  },
}));

jest.mock('../src/infrastructure/external-apis/weather', () => ({
  getWeatherByCity: jest.fn(),
  searchCities: jest.fn(),
  cache: new Map(),
}));

const mockLogger = jest.mocked(logger);
const mockGetWeatherByCity = jest.mocked(getWeatherByCity);
const mockSearchCities = jest.mocked(searchCities);

interface MockApp {
  message: jest.Mock;
  event: jest.Mock;
  action: jest.Mock;
  view: jest.Mock;
  shortcut: jest.Mock;
  options: jest.Mock;
}

const mockApp = (): MockApp =>
  ({
    message: jest.fn(),
    event: jest.fn(),
    action: jest.fn(),
    view: jest.fn(),
    shortcut: jest.fn(),
    options: jest.fn(),
  });

const getMessageHandler = (app: MockApp, pattern: string | RegExp) =>
  (app.message).mock.calls.find((call: unknown[]) => {
    const callPattern = call[0];
    if (callPattern instanceof RegExp && pattern instanceof RegExp) {
      return callPattern.toString() === pattern.toString();
    }
    return callPattern === pattern;
  })?.[1] as ((args: unknown) => Promise<void>) | undefined;

const getActionHandler = (app: MockApp, pattern: string) =>
  (app.action).mock.calls.find((call: unknown[]) => call[0] === pattern)?.[1] as
    | ((args: unknown) => Promise<void>)
    | undefined;

const getViewHandler = (app: MockApp, pattern: string) =>
  (app.view).mock.calls.find((call: unknown[]) => call[0] === pattern)?.[1] as
    | ((args: unknown) => Promise<void>)
    | undefined;

const getOptionsHandler = (app: MockApp, pattern: string) =>
  (app.options).mock.calls.find((call: unknown[]) => call[0] === pattern)?.[1] as
    | ((args: unknown) => Promise<void>)
    | undefined;

interface MockWeatherData {
  main: { temp: number; feels_like: number; humidity: number };
  weather: Array<{ description: string; icon: string }>;
  wind: { speed: number };
}

const mockWeatherData: MockWeatherData = {
  main: { temp: 20.4, feels_like: 18.2, humidity: 65 },
  weather: [{ description: 'clear sky', icon: '01d' }],
  wind: { speed: 5.5 },
};

describe('registerWeatherHandlers', () => {
  let mockSay: jest.Mock;
  let mockAck: jest.Mock;
  let mockClient: jest.Mocked<WebClient>;
  let app: MockApp;

  beforeEach(() => {
    jest.clearAllMocks();
    mockSay = jest.fn().mockResolvedValue(undefined);
    mockAck = jest.fn().mockResolvedValue(undefined);
    mockClient = {
      views: { open: jest.fn().mockResolvedValue({ ok: true }) },
      chat: { postMessage: jest.fn().mockResolvedValue({ ok: true }) },
    } as unknown as jest.Mocked<WebClient>;
    app = mockApp();
    registerWeatherHandlers(app as unknown as App);
  });

  describe('message weather', () => {
    test('registers the weather message handler', () => {
      expect(app.message).toHaveBeenCalledWith('meteo', expect.any(Function));
    });

    test('logs and sends blocks message', async () => {
      const handler = getMessageHandler(app, 'meteo');

      if (!handler) {
        throw new Error('Handler not found');
      }

      await handler({ message: { user: 'U123' }, say: mockSay });

      expect(mockLogger.info).toHaveBeenCalledWith('Weather command', { userId: 'U123' });
      expect(mockSay).toHaveBeenCalledTimes(1);
      expect(mockSay).toHaveBeenCalledWith(
        expect.objectContaining({
          text: 'Check the weather',
          blocks: expect.arrayContaining([
            expect.objectContaining({ type: 'section' }),
            expect.objectContaining({
              type: 'actions',
              elements: expect.arrayContaining([
                expect.objectContaining({ action_id: 'open_weather_modal' }),
              ]),
            }),
          ]),
        })
      );
    });
  });

  describe('message cache-info', () => {
    test('registers the cache-info message handler', () => {
      expect(app.message).toHaveBeenCalledWith('cache-info', expect.any(Function));
    });

    test('displays empty cache', async () => {
      const handler = getMessageHandler(app, 'cache-info');

      if (!handler) {
        throw new Error('Handler not found');
      }

      await handler({ say: mockSay });

      expect(mockSay).toHaveBeenCalledWith(
        expect.objectContaining({ text: expect.stringContaining('Empty') })
      );
    });

    test('displays cache entries with age', async () => {
      const handler = getMessageHandler(app, 'cache-info');

      if (!handler) {
        throw new Error('Handler not found');
      }

      const baseTime = 1640000000000;
      const dateSpy = jest.spyOn(Date, 'now');
      dateSpy.mockReturnValue(baseTime);
      cache.set('Paris', { timestamp: Date.now(), data: mockWeatherData });
      dateSpy.mockReturnValue(baseTime + 2 * 60 * 1000);

      try {
        await handler({ say: mockSay });
        expect(mockSay).toHaveBeenCalledWith(
          expect.objectContaining({ text: expect.stringContaining('Paris') })
        );
      } finally {
        dateSpy.mockRestore();
        cache.clear();
      }
    });
  });

  describe('action open_weather_modal', () => {
    test('registers the open_weather_modal action handler', () => {
      expect(app.action).toHaveBeenCalledWith('open_weather_modal', expect.any(Function));
    });

    test('calls ack, logs and opens weather modal', async () => {
      const handler = getActionHandler(app, 'open_weather_modal');

      if (!handler) {
        throw new Error('Handler not found');
      }

      await handler({
        ack: mockAck,
        body: { trigger_id: 'T123', user: { id: 'U123' } },
        client: mockClient,
      });

      expect(mockAck).toHaveBeenCalledTimes(1);
      expect(mockLogger.info).toHaveBeenCalledWith('Opening weather modal', { userId: 'U123' });
      expect(mockClient.views.open).toHaveBeenCalledWith(
        expect.objectContaining({
          trigger_id: 'T123',
          view: expect.objectContaining({ callback_id: 'weather_modal', type: 'modal' }),
        })
      );
      expect(mockLogger.info).toHaveBeenCalledWith('✅ Weather modal opened');
    });

    test('logs error when views.open throws', async () => {
      const handler = getActionHandler(app, 'open_weather_modal');

      if (!handler) {
        throw new Error('Handler not found');
      }

      (mockClient.views.open as jest.Mock).mockRejectedValueOnce(new Error('Slack API error'));

      await handler({
        ack: mockAck,
        body: { trigger_id: 'T123', user: { id: 'U123' } },
        client: mockClient,
      });

      expect(mockLogger.error).toHaveBeenCalledWith(
        'Error opening weather modal',
        { error: 'Slack API error', userId: 'U123' }
      );
    });
  });

  describe('options city_select', () => {
    test('registers the city_select options handler', () => {
      expect(app.options).toHaveBeenCalledWith('city_select', expect.any(Function));
    });

    test('returns cities matching query', async () => {
      const handler = getOptionsHandler(app, 'city_select');

      if (!handler) {
        throw new Error('Handler not found');
      }

      mockSearchCities.mockResolvedValueOnce([
        { name: 'Paris', country: 'FR' },
        { name: 'Pau', country: 'FR' },
      ]);

      await handler({ options: { value: 'Par' }, ack: mockAck });

      expect(mockSearchCities).toHaveBeenCalledWith('Par');
      expect(mockAck).toHaveBeenCalledWith(
        expect.objectContaining({
          options: expect.arrayContaining([
            expect.objectContaining({ value: 'Paris' }),
          ]),
        })
      );
    });

    test('returns no city found when empty results', async () => {
      const handler = getOptionsHandler(app, 'city_select');

      if (!handler) {
        throw new Error('Handler not found');
      }

      mockSearchCities.mockResolvedValueOnce([]);

      await handler({ options: { value: 'xyz' }, ack: mockAck });

      expect(mockAck).toHaveBeenCalledWith(
        expect.objectContaining({
          options: expect.arrayContaining([
            expect.objectContaining({ value: 'none' }),
          ]),
        })
      );
    });

    test('returns error option when searchCities throws', async () => {
      const handler = getOptionsHandler(app, 'city_select');

      if (!handler) {
        throw new Error('Handler not found');
      }

      mockSearchCities.mockRejectedValueOnce(new Error('API error'));

      await handler({ options: { value: 'Par' }, ack: mockAck });

      expect(mockLogger.error).toHaveBeenCalledWith('Error loading cities', {
        error: 'API error',
      });
      expect(mockAck).toHaveBeenCalledWith(
        expect.objectContaining({
          options: expect.arrayContaining([
            expect.objectContaining({ value: 'error' }),
          ]),
        })
      );
    });

    test('logs error when fallback ack throws', async () => {
      const handler = getOptionsHandler(app, 'city_select');

      if (!handler) {
        throw new Error('Handler not found');
      }

      mockSearchCities.mockRejectedValueOnce(new Error('API error'));
      mockAck.mockRejectedValueOnce(new Error('ack error'));

      await handler({ options: { value: 'Par' }, ack: mockAck });

      expect(mockLogger.error).toHaveBeenCalledWith('Error in catch ack', {
        error: 'ack error',
      });
    });
  });

  describe('view weather_modal', () => {
    test('registers the weather_modal view handler', () => {
      expect(app.view).toHaveBeenCalledWith('weather_modal', expect.any(Function));
    });

    test('returns error when no city selected', async () => {
      const handler = getViewHandler(app, 'weather_modal');

      if (!handler) {
        throw new Error('Handler not found');
      }

      await handler({
        ack: mockAck,
        body: { user: { id: 'U123' } },
        view: {
          state: {
            values: { city_block: { city_select: { selected_option: null } } },
          },
        },
        client: mockClient,
      });

      expect(mockAck).toHaveBeenCalledWith({
        response_action: 'errors',
        errors: { city_block: 'Please select a valid city' },
      });
    });

    test('returns error when city is none', async () => {
      const handler = getViewHandler(app, 'weather_modal');

      if (!handler) {
        throw new Error('Handler not found');
      }

      await handler({
        ack: mockAck,
        body: { user: { id: 'U123' } },
        view: {
          state: {
            values: {
              city_block: { city_select: { selected_option: { value: 'none' } } },
            },
          },
        },
        client: mockClient,
      });

      expect(mockAck).toHaveBeenCalledWith({
        response_action: 'errors',
        errors: { city_block: 'Please select a valid city' },
      });
    });

    test('fetches weather and sends DM on valid city', async () => {
      const handler = getViewHandler(app, 'weather_modal');

      if (!handler) {
        throw new Error('Handler not found');
      }

      (mockGetWeatherByCity as jest.Mock).mockResolvedValueOnce(mockWeatherData);

      await handler({
        ack: mockAck,
        body: { user: { id: 'U123' } },
        view: {
          state: {
            values: {
              city_block: { city_select: { selected_option: { value: 'Paris' } } },
            },
          },
        },
        client: mockClient,
      });

      expect(mockAck).toHaveBeenCalledTimes(1);
      expect(mockGetWeatherByCity).toHaveBeenCalledWith('Paris');
      expect(mockClient.chat.postMessage).toHaveBeenCalledWith(
        expect.objectContaining({ channel: 'U123', text: 'Weather in Paris' })
      );
      expect(mockLogger.info).toHaveBeenCalledWith('✅ Weather sent', {
        userId: 'U123',
        city: 'Paris',
      });
    });

    test('sends error message when getWeatherByCity throws', async () => {
      const handler = getViewHandler(app, 'weather_modal');

      if (!handler) {
        throw new Error('Handler not found');
      }

      (mockGetWeatherByCity as jest.Mock).mockRejectedValueOnce(new Error('API error'));

      await handler({
        ack: mockAck,
        body: { user: { id: 'U123' } },
        view: {
          state: {
            values: {
              city_block: { city_select: { selected_option: { value: 'Paris' } } },
            },
          },
        },
        client: mockClient,
      });

      expect(mockLogger.error).toHaveBeenCalledWith('Error fetching weather', {
        error: 'API error',
        userId: 'U123',
        city: 'Paris',
      });
      expect(mockClient.chat.postMessage).toHaveBeenCalledWith(
        expect.objectContaining({
          channel: 'U123',
          text: expect.stringContaining('Unable to retrieve weather'),
        })
      );
    });
  });

  describe('message regex weather', () => {
    test('registers the regex weather handler', () => {
      expect(app.message).toHaveBeenCalledWith(/^meteo (.+)$/i, expect.any(Function));
    });

    test('fetches and displays weather for city in message', async () => {
      const handler = getMessageHandler(app, /^meteo (.+)$/i);

      if (!handler) {
        throw new Error('Handler not found');
      }

      (mockGetWeatherByCity as jest.Mock).mockResolvedValueOnce(mockWeatherData);

      await handler({
        message: { user: 'U123' },
        context: { matches: ['meteo Paris', 'Paris'] },
        say: mockSay,
      });

      expect(mockGetWeatherByCity).toHaveBeenCalledWith('Paris');
      expect(mockSay).toHaveBeenCalledWith(expect.stringContaining('Paris'));
    });

    test('sends error message when city not found', async () => {
      const handler = getMessageHandler(app, /^meteo (.+)$/i);

      if (!handler) {
        throw new Error('Handler not found');
      }

      (mockGetWeatherByCity as jest.Mock).mockRejectedValueOnce(new Error('not found'));

      await handler({
        message: { user: 'U123' },
        context: { matches: ['meteo xyz', 'xyz'] },
        say: mockSay,
      });

      expect(mockSay).toHaveBeenCalledWith(expect.stringContaining('not found'));
    });
  });
});