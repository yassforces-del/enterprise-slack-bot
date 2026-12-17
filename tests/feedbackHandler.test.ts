// ─── 1. imports ────────────────────────────────────────────
import { registerFeedbackHandlers } from '../src/handlers/feedbackHandler';
import { App } from '@slack/bolt';
import logger from '../src/utils/logger';
import type { WebClient } from '@slack/web-api';

// ─── 2. mocks ──────────────────────────────────────────────
jest.mock('../src/utils/logger', () => ({
  __esModule: true,
  default: {
    info: jest.fn(),
    warn: jest.fn(),
    error: jest.fn(),
  },
}));

const mockLogger = jest.mocked(logger);

// ─── 3. constants ──────────────────────────────────────────
const VALID_FEEDBACK = 'super app';
const VALID_RATING = '4';
const INVALID_RATING = '9';
const USER_ID = 'U123';
const TRIGGER_ID = 'T123';
const TIMESTAMP = '2026-04-04T22:00:00.000Z';

// ─── 4. helpers ────────────────────────────────────────────
const mockApp = () => ({
  message: jest.fn(),
  event: jest.fn(),
  action: jest.fn(),
  view: jest.fn(),
  shortcut: jest.fn(),
} as unknown as App);

const mockView = (feedback: string, rating: string) => ({
  state: {
    values: {
      feedback_block: { feedback_input: { value: feedback } },
      rating_block:   { rating_input:   { value: rating   } },
    },
  },
});

const getShortcutHandler = (app: App) =>
  (app.shortcut as jest.Mock).mock.calls
    .find((call) => call[0] === 'feedback_msg_shortcut')?.[1];

const getActionHandler = (app: App) =>
  (app.action as jest.Mock).mock.calls
    .find((call) => call[0] === 'feedback_button_click')?.[1];

const getViewHandler = (app: App) =>
  (app.view as jest.Mock).mock.calls
    .find((call) => call[0] === 'feedback_modal')?.[1];

// ─── 5. tests ──────────────────────────────────────────────
describe('feedback', () => {
  let mockAck: jest.Mock;
  let mockClient: jest.Mocked<WebClient>;

  beforeEach(() => {
    jest.clearAllMocks();
    jest.useFakeTimers();
    jest.setSystemTime(new Date(TIMESTAMP));
    mockAck = jest.fn().mockResolvedValue(undefined);
    mockClient = {
      views: { open: jest.fn().mockResolvedValue({ ok: true }) },
      chat:  { postMessage: jest.fn().mockResolvedValue({ ok: true }) },
    } as unknown as jest.Mocked<WebClient>;
  });

  afterEach(() => jest.useRealTimers());

  // ─── shortcut ──────────────────────────────────────────
  describe('app.shortcut feedback_msg_shortcut', () => {

    test('registers the handler for feedback_msg_shortcut', () => {
      const app = mockApp();
      registerFeedbackHandlers(app);
      expect(app.shortcut).toHaveBeenCalledWith(
        'feedback_msg_shortcut',
        expect.any(Function)
      );
    });

    test('acks and opens the modal', async () => {
      const app = mockApp();
      registerFeedbackHandlers(app);
      const handler = getShortcutHandler(app);

      await handler({
        ack: mockAck,
        body: { trigger_id: TRIGGER_ID, user: { id: USER_ID } },
        client: mockClient,
      });

      expect(mockAck).toHaveBeenCalledTimes(1);
      expect(mockClient.views.open).toHaveBeenCalledWith(
        expect.objectContaining({ trigger_id: TRIGGER_ID })
      );
      expect(mockLogger.info).toHaveBeenCalledWith(
        'Message shortcut triggered',
        expect.objectContaining({
          userId: USER_ID,
          eventType: 'shortcut_trigger',
          timestamp: TIMESTAMP,
        })
      );
    });

    test('logs error if client.views.open() throws', async () => {
      const app = mockApp();
      registerFeedbackHandlers(app);
      const handler = getShortcutHandler(app);

      (mockClient.views.open as jest.Mock)
        .mockRejectedValueOnce(new Error('Erreur Slack'));

      await handler({
        ack: mockAck,
        body: { trigger_id: TRIGGER_ID, user: { id: USER_ID } },
        client: mockClient,
      });

      expect(mockLogger.error).toHaveBeenCalledWith(
        'Error during message shortcut',
        expect.objectContaining({
          error: 'Erreur Slack',
          userId: USER_ID,
        })
      );
    });
  });

  // ─── action ────────────────────────────────────────────
  describe('app.action feedback_button_click', () => {

    test('registers the handler for feedback_button_click', () => {
      const app = mockApp();
      registerFeedbackHandlers(app);
      expect(app.action).toHaveBeenCalledWith(
        'feedback_button_click',
        expect.any(Function)
      );
    });

    test('acks and opens the modal', async () => {
      const app = mockApp();
      registerFeedbackHandlers(app);
      const handler = getActionHandler(app);

      await handler({
        ack: mockAck,
        body: { trigger_id: TRIGGER_ID, user: { id: USER_ID } },
        client: mockClient,
      });

      expect(mockAck).toHaveBeenCalledTimes(1);
      expect(mockClient.views.open).toHaveBeenCalledWith(
        expect.objectContaining({ trigger_id: TRIGGER_ID })
      );
      expect(mockLogger.info).toHaveBeenCalledWith(
        'Button clicked',
        expect.objectContaining({
          userId: USER_ID,
          eventType: 'button_click',
          timestamp: TIMESTAMP,
        })
      );
    });

    test('opens the modal with correct view structure', async () => {
      const app = mockApp();
      registerFeedbackHandlers(app);
      const handler = getActionHandler(app);

      await handler({
        ack: mockAck,
        body: { trigger_id: TRIGGER_ID, user: { id: USER_ID } },
        client: mockClient,
      });

      expect(mockClient.views.open).toHaveBeenCalledWith(
        expect.objectContaining({
          view: expect.objectContaining({
            type: 'modal',
            callback_id: 'feedback_modal',
            title: expect.objectContaining({ text: 'Feedback Form' }),
            submit: expect.objectContaining({ text: 'Submit' }),
          }),
        })
      );
    });

    test('modal contains feedback_block and rating_block', async () => {
      const app = mockApp();
      registerFeedbackHandlers(app);
      const handler = getActionHandler(app);

      await handler({
        ack: mockAck,
        body: { trigger_id: TRIGGER_ID, user: { id: USER_ID } },
        client: mockClient,
      });

      const view = (mockClient.views.open as jest.Mock).mock.calls[0][0].view;
      expect(view.blocks).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            block_id: 'feedback_block',
            element: expect.objectContaining({ action_id: 'feedback_input' }),
          }),
          expect.objectContaining({
            block_id: 'rating_block',
            element: expect.objectContaining({ action_id: 'rating_input' }),
          }),
        ])
      );
    });

    test('logs error if client.views.open() throws', async () => {
      const app = mockApp();
      registerFeedbackHandlers(app);
      const handler = getActionHandler(app);

      (mockClient.views.open as jest.Mock)
        .mockRejectedValueOnce(new Error('Erreur Slack'));

      await handler({
        ack: mockAck,
        body: { trigger_id: TRIGGER_ID, user: { id: USER_ID } },
        client: mockClient,
      });

      expect(mockLogger.error).toHaveBeenCalledWith(
        'Error opening modal',
        expect.objectContaining({
          error: 'Erreur Slack',
          userId: USER_ID,
        })
      );
    });
  });

  // ─── view ──────────────────────────────────────────────
  describe('app.view feedback_modal', () => {

    test('registers the handler for feedback_modal', () => {
      const app = mockApp();
      registerFeedbackHandlers(app);
      expect(app.view).toHaveBeenCalledWith(
        'feedback_modal',
        expect.any(Function)
      );
    });

    test('sends a message if validation succeeds', async () => {
      const app = mockApp();
      registerFeedbackHandlers(app);
      const handler = getViewHandler(app);

      await handler({
        ack: mockAck,
        body: { user: { id: USER_ID } },
        view: mockView(VALID_FEEDBACK, VALID_RATING),
        client: mockClient,
      });

      expect(mockAck).toHaveBeenCalledWith();
      expect(mockClient.chat.postMessage).toHaveBeenCalledWith(
        expect.objectContaining({
          channel: USER_ID,
          text: 'Thanks for your feedback! 🙏',
        })
      );
    });

    test('acks with errors if feedback is empty', async () => {
      const app = mockApp();
      registerFeedbackHandlers(app);
      const handler = getViewHandler(app);

      await handler({
        ack: mockAck,
        body: { user: { id: USER_ID } },
        view: mockView('', VALID_RATING),
        client: mockClient,
      });

      expect(mockAck).toHaveBeenCalledWith({
        response_action: 'errors',
        errors: { feedback_block: 'Feedback cannot be empty' },
      });
      expect(mockClient.chat.postMessage).not.toHaveBeenCalled();
    });

    test('acks with errors if rating is invalid', async () => {
      const app = mockApp();
      registerFeedbackHandlers(app);
      const handler = getViewHandler(app);

      await handler({
        ack: mockAck,
        body: { user: { id: USER_ID } },
        view: mockView(VALID_FEEDBACK, INVALID_RATING),
        client: mockClient,
      });

      expect(mockAck).toHaveBeenCalledWith({
        response_action: 'errors',
        errors: { rating_block: 'Rating must be a number between 1 and 5' },
      });
      expect(mockClient.chat.postMessage).not.toHaveBeenCalled();
    });

    test('logs feedback received if validation succeeds', async () => {
      const app = mockApp();
      registerFeedbackHandlers(app);
      const handler = getViewHandler(app);

      await handler({
        ack: mockAck,
        body: { user: { id: USER_ID } },
        view: mockView(VALID_FEEDBACK, VALID_RATING),
        client: mockClient,
      });

      expect(mockLogger.info).toHaveBeenCalledWith(
        'Feedback received',
        expect.objectContaining({
          userId: USER_ID,
          feedback: VALID_FEEDBACK,
          rating: 4,
          timestamp: TIMESTAMP,
        })
      );
    });

    test('logs error if postMessage throws', async () => {
      const app = mockApp();
      registerFeedbackHandlers(app);
      const handler = getViewHandler(app);

      (mockClient.chat.postMessage as jest.Mock)
        .mockRejectedValueOnce(new Error('Slack API down'));

      await handler({
        ack: mockAck,
        body: { user: { id: USER_ID } },
        view: mockView(VALID_FEEDBACK, VALID_RATING),
        client: mockClient,
      });

      expect(mockLogger.error).toHaveBeenCalledWith(
        'Error processing feedback submission',
        expect.objectContaining({
          error: 'Slack API down',
          userId: USER_ID,
        })
      );
    });
  });
});