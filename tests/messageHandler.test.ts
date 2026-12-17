import { registerMessageHandlers } from '../src/handlers/messageHandler';
import { App } from '@slack/bolt';
import logger from '../src/utils/logger';

jest.mock('../src/utils/logger', () => ({
  __esModule: true,
  default: {
    info: jest.fn(),
    warn: jest.fn(),
    error: jest.fn(),
  },
}))

const mockLogger = jest.mocked(logger);

const mockApp = () => ({
  message: jest.fn(),
  event: jest.fn(),
  action: jest.fn(),
  view: jest.fn(),
} as unknown as App);

describe('messageHandler', () => {
  let mockSay: jest.Mock;
  let mockAck: jest.Mock;
  let mockClient: {
    views: { open: jest.Mock };
    chat: { postMessage: jest.Mock };
  };

  beforeEach(() => {
    jest.clearAllMocks();
    mockSay = jest.fn().mockResolvedValue(undefined);
    mockAck = jest.fn().mockResolvedValue(undefined);
    mockClient = {
      views: {
        open: jest.fn().mockResolvedValue({ ok: true }),
      },
      chat: {
        postMessage: jest.fn().mockResolvedValue({ ok: true }),
      },
    }
  });

  // ─── HELLO ───────────────────────────────────────────────
  describe('hello', () => {
    test('registers the handler for "hello"', () => {
      const app = mockApp();
      registerMessageHandlers(app);
      expect(app.message).toHaveBeenCalledWith('hello', expect.any(Function));
    });

    test('logs info and responds correctly', async () => {
      const app = mockApp();
      registerMessageHandlers(app);
      const helloHandler = (app.message as jest.Mock).mock.calls.find(
        (call) => call[0] === 'hello'
      )?.[1];

      await helloHandler({
        message: { user: 'U123', text: 'hello', channel: 'C123' },
        say: mockSay,
      });

      expect(mockSay).toHaveBeenCalledWith(
        expect.objectContaining({ text: 'Hi <@U123>!' })
      );
      expect(mockLogger.info).toHaveBeenCalledWith(
        'Hello message received',
        expect.objectContaining({
          userId: 'U123',
          text: 'hello',
          channel: 'C123',
          eventType: 'message_hello',
        })
      );
    });

    test('logs error if say() throws', async () => {
      const app = mockApp();
      registerMessageHandlers(app);
      const helloHandler = (app.message as jest.Mock).mock.calls.find(
        (call) => call[0] === 'hello'
      )?.[1];

      mockSay.mockRejectedValueOnce(new Error('Erreur Slack !'));

      await helloHandler({
        message: { user: 'U123', text: 'hello', channel: 'C123' },
        say: mockSay,
      });

      expect(mockLogger.error).toHaveBeenCalledWith(
        'Error responding to hello message',
        expect.objectContaining({ error: 'Erreur Slack !', userId: 'U123' })
      );
    });

    test('uses "unknown" if user is missing', async () => {
      const app = mockApp();
      registerMessageHandlers(app);
      const helloHandler = (app.message as jest.Mock).mock.calls.find(
        (call) => call[0] === 'hello'
      )?.[1];

      await helloHandler({ message: {}, say: mockSay });

      expect(mockSay).toHaveBeenCalledWith(
        expect.objectContaining({ text: 'Hi <@unknown>!' })
      );
    });
  });

  // ─── BYE ─────────────────────────────────────────────────
  describe('bye', () => {
    test('registers the handler for "bye"', () => {
      const app = mockApp();
      registerMessageHandlers(app);
      expect(app.message).toHaveBeenCalledWith('bye', expect.any(Function));
    });

    test('logs info and responds correctly', async () => {
      const app = mockApp();
      registerMessageHandlers(app);
      const byeHandler = (app.message as jest.Mock).mock.calls.find(
        (call) => call[0] === 'bye'
      )?.[1];

      await byeHandler({
        message: { user: 'U123', text: 'bye', channel: 'C123' },
        say: mockSay,
      });

      expect(mockSay).toHaveBeenCalledWith(
        expect.objectContaining({ text: 'Goodbye <@U123>!' })
      );
      expect(mockLogger.info).toHaveBeenCalledWith(
        'Bye message received',
        expect.objectContaining({ userId: 'U123', text: 'bye', channel: 'C123' })
      );
    });

    test('logs error if say() throws', async () => {
      const app = mockApp();
      registerMessageHandlers(app);
      const byeHandler = (app.message as jest.Mock).mock.calls.find(
        (call) => call[0] === 'bye'
      )?.[1];

      mockSay.mockRejectedValueOnce(new Error('Erreur Slack !'));

      await byeHandler({
        message: { user: 'U123', text: 'bye', channel: 'C123' },
        say: mockSay,
      });

      expect(mockLogger.error).toHaveBeenCalledWith(
        'Error processing bye message',
        expect.objectContaining({ error: 'Erreur Slack !', userId: 'U123' })
      );
    });

    test('uses "unknown" if user is missing', async () => {
      const app = mockApp();
      registerMessageHandlers(app);
      const byeHandler = (app.message as jest.Mock).mock.calls.find(
        (call) => call[0] === 'bye'
      )?.[1];

      await byeHandler({ message: {}, say: mockSay });

      expect(mockSay).toHaveBeenCalledWith(
        expect.objectContaining({ text: 'Goodbye <@unknown>!' })
      );
    });
  });

  // ─── APP_MENTION ──────────────────────────────────────────
  describe('app_mention', () => {
    test('registers the handler for "app_mention"', () => {
      const app = mockApp();
      registerMessageHandlers(app);
      expect(app.event).toHaveBeenCalledWith('app_mention', expect.any(Function));
    });

    test('logs info and responds correctly', async () => {
      const app = mockApp();
      registerMessageHandlers(app);
      const mentionHandler = (app.event as jest.Mock).mock.calls.find(
        (call) => call[0] === 'app_mention'
      )?.[1];

      await mentionHandler({
        event: { user: 'U123', channel: 'C123' },
        say: mockSay,
      });

      expect(mockSay).toHaveBeenCalledWith(
        expect.objectContaining({ text: 'Hi <@U123>!' })
      );
      expect(mockLogger.info).toHaveBeenCalledWith(
        'Bot mentioned',
        expect.objectContaining({ userId: 'U123', channel: 'C123' })
      );
    });

    test('logs error if say() throws', async () => {
      const app = mockApp();
      registerMessageHandlers(app);
      const mentionHandler = (app.event as jest.Mock).mock.calls.find(
        (call) => call[0] === 'app_mention'
      )?.[1];

      mockSay.mockRejectedValueOnce(new Error('Erreur Slack !'));

      await mentionHandler({
        event: { user: 'U123', channel: 'C123' },
        say: mockSay,
      });

      expect(mockLogger.error).toHaveBeenCalledWith(
        'Error handling mention event',
        expect.objectContaining({ error: 'Erreur Slack !' })
      );
    });
  });

  // ─── FEEDBACK BUTTON ──────────────────────────────────────
  describe('feedback_button_click', () => {
    test('registers the handler for "feedback_button_click"', () => {
      const app = mockApp();
      registerMessageHandlers(app);
      expect(app.action).toHaveBeenCalledWith('feedback_button_click', expect.any(Function));
    });

    test('acks and opens the modal', async () => {
      const app = mockApp();
      registerMessageHandlers(app);
      const feedbackHandler = (app.action as jest.Mock).mock.calls.find(
        (call) => call[0] === 'feedback_button_click'
      )?.[1];

      await feedbackHandler({
        ack: mockAck,
        body: { trigger_id: 'T123', user: { id: 'U123' } },
        client: mockClient,
      });

      expect(mockAck).toHaveBeenCalledTimes(1);
      expect(mockClient.views.open).toHaveBeenCalledWith(
        expect.objectContaining({ trigger_id: 'T123' })
      );
    });

    test('logs error if views.open throws', async () => {
      const app = mockApp();
      registerMessageHandlers(app);
      const feedbackHandler = (app.action as jest.Mock).mock.calls.find(
        (call) => call[0] === 'feedback_button_click'
      )?.[1];

      mockClient.views.open.mockRejectedValueOnce(new Error('Erreur modal !'));

      await feedbackHandler({
        ack: mockAck,
        body: { trigger_id: 'T123', user: { id: 'U123' } },
        client: mockClient,
      });

      expect(mockLogger.error).toHaveBeenCalledWith(
        'Error opening feedback modal',
        expect.objectContaining({ error: 'Erreur modal !' })
      );
    });
  });

  // ─── FEEDBACK MODAL ───────────────────────────────────────
  describe('feedback_modal', () => {
    test('registers the handler for "feedback_modal"', () => {
      const app = mockApp();
      registerMessageHandlers(app);
      expect(app.view).toHaveBeenCalledWith('feedback_modal', expect.any(Function));
    });

    test('acks and sends feedback as DM', async () => {
      const app = mockApp();
      registerMessageHandlers(app);
      const modalHandler = (app.view as jest.Mock).mock.calls.find(
        (call) => call[0] === 'feedback_modal'
      )?.[1];

      await modalHandler({
        ack: mockAck,
        body: { user: { id: 'U123' } },
        view: {
          state: {
            values: {
              feedback_block: {
                feedback_input: { value: 'Super bot !' },
              },
            },
          },
        },
        client: mockClient,
      });

      expect(mockAck).toHaveBeenCalledTimes(1);
      expect(mockClient.chat.postMessage).toHaveBeenCalledWith(
        expect.objectContaining({ channel: 'U123' })
      );
      expect(mockLogger.info).toHaveBeenCalledWith(
        'Feedback received',
        expect.objectContaining({ userId: 'U123', feedback: 'Super bot !' })
      );
    });

    test('logs error if postMessage throws', async () => {
      const app = mockApp();
      registerMessageHandlers(app);
      const modalHandler = (app.view as jest.Mock).mock.calls.find(
        (call) => call[0] === 'feedback_modal'
      )?.[1];

      mockClient.chat.postMessage.mockRejectedValueOnce(new Error('Erreur DM !'));

      await modalHandler({
        ack: mockAck,
        body: { user: { id: 'U123' } },
        view: {
          state: {
            values: {
              feedback_block: {
                feedback_input: { value: 'Super bot !' },
              },
            },
          },
        },
        client: mockClient,
      });

      expect(mockLogger.error).toHaveBeenCalledWith(
        'Error processing feedback',
        expect.objectContaining({ error: 'Erreur DM !' })
      );
    });
  });
});