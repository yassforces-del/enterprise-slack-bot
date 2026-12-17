import { App, BlockAction, SlackShortcut, SlackViewAction } from '@slack/bolt';
import logger from '../utils/logger';
import { validateFeedback, validateRating } from '../utils/validation';

export function registerFeedbackHandlers(app: App) {
  /**
   * Opens feedback modal via message shortcut.
   */
  app.shortcut<SlackShortcut>('feedback_msg_shortcut', async ({ ack, body, client }) => {
    await ack();

    try {
      logger.info('Message shortcut triggered', {
        userId: body.user.id,
        eventType: 'shortcut_trigger',
        timestamp: new Date().toISOString(),
      });

      await client.views.open({
        trigger_id: body.trigger_id,
        view: {
          type: 'modal',
          callback_id: 'feedback_modal',
          title: { type: 'plain_text', text: 'Feedback Form' },
          submit: { type: 'plain_text', text: 'Submit' },
          blocks: [
            {
              type: 'input',
              block_id: 'feedback_block',
              label: { type: 'plain_text', text: 'Your Feedback' },
              element: {
                type: 'plain_text_input',
                action_id: 'feedback_input',
                placeholder: { type: 'plain_text', text: 'Tell us what you think...' },
              },
            },
            {
              type: 'input',
              block_id: 'rating_block',
              label: { type: 'plain_text', text: 'Rating (1-5)' },
              element: {
                type: 'plain_text_input',
                action_id: 'rating_input',
                placeholder: { type: 'plain_text', text: '1-5' },
              },
            },
          ],
        },
      });
    } catch (error) {
      logger.error('Error during message shortcut', {
        error: error instanceof Error ? error.message : 'Unknown error',
        userId: body.user.id,
      });
    }
  });

  /**
   * Opens feedback modal via button click.
   */
  app.action<BlockAction>('feedback_button_click', async ({ ack, body, client }) => {
    await ack();

    try {
      logger.info('Button clicked', {
        userId: body.user.id,
        eventType: 'button_click',
        timestamp: new Date().toISOString(),
      });

      await client.views.open({
        trigger_id: body.trigger_id,
        view: {
          type: 'modal',
          callback_id: 'feedback_modal',
          title: { type: 'plain_text', text: 'Feedback Form' },
          submit: { type: 'plain_text', text: 'Submit' },
          blocks: [
            {
              type: 'input',
              block_id: 'feedback_block',
              label: { type: 'plain_text', text: 'Your Feedback' },
              element: {
                type: 'plain_text_input',
                action_id: 'feedback_input',
                placeholder: { type: 'plain_text', text: 'Tell us what you think...' },
              },
            },
            {
              type: 'input',
              block_id: 'rating_block',
              label: { type: 'plain_text', text: 'Rating (1-5)' },
              element: {
                type: 'plain_text_input',
                action_id: 'rating_input',
                placeholder: { type: 'plain_text', text: '1-5' },
              },
            },
          ],
        },
      });
    } catch (error) {
      logger.error('Error opening modal', {
        error: error instanceof Error ? error.message : 'Unknown error',
        userId: body.user.id,
      });
    }
  });

  /**
   * Processes feedback modal submission.
   */
  app.view<SlackViewAction>('feedback_modal', async ({ ack, body, view, client }) => {
    const userId = body.user.id;

    const feedback = view.state.values.feedback_block?.feedback_input?.value ?? '';
    const rating = view.state.values.rating_block?.rating_input?.value ?? '';

    try {
      const errors: Record<string, string> = {};

      if (!validateFeedback(feedback)) {
        errors.feedback_block = !feedback.trim()
          ? 'Feedback cannot be empty'
          : 'Maximum 1000 characters';
      }

      if (!validateRating(rating)) {
        errors.rating_block = 'Rating must be a number between 1 and 5';
      }

      if (Object.keys(errors).length > 0) {
        await ack({
          response_action: 'errors',
          errors: errors,
        });
        logger.warn('Validation failed', { userId, errors });
        return;
      }

      await ack();

      const ratingNum = parseInt(rating, 10);
      logger.info('Feedback received', {
        userId,
        feedback,
        rating: ratingNum,
        timestamp: new Date().toISOString(),
      });

      await client.chat.postMessage({
        channel: userId,
        text: `Thanks for your feedback! 🙏`,
        blocks: [
          {
            type: 'section',
            text: {
              type: 'mrkdwn',
              text: `*Thanks for your feedback!* 🙏\n\nYou said: "${feedback}"\nRating: ${ratingNum}/5`,
            },
          },
        ],
      });
    } catch (error) {
      logger.error('Error processing feedback submission', {
        error: error instanceof Error ? error.message : 'Unknown error',
        userId: userId,
      });
    }
  });
}