import { App, BlockAction, ViewSubmitAction } from '@slack/bolt';
import logger from '../utils/logger';
import { getWeatherByCity, searchCities, cache } from '../infrastructure/external-apis/weather';

export function registerWeatherHandlers(app: App) {
  app.message('meteo', async ({ message, say }) => {
    const userId = ('user' in message) ? message.user : 'unknown';

    logger.info('Weather command', { userId });

    await say({
      text: 'Check the weather',
      blocks: [
        {
          type: 'section',
          text: {
            type: 'mrkdwn',
            text: '*Real-time Weather* ☀️\n\nGet the weather for any city!',
          },
        },
        {
          type: 'actions',
          elements: [
            {
              type: 'button',
              text: {
                type: 'plain_text',
                text: 'Check the weather',
              },
              action_id: 'open_weather_modal',
              value: 'weather',
            },
          ],
        },
      ],
    });
  });

  app.message('cache-info', async ({ say }) => {
    const cacheInfo: string[] = [];

    cache.forEach((value, key) => {
      const age = Date.now() - value.timestamp;
      const ageMinutes = Math.floor(age / 60000);
      cacheInfo.push(`• ${key}: ${ageMinutes} min (expires in ${5 - ageMinutes} min)`);
    });

    await say({
      text: `📦 *Current cache:*\n${cacheInfo.join('\n') || 'Empty'}`,
    });
  });

  app.action<BlockAction>('open_weather_modal', async ({ ack, body, client }) => {
    await ack();

    const triggerId = body.trigger_id;
    const userId = body.user.id;

    logger.info('Opening weather modal', { userId });

    try {
      await client.views.open({
        trigger_id: triggerId,
        view: {
          type: 'modal',
          callback_id: 'weather_modal',
          title: {
            type: 'plain_text',
            text: 'Weather',
          },
          submit: {
            type: 'plain_text',
            text: 'Check',
          },
          blocks: [
            {
              type: 'section',
              text: {
                type: 'mrkdwn',
                text: '*Search for a city:*',
              },
            },
            {
              type: 'input',
              block_id: 'city_block',
              label: {
                type: 'plain_text',
                text: 'City',
              },
              element: {
                type: 'external_select',
                action_id: 'city_select',
                placeholder: {
                  type: 'plain_text',
                  text: 'Type a city name...',
                },
                min_query_length: 3,
              },
            },
          ],
        },
      });

      logger.info('✅ Weather modal opened');
    } catch (error) {
      logger.error('Error opening weather modal', {
        error: (error instanceof Error) ? error.message : 'Unknown error',
        userId,
      });
    }
  });

  app.options('city_select', async ({ options, ack }) => {
    const query = options.value || '';

    logger.info('Searching for cities', { query });

    try {
      const cities = await searchCities(query);

      const optionsList = cities.slice(0, 10).map(city => ({
        text: {
          type: 'plain_text' as const,
          text: `${city.name}, ${city.country}`,
        },
        value: city.name,
      }));

      await ack({
        options: optionsList.length > 0 ? optionsList : [
          {
            text: {
              type: 'plain_text' as const,
              text: 'No city found',
            },
            value: 'none',
          },
        ],
      });
    } catch (error) {
      logger.error('Error loading cities', {
        error: (error instanceof Error) ? error.message : 'Unknown error',
      });

      try {
        await ack({
          options: [
            {
              text: {
                type: 'plain_text' as const,
                text: 'Loading error',
              },
              value: 'error',
            },
          ],
        });
      } catch (ackError) {
        logger.error('Error in catch ack', {
          error: (ackError instanceof Error) ? ackError.message : 'Unknown error',
        });
      }
    }
  });

  app.view<ViewSubmitAction>('weather_modal', async ({ ack, body, view, client }) => {
    const userId = body.user.id;
    const selectedCity = view.state.values.city_block.city_select.selected_option?.value;

    if (!selectedCity || selectedCity === 'none' || selectedCity === 'error') {
      await ack({
        response_action: 'errors',
        errors: {
          city_block: 'Please select a valid city',
        },
      });
      return;
    }

    await ack();

    try {
      logger.info('Fetching weather', { userId, city: selectedCity });

      const weather = await getWeatherByCity(selectedCity);

      const temp = Math.round(weather.main.temp);
      const feelsLike = Math.round(weather.main.feels_like);
      const description = weather.weather[0].description;
      const humidity = weather.main.humidity;
      const windSpeed = Math.round(weather.wind.speed * 3.6);

      const iconMap: Record<string, string> = {
        '01d': '☀️', '01n': '🌙',
        '02d': '⛅', '02n': '☁️',
        '03d': '☁️', '03n': '☁️',
        '04d': '☁️', '04n': '☁️',
        '09d': '🌧️', '09n': '🌧️',
        '10d': '🌦️', '10n': '🌧️',
        '11d': '⛈️', '11n': '⛈️',
        '13d': '❄️', '13n': '❄️',
        '50d': '🌫️', '50n': '🌫️',
      };

      const icon = iconMap[weather.weather[0].icon] || '🌤️';

      await client.chat.postMessage({
        channel: userId,
        text: `Weather in ${selectedCity}`,
        blocks: [
          {
            type: 'header',
            text: {
              type: 'plain_text',
              text: `${icon} Weather in ${selectedCity}`,
            },
          },
          {
            type: 'section',
            fields: [
              {
                type: 'mrkdwn',
                text: `*Temperature:*\n${temp}°C`,
              },
              {
                type: 'mrkdwn',
                text: `*Feels like:*\n${feelsLike}°C`,
              },
              {
                type: 'mrkdwn',
                text: `*Conditions:*\n${description}`,
              },
              {
                type: 'mrkdwn',
                text: `*Humidity:*\n${humidity}%`,
              },
              {
                type: 'mrkdwn',
                text: `*Wind:*\n${windSpeed} km/h`,
              },
            ],
          },
          {
            type: 'context',
            elements: [
              {
                type: 'mrkdwn',
                text: `Data provided by OpenWeather API`,
              },
            ],
          },
        ],
      });

      logger.info('✅ Weather sent', { userId, city: selectedCity });
    } catch (error) {
      logger.error('Error fetching weather', {
        error: (error instanceof Error) ? error.message : 'Unknown error',
        userId,
        city: selectedCity,
      });

      await client.chat.postMessage({
        channel: userId,
        text: `❌ Unable to retrieve weather for ${selectedCity}`,
      });
    }
  });

  app.message(/^meteo (.+)$/i, async ({ message, context, say }) => {
    const userId = ('user' in message) ? message.user : 'unknown';
    
    const matches = context.matches as RegExpMatchArray;
    const city = (matches[1] ?? '').trim();

    logger.info('Direct weather', { userId, city });

    try {
      await say(`🔍 Searching weather for *${city}*...`);

      const weather = await getWeatherByCity(city);

      const temp = Math.round(weather.main.temp);
      const description = weather.weather[0].description;

      await say(`☀️ *${city}* : ${temp}°C, ${description}`);
    } catch {
      await say(`❌ City "${city}" not found`);
    }
  });
}