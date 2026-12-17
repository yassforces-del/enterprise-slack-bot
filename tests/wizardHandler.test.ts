// tests/wizardHandler.test.ts
import { registerWizardHandlers } from '../src/handlers/wizardHandler';
import logger from '../src/utils/logger';
import blocksCache from '../src/utils/LRUcache';

// Mocking dependencies
jest.mock('../src/utils/logger', () => ({
  info: jest.fn(),
  warn: jest.fn(),
  error: jest.fn(),
}));

jest.mock('../src/utils/LRUcache', () => ({
  get: jest.fn(),
  set: jest.fn(),
}));

describe('Wizard Handlers', () => {
  let mockApp: Record<string, unknown>;
  let messageHandler: (...args: unknown[]) => unknown;
  let startWizardActionHandler: (...args: unknown[]) => unknown;
  let viewStep1Handler: (...args: unknown[]) => unknown;
  let viewStep2Handler: (...args: unknown[]) => unknown;
  let viewStep3Handler: (...args: unknown[]) => unknown;

  beforeEach(() => {
    jest.clearAllMocks();

    mockApp = {
      message: jest.fn((pattern: string, handler: (...args: unknown[]) => unknown) => {
        if (pattern === 'wizard') messageHandler = handler;
      }),
      action: jest.fn((pattern: string, handler: (...args: unknown[]) => unknown) => {
        if (pattern === 'start_wizard') startWizardActionHandler = handler;
      }),
      view: jest.fn((callbackId: string, handler: (...args: unknown[]) => unknown) => {
        if (callbackId === 'wizard_step1') viewStep1Handler = handler;
        if (callbackId === 'wizard_step2') viewStep2Handler = handler;
        if (callbackId === 'wizard_step3') viewStep3Handler = handler;
      }),
    };

    registerWizardHandlers(mockApp as any);
  });

  test('should register wizard message listener and respond with options', async () => {
    const mockSay = jest.fn();
    const mockMessage = { user: 'U12345', text: 'wizard' };

    await messageHandler({ message: mockMessage, say: mockSay });

    expect(mockSay).toHaveBeenCalledTimes(1);
    expect(logger.info).toHaveBeenCalledWith('Wizard started', { userId: 'U12345' });
  });

  test('should handle start_wizard action and open step 1 modal', async () => {
    const mockAck = jest.fn();
    const mockClient = {
      views: {
        open: jest.fn().mockResolvedValue({}),
      },
    };
    const mockBody = {
      trigger_id: 'trigger_123',
      user: { id: 'U12345' },
    };

    await startWizardActionHandler({ ack: mockAck, body: mockBody, client: mockClient });

    expect(mockAck).toHaveBeenCalledTimes(1);
    expect(mockClient.views.open).toHaveBeenCalledTimes(1);
    expect(logger.info).toHaveBeenCalledWith('Opening Step 1', { userId: 'U12345' });
  });

  test('should handle error when opening step 1 modal fails', async () => {
    const mockAck = jest.fn();
    const mockClient = {
      views: {
        open: jest.fn().mockRejectedValue(new Error('Slack API error')),
      },
    };
    const mockBody = {
      trigger_id: 'trigger_123',
      user: { id: 'U12345' },
    };

    await startWizardActionHandler({ ack: mockAck, body: mockBody, client: mockClient });

    expect(logger.error).toHaveBeenCalledWith(
      'Error opening Step 1',
      expect.objectContaining({ error: 'Slack API error', userId: 'U12345' })
    );
  });

  test('should validate wizard_step1 and return errors if fields are invalid', async () => {
    const mockAck = jest.fn();
    const mockBody = { user: { id: 'U12345' } };
    const mockView = {
      state: {
        values: {
          name_block: { name_input: { value: '' } },
          email_block: { email_input: { value: 'invalid-email' } },
        },
      },
    };

    await viewStep1Handler({ ack: mockAck, body: mockBody, view: mockView });

    expect(mockAck).toHaveBeenCalledWith({
      response_action: 'errors',
      errors: {
        name_block: 'Name is required',
        email_block: 'Invalid email',
      },
    });
    expect(logger.warn).toHaveBeenCalledWith('Step 1 validation failed', expect.any(Object));
  });

  test('should process wizard_step1 successfully and advance to step 2', async () => {
    const mockAck = jest.fn();
    const mockBody = { user: { id: 'U12345' } };
    const mockView = {
      state: {
        values: {
          name_block: { name_input: { value: 'John Doe' } },
          email_block: { email_input: { value: 'john@example.com' } },
        },
      },
    };

    (blocksCache.get as jest.Mock).mockReturnValue(undefined);

    await viewStep1Handler({ ack: mockAck, body: mockBody, view: mockView });

    expect(mockAck).toHaveBeenCalledWith(
      expect.objectContaining({
        response_action: 'update',
      })
    );
    expect(logger.info).toHaveBeenCalledWith('✅ Step 2 stacked', { userId: 'U12345' });
  });

  test('should validate wizard_step2 and return errors if fields are invalid', async () => {
    const mockAck = jest.fn();
    const mockBody = { user: { id: 'U12345' } };
    const mockView = {
      private_metadata: JSON.stringify({ name: 'John', email: 'john@example.com' }),
      state: {
        values: {
          role_block: { role_input: { selected_option: null } },
          experience_block: { experience_input: { value: '100' } },
        },
      },
    };

    await viewStep2Handler({ ack: mockAck, body: mockBody, view: mockView });

    expect(mockAck).toHaveBeenCalledWith({
      response_action: 'errors',
      errors: {
        role_block: 'Role is required',
        experience_block: 'Must be a number between 0 and 50',
      },
    });
  });

  test('should process wizard_step2 successfully and advance to step 3', async () => {
    const mockAck = jest.fn();
    const mockBody = { user: { id: 'U12345' } };
    const mockView = {
      private_metadata: JSON.stringify({ name: 'John', email: 'john@example.com' }),
      state: {
        values: {
          role_block: { role_input: { selected_option: { value: 'developer' } } },
          experience_block: { experience_input: { value: '5' } },
        },
      },
    };

    await viewStep2Handler({ ack: mockAck, body: mockBody, view: mockView });

    expect(mockAck).toHaveBeenCalledWith(
      expect.objectContaining({
        response_action: 'push',
      })
    );
  });

  test('should complete wizard_step3 successfully and post summary message', async () => {
    const mockAck = jest.fn();
    const mockBody = { user: { id: 'U12345' } };
    const mockView = {
      private_metadata: JSON.stringify({
        name: 'John Doe',
        email: 'john@example.com',
        role: 'developer',
        experience: 5,
      }),
      state: {
        values: {
          comments_block: { comments_input: { value: 'Great bot!' } },
        },
      },
    };
    const mockClient = {
      chat: {
        postMessage: jest.fn().mockResolvedValue({}),
      },
    };

    await viewStep3Handler({ ack: mockAck, body: mockBody, view: mockView, client: mockClient });

    expect(mockAck).toHaveBeenCalledWith({ response_action: 'clear' });
    expect(mockClient.chat.postMessage).toHaveBeenCalledTimes(1);
    expect(logger.info).toHaveBeenCalledWith('✅ Wizard completed', { userId: 'U12345', role: 'developer' });
  });
});