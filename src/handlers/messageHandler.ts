import { App, BlockAction, SlackViewAction } from '@slack/bolt';
import logger from '../utils/logger';

/**
 * Registers all simple message handlers
 * 
 * @param {App} app - Slack Bolt App instance
 * @returns {void}
 * 
 * @description
 * Registers handlers for:
 * 1. Messages containing "hello"
 * 2. Messages containing "bye"
 * 3. Bot mention (app_mention event)
 * 4. Feedback button click
 * 5. Feedback modal submission
 */
export function registerMessageHandlers(app: App) {
  /**
   * Responds to messages containing "hello"
   * Displays formatted text block and button to open feedback modal
   */
  app.message('hello', async ({ message, say }) => {
    let userId: string = 'unknown';

    try {
      // Validation stricte du type sans 'any'
      userId = ('user' in message ? message.user : null) ?? 'unknown';
      const text = 'text' in message ? message.text : '';
      const channel = 'channel' in message ? message.channel : '';

      logger.info('Hello message received', {
        userId,
        text,
        channel,
        timestamp: new Date().toISOString(),
        eventType: 'message_hello',
      });

      await say({
        text: `Hi <@${userId}>!`,
        blocks: [
          {
            type: 'section',
            text: {
              type: 'mrkdwn',
              text: `*Hi!* 👋\n\nYou wrote "hello" and I detected it! 🎉`,
            },
          },
          {
            type: 'actions',
            elements: [
              {
                type: 'button',
                text: {
                  type: 'plain_text',
                  text: 'Send Feedback',
                },
                action_id: 'feedback_button_click',
                value: 'feedback',
              },
            ],
          },
        ],
      });
    } catch (error) {
      logger.error('Error responding to hello message', {
        error: error instanceof Error ? error.message : 'Unknown error',
        userId,
      });
    }
  });

  /**
   * Responds to messages containing "bye"
   */
  app.message('bye', async ({ message, say }) => {
    let userId: string = 'unknown';

    try {
      userId = ('user' in message ? message.user : null) ?? 'unknown';
      const text = 'text' in message ? message.text : '';
      const channel = 'channel' in message ? message.channel : '';

      logger.info('Bye message received', { userId, text, channel });

      await say({
        text: `Goodbye <@${userId}>!`,
        blocks: [
          {
            type: 'section',
            text: {
              type: 'mrkdwn',
              text: `Goodbye <@${userId}>! See you later! 👋`,
            },
          },
        ],
      });
    } catch (error) {
      logger.error('Error processing bye message', {
        error: error instanceof Error ? error.message : 'Unknown error',
        userId,
      });
    }
  });

  /**
   * Responds when bot is mentioned
   */
  app.event('app_mention', async ({ event, say }) => {
    try {
      logger.info('Bot mentioned', {
        userId: event.user,
        channel: event.channel,
        timestamp: new Date().toISOString(),
      });

      await say({
        text: `Hi <@${event.user}>!`,
        blocks: [
          {
            type: 'section',
            text: {
              type: 'mrkdwn',
              text: `*You mentioned me!* 🤖\n\nI'm ready to help.`,
            },
          },
        ],
      }); 
    } catch (error) {
      logger.error('Error handling mention event', {
        error: error instanceof Error ? error.message : 'Unknown error',
        userId: event.user,
      });
    }
  });

  /**
   * Handles "Send Feedback" button click
   */
  app.action<BlockAction>('feedback_button_click', async ({ ack, body, client }) => {
    await ack();

    try {
      const triggerId = body.trigger_id;
      const userId: string = body.user.id;

      logger.info('Feedback button clicked', { userId });

      await client.views.open({
        trigger_id: triggerId,
        view: {
          type: 'modal',
          callback_id: 'feedback_modal',
          title: {
            type: 'plain_text',
            text: 'Send Feedback',
          },
          blocks: [
            {
              type: 'input',
              block_id: 'feedback_block',
              element: {
                type: 'plain_text_input',
                action_id: 'feedback_input',
                placeholder: {
                  type: 'plain_text',
                  text: 'Write your feedback here...',
                },
                multiline: true,
              },
              label: {
                type: 'plain_text',
                text: 'Your feedback',
              },
            },
          ],
          submit: {
            type: 'plain_text',
            text: 'Send',
          },
        },
      });
    } catch (error) {
      logger.error('Error opening feedback modal', {
        error: error instanceof Error ? error.message : 'Unknown error',
        userId: body.user.id,
      });
    }
  });

  /**
   * Handles feedback modal submission
   */
  app.view<SlackViewAction>('feedback_modal', async ({ ack, body, view, client }) => {
    await ack();

    try {
      const userId: string = body.user.id;
      const feedbackText = view.state.values.feedback_block.feedback_input.value ?? '';

      logger.info('Feedback received', {
        userId,
        feedback: feedbackText,
        timestamp: new Date().toISOString(),
      });

      await client.chat.postMessage({
        channel: userId,
        text: `✅ *Feedback received!*\n\nThank you for your feedback:\n> ${feedbackText}`,
      });
    } catch (error) {
      logger.error('Error processing feedback', {
        error: error instanceof Error ? error.message : 'Unknown error',
        userId: body.user.id,
      });
    }
  });
}