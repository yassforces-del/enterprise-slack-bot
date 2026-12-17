// tests/ticketWizardHandler.test.ts
import { App } from '@slack/bolt';
import logger from '../src/utils/logger';
import { LazyLoadService } from '../src/domain/services/lazyLoadService';
import { notificationManager, approvalWorkflow as workflow } from '../src/config/container';
import { registerTicketWizardHandlers } from '../src/handlers/ticketWizardHandler';
import type { WebClient } from '@slack/web-api';
import type { ApprovalRequest } from '../src/domain/types/approval';
import { pendingSubmissions, pendingOpenRequests } from '../src/handlers/ticketWizardHandler';

// ─── Mock Environment ────────────────────────────────────────────────────────

process.env.SLACK_MANAGER_ID = 'U0AD84A9FCN';
const TEST_TEAM_ID = 'T_TEST_TEAM_EXACT';

// ─── Circuit Breaker Mock State (Declared BEFORE jest.mock) ──────────────────

const circuitBreakerMockState = {
  failNext: false,
};

// ─── Mocks ───────────────────────────────────────────────────────────────────

jest.mock('../src/utils/logger', () => ({
  __esModule: true,
  default: {
    info: jest.fn(),
    warn: jest.fn(),
    error: jest.fn(),
  },
}));

jest.mock('../src/utils/circuitBreaker', () => ({
  CircuitBreaker: jest.fn().mockImplementation(() => ({
    execute: jest.fn().mockImplementation(async (fn) => {
      if (circuitBreakerMockState.failNext) {
        throw new Error('Circuit Breaker OPEN - API unavailable');
      }
      return fn();
    }),
  })),
}));

jest.mock('../src/domain/services/lazyLoadService', () => ({
  LazyLoadService: {
    loadCategories: jest.fn(),
  },
}));

jest.mock('../src/config/container', () => ({
  notificationManager: {
    notifyApprovalRequest: jest.fn().mockResolvedValue(undefined),
  },
  approvalWorkflow: {
    getRequest: jest.fn(),
    requestApproval: jest.fn(),
  }, 
}));

const mockLogger = jest.mocked(logger);
const mockGetRequest = jest.mocked(workflow.getRequest);
const mockRequestApproval = jest.mocked(workflow.requestApproval);
const mockLoadCategories = jest.mocked(LazyLoadService.loadCategories);
const mockNotifyApprovalRequest = jest.mocked(notificationManager.notifyApprovalRequest);

// ─── Helpers ─────────────────────────────────────────────────────────────────

const mockApp = () =>
  ({
    message: jest.fn(),
    action: jest.fn(),
    view: jest.fn(),
  } as unknown as App);

// CORRECTION : Recherche de la RegExp /^ticket$/i au lieu d'une simple chaîne de caractères
const getMessageHandler = (app: App, messageRegex: RegExp) =>
  (app.message as jest.Mock).mock.calls.find((call) => 
    call[0] instanceof RegExp && call[0].source === messageRegex.source
  )?.[1];

const getActionHandler = (app: App, actionId: string) =>
  (app.action as jest.Mock).mock.calls.find((call) => call[0] === actionId)?.[1];

const getViewHandler = (app: App, viewId: string) =>
  (app.view as jest.Mock).mock.calls.find((call) => call[0] === viewId)?.[1];

// ─── Fixtures ────────────────────────────────────────────────────────────────

const MOCK_TICKETDATA = {
  title: 'VPN Access Needed',
  description: 'Access required for remote work',
  category: 'access_request' as const,
  priority: 'medium' as const,
};

const MOCK_APPROVAL_REQUEST: Partial<ApprovalRequest> & { id: string } = {
  id: 'APPROVAL-001',
  teamId: TEST_TEAM_ID,
  ticketData: MOCK_TICKETDATA,
  requestedBy: 'U123',
  assignedToManager: process.env.SLACK_MANAGER_ID,
  status: 'pending',
  createdAt: new Date('2024-01-01'),
};

// ─── Tests ───────────────────────────────────────────────────────────────────

describe('registerTicketWizardHandlers', () => {
  let app: App;
  let mockAck: jest.Mock;
  let mockClient: jest.Mocked<WebClient>;

  beforeEach(() => {
    jest.clearAllMocks();
    pendingSubmissions.clear(); 
    pendingOpenRequests.clear(); 
    circuitBreakerMockState.failNext = false; // Reset circuit breaker state

    mockAck = jest.fn().mockResolvedValue(undefined);

    mockClient = {
      chat: {
        postMessage: jest.fn().mockResolvedValue({ ok: true }),
        postEphemeral: jest.fn().mockResolvedValue({ ok: true }),
        update: jest.fn().mockResolvedValue({ ok: true }),
      },
      views: {
        open: jest.fn().mockResolvedValue({ ok: true }),
      },
    } as unknown as jest.Mocked<WebClient>;

    mockRequestApproval.mockResolvedValue('APPROVAL-001');
    mockGetRequest.mockResolvedValue(MOCK_APPROVAL_REQUEST as ApprovalRequest);
    mockLoadCategories.mockResolvedValue([
      { label: 'Access', value: 'access_request' },
      { label: 'Bug', value: 'bug' },
    ]);

    app = mockApp();
    registerTicketWizardHandlers(app);
  });

  // ─── Registrations ───────────────────────────────────────────────────────

  test('registers all actions, views and messages', () => {
    // CORRECTION : S'attend à recevoir la RegExp /^ticket$/i au lieu de 'ticket'
    expect(app.message).toHaveBeenCalledWith(/^ticket$/i, expect.any(Function));
    expect(app.action).toHaveBeenCalledWith('open_ticket_wizard', expect.any(Function));
    expect(app.view).toHaveBeenCalledWith('ticket_wizard_step1', expect.any(Function));
    expect(app.view).toHaveBeenCalledWith('ticket_wizard_step2', expect.any(Function));
    expect(app.view).toHaveBeenCalledWith('ticket_wizard_step3_final', expect.any(Function));
  });

  // ─── Message 'ticket' ────────────────────────────────────────────────----

  describe("message 'ticket'", () => {
    test('sends welcome message with button', async () => {
      const handler = getMessageHandler(app, /^ticket$/i);
      const mockSay = jest.fn().mockResolvedValue(undefined);

      await handler({ message: { user: 'U123' }, say: mockSay });

      expect(mockSay).toHaveBeenCalledWith(
        expect.objectContaining({
          blocks: expect.arrayContaining([
            expect.objectContaining({
              type: 'actions',
              elements: expect.arrayContaining([
                expect.objectContaining({ action_id: 'open_ticket_wizard' }),
              ]),
            }),
          ]),
        })
      );
      expect(mockLogger.info).toHaveBeenCalledWith(
        'Ticket wizard requested',
        { userId: 'U123' }
      );
    });
  });

  // ─── Action open_ticket_wizard ───────────────────────────────────────────

  describe('action open_ticket_wizard', () => {
    test('opens step 1 modal on action', async () => {
      const handler = getActionHandler(app, 'open_ticket_wizard');

      await handler({
        ack: mockAck,
        body: { user: { id: 'U123' }, trigger_id: 'TRIGGER-001', team_id: TEST_TEAM_ID },
        client: mockClient,
      });

      expect(mockAck).toHaveBeenCalledTimes(1);
      expect(mockClient.views.open).toHaveBeenCalledWith(
        expect.objectContaining({
          trigger_id: 'TRIGGER-001',
          view: expect.objectContaining({
            callback_id: 'ticket_wizard_step1',
            type: 'modal',
            blocks: expect.arrayContaining([
              expect.objectContaining({ block_id: 'title_block' }),
              expect.objectContaining({ block_id: 'description_block' }),
            ]),
          }),
        })
      );
      expect(mockLogger.info).toHaveBeenCalledWith(
        '✅ Step 1 opened',
        { userId: 'U123' }
      );
    });

    test('logs error when opening modal fails', async () => {
      const handler = getActionHandler(app, 'open_ticket_wizard');
      const error = new Error('Failed to open modal');
      (mockClient.views.open as jest.Mock).mockRejectedValueOnce(error);

      await handler({
        ack: mockAck,
        body: { user: { id: 'U123' }, trigger_id: 'TRIGGER-001', team_id: TEST_TEAM_ID },
        client: mockClient,
      });

      expect(mockAck).toHaveBeenCalled();
      expect(mockLogger.error).toHaveBeenCalledWith(
        'Error opening step 1',
        { error: 'Failed to open modal', userId: 'U123' }
      );
    });

    test('blocks opening step 1 if user already has a pending open request', async () => {
      pendingOpenRequests.add('U123');
      const handler = getActionHandler(app, 'open_ticket_wizard');

      await handler({
        ack: mockAck,
        body: { user: { id: 'U123' }, trigger_id: 'TRIGGER-001', channel: { id: 'C123' }, team_id: TEST_TEAM_ID },
        client: mockClient,
      });

      expect(mockClient.chat.postEphemeral).toHaveBeenCalledWith(
        expect.objectContaining({
          channel: 'C123',
          text: expect.stringContaining('already have a pending request'),
        })
      );
      pendingOpenRequests.delete('U123');
    });
  });

  // ─── View ticket_wizard_step1 ────────────────────────────────────────────

  describe('view ticket_wizard_step1', () => {
    test('submits step 1 and displays category & priority modal', async () => {
      const handler = getViewHandler(app, 'ticket_wizard_step1');

      await handler({
        ack: mockAck,
        body: { user: { id: 'U123' }, team_id: TEST_TEAM_ID },
        view: {
          private_metadata: '',
          state: {
            values: {
              title_block: { title_input: { value: 'VPN Access Needed' } },
              description_block: { description_input: { value: 'Access required for remote work' } },
            },
          },
        },
        client: mockClient,
      });

      expect(mockAck).toHaveBeenCalledWith(
        expect.objectContaining({
          response_action: 'update',
          view: expect.objectContaining({
            callback_id: 'ticket_wizard_step2',
            type: 'modal',
            private_metadata: JSON.stringify({
              title: 'VPN Access Needed',
              description: 'Access required for remote work',
            }),
            blocks: expect.arrayContaining([
              expect.objectContaining({ block_id: 'category_block' }),
              expect.objectContaining({ block_id: 'priority_block' }),
            ]),
          }),
        })
      );
      expect(mockLogger.info).toHaveBeenCalledWith(
        '✅ Step 2 displayed',
        { userId: 'U123' }
      );
    });

    test('fails validation when title is too short', async () => {
      const handler = getViewHandler(app, 'ticket_wizard_step1');

      await handler({
        ack: mockAck,
        body: { user: { id: 'U123' }, team_id: TEST_TEAM_ID },
        view: {
          private_metadata: '',
          state: {
            values: {
              title_block: { title_input: { value: ' ' } },
              description_block: { description_input: { value: 'Access required for remote work' } },
            },
          },
        },
        client: mockClient,
      });

      expect(mockAck).toHaveBeenCalledWith(
        expect.objectContaining({
          response_action: 'errors',
          errors: expect.objectContaining({ title_block: expect.any(String) }),
        })
      );
    });

    test('fails validation when description is empty', async () => {
      const handler = getViewHandler(app, 'ticket_wizard_step1');

      await handler({
        ack: mockAck,
        body: { user: { id: 'U123' }, team_id: TEST_TEAM_ID },
        view: {
          private_metadata: '',
          state: {
            values: {
              title_block: { title_input: { value: 'VPN Access Needed' } },
              description_block: { description_input: { value: '' } },
            },
          },
        },
        client: mockClient,
      });

      expect(mockAck).toHaveBeenCalledWith(
        expect.objectContaining({
          response_action: 'errors',
          errors: expect.objectContaining({ description_block: expect.any(String) }),
        })
      );
    });

    test('triggers branch fallbacks inside zodErrorsToSlackErrors with malformed path structures', async () => {
      const handler = getViewHandler(app, 'ticket_wizard_step1');

      await handler({
        ack: mockAck,
        body: { user: { id: 'U123' }, team_id: TEST_TEAM_ID },
        view: {
          private_metadata: '',
          state: {
            values: {
              unexpected_block_key: { title_input: { value: '' } },
            },
          },
        },
        client: mockClient,
      });

      expect(mockAck).toHaveBeenCalledWith(
        expect.objectContaining({
          response_action: 'errors',
        })
      );
    });

    test('handles corrupted JSON in step 1 private_metadata gracefully', async () => {
      const handler = getViewHandler(app, 'ticket_wizard_step1');

      await handler({
        ack: mockAck,
        body: { user: { id: 'U123' }, team_id: TEST_TEAM_ID },
        view: {
          private_metadata: 'invalid-json{{{',
          state: {
            values: {
              title_block: { title_input: { value: 'VPN Access Needed' } },
              description_block: { description_input: { value: 'Valid description' } },
            },
          },
        },
        client: mockClient,
      });

      expect(mockLogger.warn).toHaveBeenCalledWith(
        'Failed to parse private_metadata in step 1',
        expect.any(Object)
      );
    });
  });

  // ─── View ticket_wizard_step2 ────────────────────────────────────────────

  describe('view ticket_wizard_step2', () => {
    test('submits step 2 and displays confirmation modal', async () => {
      const handler = getViewHandler(app, 'ticket_wizard_step2');

      await handler({
        ack: mockAck,
        body: { user: { id: 'U123' }, team_id: TEST_TEAM_ID },
        view: {
          private_metadata: JSON.stringify({
            title: 'VPN Access Needed',
            description: 'Access required for remote work',
          }),
          state: {
            values: {
              category_block: { category_input: { selected_option: { value: 'access_request' } } },
              priority_block: { priority_input: { selected_option: { value: 'medium' } } },
            },
          },
        },
        client: mockClient,
      });

      expect(mockAck).toHaveBeenCalledWith(
        expect.objectContaining({
          response_action: 'push',
          view: expect.objectContaining({
            callback_id: 'ticket_wizard_step3_final',
            type: 'modal',
            private_metadata: JSON.stringify({
              title: 'VPN Access Needed',
              description: 'Access required for remote work',
              category: 'access_request',
              priority: 'medium',
            }),
          }),
        })
      );
    });

    test('fails validation when category is missing', async () => {
      const handler = getViewHandler(app, 'ticket_wizard_step2');

      await handler({
        ack: mockAck,
        body: { user: { id: 'U123' }, team_id: TEST_TEAM_ID },
        view: {
          private_metadata: JSON.stringify({
            title: 'VPN Access Needed',
            description: 'Access required for remote work',
          }),
          state: {
            values: {
              category_block: { category_input: { selected_option: null } },
              priority_block: { priority_input: { selected_option: { value: 'medium' } } },
            },
          },
        },
        client: mockClient,
      });

      expect(mockAck).toHaveBeenCalledWith(
        expect.objectContaining({
          response_action: 'errors',
          errors: expect.objectContaining({ category_block: expect.any(String) }),
        })
      );
    });

    test('fails validation when priority is missing', async () => {
      const handler = getViewHandler(app, 'ticket_wizard_step2');

      await handler({
        ack: mockAck,
        body: { user: { id: 'U123' }, team_id: TEST_TEAM_ID },
        view: {
          private_metadata: JSON.stringify({
            title: 'VPN Access Needed',
            description: 'Access required for remote work',
          }),
          state: {
            values: {
              category_block: { category_input: { selected_option: { value: 'access_request' } } },
              priority_block: { priority_input: { selected_option: null } },
            },
          },
        },
        client: mockClient,
      });

      expect(mockAck).toHaveBeenCalledWith(
        expect.objectContaining({
          response_action: 'errors',
          errors: expect.objectContaining({ priority_block: expect.any(String) }),
        })
      );
    });

    test('handles corrupted JSON in step 2 private_metadata gracefully', async () => {
      const handler = getViewHandler(app, 'ticket_wizard_step2');

      await handler({
        ack: mockAck,
        body: { user: { id: 'U123' }, team_id: TEST_TEAM_ID },
        view: {
          private_metadata: 'invalid-json{{{',
          state: {
            values: {
              category_block: { category_input: { selected_option: { value: 'access_request' } } },
              priority_block: { priority_input: { selected_option: { value: 'medium' } } },
            },
          },
        },
        client: mockClient,
      });

      expect(mockLogger.warn).toHaveBeenCalledWith(
        'Failed to parse private_metadata in step 2',
        expect.any(Object)
      );
    });

    test('handles malformed selected_option formats cleanly in helper extraction', async () => {
      const handler = getViewHandler(app, 'ticket_wizard_step2');

      await handler({
        ack: mockAck,
        body: { user: { id: 'U123' }, team_id: TEST_TEAM_ID },
        view: {
          private_metadata: JSON.stringify({
            title: 'VPN Access Needed',
            description: 'Access required for remote work',
          }),
          state: {
            values: {
              category_block: { category_input: 'not-an-object' as unknown as { selected_option: { value: string } } },
              priority_block: { priority_input: { selected_option: 'not-an-object' } as unknown as { selected_option: { value: string } } },
            },
          },
        },
        client: mockClient,
      });

      expect(mockAck).toHaveBeenCalledWith(
        expect.objectContaining({
          response_action: 'errors',
        })
      );
    });
  });

  // ─── View ticket_wizard_step3_final ──────────────────────────────────────

  describe('view ticket_wizard_step3_final', () => {
    test('happy path → sends approval request and confirms to user', async () => {
      const handler = getViewHandler(app, 'ticket_wizard_step3_final');

      await handler({
        ack: mockAck,
        body: { user: { id: 'U123' }, team_id: TEST_TEAM_ID },
        view: {
          private_metadata: JSON.stringify({
            title: 'VPN Access Needed',
            description: 'Access required for remote work',
            category: 'access_request',
            priority: 'medium',
          }),
          state: { values: {} },
        },
        client: mockClient,
      });

      expect(mockAck).toHaveBeenCalledWith({ response_action: 'clear' });
      expect(mockRequestApproval).toHaveBeenCalledWith(
        MOCK_TICKETDATA,
        'U123',
        process.env.SLACK_MANAGER_ID,
        TEST_TEAM_ID
      );
      expect(mockNotifyApprovalRequest).toHaveBeenCalledWith(
        expect.objectContaining({ id: 'APPROVAL-001' })
      );
      expect(mockClient.chat.postMessage).toHaveBeenCalledWith(
        expect.objectContaining({
          channel: 'U123',
          text: expect.stringContaining('APPROVAL-001'),
        })
      );
    });

    test('posts error when Zod validation fails', async () => {
      const handler = getViewHandler(app, 'ticket_wizard_step3_final');

      await handler({
        ack: mockAck,
        body: { user: { id: 'U123' }, team_id: TEST_TEAM_ID },
        view: {
          private_metadata: JSON.stringify({
            title: ' ',
            description: 'Access required for remote work',
            category: 'access_request',
            priority: 'medium',
          }),
          state: { values: {} },
        },
        client: mockClient,
      });

      expect(mockAck).toHaveBeenCalledWith({ response_action: 'clear' });
      expect(mockRequestApproval).not.toHaveBeenCalled();
      expect(mockClient.chat.postMessage).toHaveBeenCalledWith(
        expect.objectContaining({
          channel: 'U123',
          text: expect.stringContaining('Validation failed'),
        })
      );
    });

    test('posts error when getRequest returns undefined', async () => {
      mockGetRequest.mockResolvedValue(undefined);
      const handler = getViewHandler(app, 'ticket_wizard_step3_final');

      await handler({
        ack: mockAck,
        body: { user: { id: 'U123' }, team_id: TEST_TEAM_ID },
        view: {
          private_metadata: JSON.stringify({
            title: 'VPN Access Needed',
            description: 'Access required for remote work',
            category: 'access_request',
            priority: 'medium',
          }),
          state: { values: {} },
        },
        client: mockClient,
      });

      expect(mockClient.chat.postMessage).toHaveBeenCalledWith(
        expect.objectContaining({
          channel: 'U123',
          text: expect.stringContaining('An error occurred'),
        })
      );
    });

    test('clears and returns immediately if step 3 is submitted twice', async () => {
      pendingSubmissions.add('U123');
      const handler = getViewHandler(app, 'ticket_wizard_step3_final');

      await handler({
        ack: mockAck,
        body: { user: { id: 'U123' }, team_id: TEST_TEAM_ID },
        view: { private_metadata: '{}', state: { values: {} } },
        client: mockClient,
      });

      expect(mockAck).toHaveBeenCalledWith({ response_action: 'clear' });
      expect(mockRequestApproval).not.toHaveBeenCalled();
      pendingSubmissions.delete('U123');
    });

    test('posts error when SLACK_MANAGER_ID is missing from environment', async () => {
      const originalManagerId = process.env.SLACK_MANAGER_ID;
      delete process.env.SLACK_MANAGER_ID;

      const handler = getViewHandler(app, 'ticket_wizard_step3_final');

      await handler({
        ack: mockAck,
        body: { user: { id: 'U123' }, team_id: TEST_TEAM_ID },
        view: {
          private_metadata: JSON.stringify({
            title: 'VPN Access Needed',
            description: 'Access required',
            category: 'access_request',
            priority: 'medium',
          }),
          state: { values: {} },
        },
        client: mockClient,
      });

      expect(mockLogger.error).toHaveBeenCalledWith(
        'Error sending approval request',
        expect.objectContaining({
          error: 'SLACK_MANAGER_ID missing from .env',
        })
      );

      process.env.SLACK_MANAGER_ID = originalManagerId;
    });

    test('updates original message when channelId and messageTs are provided', async () => {
      const handler = getViewHandler(app, 'ticket_wizard_step3_final');

      await handler({
        ack: mockAck,
        body: { user: { id: 'U123' }, team_id: TEST_TEAM_ID },
        view: {
          private_metadata: JSON.stringify({
            title: 'VPN Access Needed',
            description: 'Access required',
            category: 'access_request',
            priority: 'medium',
            channelId: 'C_ORIGIN',
            messageTs: '123456.789',
          }),
          state: { values: {} },
        },
        client: mockClient,
      });

      expect(mockClient.chat.update).toHaveBeenCalledWith(
        expect.objectContaining({
          channel: 'C_ORIGIN',
          ts: '123456.789',
          text: 'Request submitted ✅',
        })
      );
    });

    test('handles unexpected runtime errors in step 3 catch block', async () => {
      mockRequestApproval.mockRejectedValueOnce(new Error('Unexpected crash'));
      const handler = getViewHandler(app, 'ticket_wizard_step3_final');

      await handler({
        ack: mockAck,
        body: { user: { id: 'U123' }, team_id: TEST_TEAM_ID },
        view: {
          private_metadata: JSON.stringify({
            title: 'VPN Access Needed',
            description: 'Access required',
            category: 'access_request',
            priority: 'medium',
          }),
          state: { values: {} },
        },
        client: mockClient,
      });

      expect(mockLogger.error).toHaveBeenCalledWith(
        'Error sending approval request',
        expect.objectContaining({
          error: 'Unexpected crash',
          userId: 'U123',
        })
      );
    });
  });

  // ─── Circuit Breaker Error Handling ──────────────────────────────────────

  describe('Circuit Breaker protection', () => {
    test('handles error when circuit breaker trips or execution fails', async () => {
      circuitBreakerMockState.failNext = true;

      const handler = getViewHandler(app, 'ticket_wizard_step3_final');

      await handler({
        ack: mockAck,
        body: { user: { id: 'U123' }, team_id: TEST_TEAM_ID },
        view: {
          private_metadata: JSON.stringify({
            title: 'VPN Access Needed',
            description: 'Access required',
            category: 'access_request',
            priority: 'medium',
          }),
          state: { values: {} },
        },
        client: mockClient,
      });

      expect(mockClient.chat.postMessage).toHaveBeenCalledWith(
        expect.objectContaining({
          channel: 'U123',
          text: expect.stringContaining('An error occurred'),
        })
      );
    });
  });
});