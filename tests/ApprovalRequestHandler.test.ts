import { App } from '@slack/bolt';
import logger from '../src/utils/logger';
import { approvalWorkflow as workflow, ticketService, notificationManager } from '../src/config/container';
import { LazyLoadService } from '../src/domain/services/lazyLoadService';
import { registerApprovalHandlers, processApproval } from '../src/handlers/ApprovalRequestHandler';
import type { WebClient } from '@slack/web-api';
import type { ApprovalRequest } from '../src/domain/types/approval';
import type { Ticket } from '../src/domain/types/ticket';

// ==========================================
// MOCKS SETUP
// ==========================================
const TEST_TEAM_ID = 'T_TEST_TEAM';
const FIXED_TEST_DATE = new Date('2026-01-01T00:00:00.000Z');

jest.mock('../src/utils/logger', () => ({
  __esModule: true,
  default: {
    info: jest.fn(),
    warn: jest.fn(),
    error: jest.fn(),
    debug: jest.fn(),
  },
}));

jest.mock('../src/config/container', () => ({
  approvalWorkflow: {
    getRequest: jest.fn(),
    approve: jest.fn(),
    reject: jest.fn(),
  },
  ticketService: {
    create: jest.fn(),
  },
  notificationManager: {
    notifyApprovalSuccess: jest.fn().mockResolvedValue(undefined),
    notifyDepartment: jest.fn().mockResolvedValue(undefined),
    notifyApprovalRejection: jest.fn().mockResolvedValue(undefined),
  },
}));

jest.mock('../src/domain/services/lazyLoadService', () => ({
  LazyLoadService: {
    loadDepartments: jest.fn(),
  },
}));

jest.mock('../src/config/categories', () => ({
  DEPARTMENTS: {
    dept_it: { name: 'IT / Technique', emoji: '💻', channel: 'C_IT' },
    dept_rh: { name: 'Ressources Humaines', emoji: '🏢', channel: 'C_RH' },
  },
}));

const mockLogger = jest.mocked(logger);
const mockGetRequest = jest.mocked(workflow.getRequest);
const mockApprove = jest.mocked(workflow.approve);
const mockReject = jest.mocked(workflow.reject);
const mockTicketCreate = jest.mocked(ticketService.create);
const mockLoadDepartments = jest.mocked(LazyLoadService.loadDepartments);
const mockNotifySuccess = jest.mocked(notificationManager.notifyApprovalSuccess);
const mockNotifyDepartment = jest.mocked(notificationManager.notifyDepartment);
const mockNotifyRejection = jest.mocked(notificationManager.notifyApprovalRejection);

// ==========================================
// TEST HELPER TYPES & UTILS
// ==========================================

type ActionHandler = (args: {
  ack: jest.Mock<Promise<void>, []>;
  body: {
    actions: Array<{ value?: string }>;
    user: { id: string };
    channel?: { id?: string };
    message?: { ts?: string };
    trigger_id?: string;
  };
  client: jest.Mocked<WebClient>;
}) => Promise<void>;

type ViewHandler = (args: {
  ack: jest.Mock<Promise<void>, []>;
  body: {
    user: { id: string };
  };
  view: {
    private_metadata: string;
    state: {
      values: {
        dept_block: { dept_select: { selected_option: { value: string } } };
        comment_block?: { comment_input?: { value?: string } };
        reason_block?: { reason_input?: { value?: string } };
      };
    };
  };
  client: jest.Mocked<WebClient>;
}) => Promise<void>;

const mockApp = (): App =>
  ({
    action: jest.fn(),
    view: jest.fn(),
  } as unknown as App);

const getActionHandler = (app: App, actionId: string): ActionHandler => {
  const call = (app.action as unknown as jest.Mock).mock.calls.find(
    (c: unknown): c is [string, ActionHandler] => Array.isArray(c) && c[0] === actionId
  );
  return call ? call[1] : (() => Promise.resolve());
};

const getViewHandler = (app: App, viewId: string): ViewHandler => {
  const call = (app.view as unknown as jest.Mock).mock.calls.find(
    (c: unknown): c is [string, ViewHandler] => Array.isArray(c) && c[0] === viewId
  );
  return call ? call[1] : (() => Promise.resolve());
};

// ==========================================
// MOCK DATA
// ==========================================

const MOCK_REQUEST: ApprovalRequest = {
  approvalId: 'approval-123',
  teamId: TEST_TEAM_ID,
  ticketData: {
    title: 'Need VPN access',
    description: 'Access required for remote work',
    category: 'access_request',
    priority: 'medium',
  },
  requestedBy: 'U_USER',
  assignedToManager: 'U_MANAGER',
  status: 'pending',
  createdAt: FIXED_TEST_DATE,
};

const MOCK_TICKET: Ticket = {
  id: 'TICKET-111',
  teamId: TEST_TEAM_ID,
  title: 'Need VPN access',
  description: 'Access required for remote work',
  category: 'access_request',
  priority: 'medium',
  assignedTo: 'dept_it',
  createdBy: 'U_USER',
  approvedBy: 'U_MANAGER',
  status: 'open',
  createdAt: FIXED_TEST_DATE,
};

// ==========================================
// TESTS SUITE
// ==========================================

describe('registerApprovalHandlers (Comprehensive & Branch Coverage)', () => {
  let app: App;
  let mockAck: jest.Mock<Promise<void>, []>;
  let mockClient: jest.Mocked<WebClient>;

  beforeEach(() => {
    jest.clearAllMocks();

    mockAck = jest.fn().mockResolvedValue(undefined);

    mockClient = {
      chat: {
        update: jest.fn().mockResolvedValue({ ok: true }),
        postEphemeral: jest.fn().mockResolvedValue({ ok: true }),
        postMessage: jest.fn().mockResolvedValue({ ok: true }),
      },
      views: {
        open: jest.fn().mockResolvedValue({ ok: true }),
      },
    } as unknown as jest.Mocked<WebClient>;

    mockGetRequest.mockResolvedValue(MOCK_REQUEST);
    mockApprove.mockResolvedValue(MOCK_REQUEST);
    mockReject.mockResolvedValue(MOCK_REQUEST);
    mockTicketCreate.mockResolvedValue(MOCK_TICKET);
    mockLoadDepartments.mockResolvedValue([
      { label: '💻 IT / Technique', value: 'dept_it' },
      { label: '🏢 Ressources Humaines', value: 'dept_rh' },
    ]);

    app = mockApp();
    registerApprovalHandlers(app);
  });

  test('registers all actions and views correctly', () => {
    expect(app.action).toHaveBeenCalledWith('approve_suggested', expect.any(Function));
    expect(app.action).toHaveBeenCalledWith('approve_choose_dept', expect.any(Function));
    expect(app.action).toHaveBeenCalledWith('reject_ticket', expect.any(Function));
    expect(app.view).toHaveBeenCalledWith('approve_custom_dept', expect.any(Function));
    expect(app.view).toHaveBeenCalledWith('reject_with_reason', expect.any(Function));
  });

  // ==========================================
  // ACTION: approve_suggested
  // ==========================================

  describe('action approve_suggested', () => {
    test('calls ack, processes approval and updates message on success', async () => {
      const handler = getActionHandler(app, 'approve_suggested');

      await handler({
        ack: mockAck,
        body: {
          actions: [{ value: JSON.stringify({ approvalId: 'approval-123', dept: 'dept_it' }) }],
          user: { id: 'U_MANAGER' },
          channel: { id: 'C_CHANNEL' },
          message: { ts: '111.222' },
        },
        client: mockClient,
      });

      expect(mockAck).toHaveBeenCalledTimes(1);
      expect(mockTicketCreate).toHaveBeenCalled();
      expect(mockClient.chat.update).toHaveBeenCalledWith(
        expect.objectContaining({
          channel: 'C_CHANNEL',
          ts: '111.222',
        })
      );
      expect(mockLogger.info).toHaveBeenCalledWith(
        'Quick approval',
        expect.objectContaining({ approvalId: 'approval-123', dept: 'dept_it' })
      );
    });

    test('posts ephemeral error when payload parsing or processing fails with non-Error exception', async () => {
      mockTicketCreate.mockImplementationOnce(() => {
        throw 'String error failure';
      });

      const handler = getActionHandler(app, 'approve_suggested');

      await handler({
        ack: mockAck,
        body: {
          actions: [{ value: JSON.stringify({ approvalId: 'approval-123', dept: 'dept_it' }) }],
          user: { id: 'U_MANAGER' },
        },
        client: mockClient,
      });

      expect(mockClient.chat.postEphemeral).toHaveBeenCalledWith(
        expect.objectContaining({ user: 'U_MANAGER', channel: '' })
      );
      expect(mockLogger.error).toHaveBeenCalledWith(
        'Error quick approval',
        { error: 'Unknown error' }
      );
    });
  });

  // ==========================================
  // ACTION: approve_choose_dept
  // ==========================================

  describe('action approve_choose_dept', () => {
    test('opens custom department modal', async () => {
      const handler = getActionHandler(app, 'approve_choose_dept');

      await handler({
        ack: mockAck,
        body: {
          actions: [{ value: 'approval-123' }],
          user: { id: 'U_MANAGER' },
          trigger_id: 'TRG_123',
          channel: { id: 'C_CHANNEL' },
          message: { ts: '111.222' },
        },
        client: mockClient,
      });

      expect(mockAck).toHaveBeenCalledTimes(1);
      expect(mockLoadDepartments).toHaveBeenCalled();
      expect(mockClient.views.open).toHaveBeenCalled();
    });

    test('logs error if approval ID is missing from action', async () => {
      const handler = getActionHandler(app, 'approve_choose_dept');

      await handler({
        ack: mockAck,
        body: {
          actions: [{ value: undefined }],
          user: { id: 'U_MANAGER' },
        },
        client: mockClient,
      });

      expect(mockLogger.error).toHaveBeenCalledWith('Approval ID missing from action');
    });

    test('logs error if request is not found in workflow', async () => {
      mockGetRequest.mockResolvedValueOnce(undefined);
      const handler = getActionHandler(app, 'approve_choose_dept');

      await handler({
        ack: mockAck,
        body: {
          actions: [{ value: 'approval-999' }],
          user: { id: 'U_MANAGER' },
          trigger_id: 'TRG_123',
        },
        client: mockClient,
      });

      expect(mockLogger.error).toHaveBeenCalledWith(
        'Error opening modal',
        { error: 'Request not found' }
      );
    });
  });

  // ==========================================
  // VIEW: approve_custom_dept
  // ==========================================

  describe('view approve_custom_dept', () => {
    test('handles custom department modal submission successfully with comment', async () => {
      const handler = getViewHandler(app, 'approve_custom_dept');

      await handler({
        ack: mockAck,
        body: { user: { id: 'U_MANAGER' } },
        view: {
          private_metadata: JSON.stringify({
            approvalId: 'approval-123',
            channelId: 'C_CHANNEL',
            messageTs: '111.222',
          }),
          state: {
            values: {
              dept_block: { dept_select: { selected_option: { value: 'dept_it' } } },
              comment_block: { comment_input: { value: 'Handle with priority' } },
            },
          },
        },
        client: mockClient,
      });

      expect(mockAck).toHaveBeenCalledTimes(1);
      expect(mockTicketCreate).toHaveBeenCalled();
      expect(mockClient.chat.update).toHaveBeenCalled();
    });

    test('submits custom department modal without comment and without chat update context', async () => {
      const handler = getViewHandler(app, 'approve_custom_dept');

      await handler({
        ack: mockAck,
        body: { user: { id: 'U_MANAGER' } },
        view: {
          private_metadata: JSON.stringify({
            approvalId: 'approval-123',
          }),
          state: {
            values: {
              dept_block: { dept_select: { selected_option: { value: 'dept_it' } } },
            },
          },
        },
        client: mockClient,
      });

      expect(mockAck).toHaveBeenCalledTimes(1);
      expect(mockTicketCreate).toHaveBeenCalled();
      expect(mockClient.chat.update).not.toHaveBeenCalled();
    });

    test('falls back safely when metadata is invalid JSON starting with {', async () => {
      const handler = getViewHandler(app, 'approve_custom_dept');

      await handler({
        ack: mockAck,
        body: { user: { id: 'U_MANAGER' } },
        view: {
          private_metadata: '{ invalid json structure',
          state: {
            values: {
              dept_block: { dept_select: { selected_option: { value: 'dept_it' } } },
            },
          },
        },
        client: mockClient,
      });

      expect(mockAck).toHaveBeenCalledTimes(1);
      expect(mockLogger.debug).toHaveBeenCalledWith(
        'Metadata is not valid JSON, falling back to raw string',
        expect.any(Object)
      );
    });
  });

  // ==========================================
  // ACTION: reject_ticket
  // ==========================================

  describe('action reject_ticket', () => {
    test('opens rejection modal', async () => {
      const handler = getActionHandler(app, 'reject_ticket');

      await handler({
        ack: mockAck,
        body: {
          actions: [{ value: 'approval-123' }],
          user: { id: 'U_MANAGER' },
          trigger_id: 'TRG_REJ',
        },
        client: mockClient,
      });

      expect(mockAck).toHaveBeenCalledTimes(1);
      expect(mockClient.views.open).toHaveBeenCalled();
    });

    test('logs error when approval ID is missing on rejection action', async () => {
      const handler = getActionHandler(app, 'reject_ticket');

      await handler({
        ack: mockAck,
        body: {
          actions: [{ value: undefined }],
          user: { id: 'U_MANAGER' },
        },
        client: mockClient,
      });

      expect(mockLogger.error).toHaveBeenCalledWith('Approval ID missing from action');
    });
  });

  // ==========================================
  // VIEW: reject_with_reason
  // ==========================================

  describe('view reject_with_reason', () => {
    test('rejects request with reason and updates chat message', async () => {
      const handler = getViewHandler(app, 'reject_with_reason');

      await handler({
        ack: mockAck,
        body: { user: { id: 'U_MANAGER' } },
        view: {
          private_metadata: JSON.stringify({
            approvalId: 'approval-123',
            channelId: 'C_CHANNEL',
            messageTs: '111.222',
          }),
          state: {
            values: {
              dept_block: { dept_select: { selected_option: { value: 'dept_it' } } },
              reason_block: { reason_input: { value: 'Out of budget' } },
            },
          },
        },
        client: mockClient,
      });

      expect(mockAck).toHaveBeenCalledTimes(1);
      expect(mockReject).toHaveBeenCalledWith('approval-123', 'U_MANAGER', 'Out of budget');
      expect(mockNotifyRejection).toHaveBeenCalled();
      expect(mockClient.chat.update).toHaveBeenCalled();
    });

    test('rejects request without reason and without chat context update', async () => {
      const handler = getViewHandler(app, 'reject_with_reason');

      await handler({
        ack: mockAck,
        body: { user: { id: 'U_MANAGER' } },
        view: {
          private_metadata: JSON.stringify({
            approvalId: 'approval-123',
          }),
          state: {
            values: {
              dept_block: { dept_select: { selected_option: { value: 'dept_it' } } },
              reason_block: { reason_input: { value: undefined } },
            },
          },
        },
        client: mockClient,
      });

      expect(mockAck).toHaveBeenCalledTimes(1);
      expect(mockReject).toHaveBeenCalledWith('approval-123', 'U_MANAGER', '');
      expect(mockClient.chat.update).not.toHaveBeenCalled();
    });

    test('logs error if approvalId is missing from rejection view metadata', async () => {
      const handler = getViewHandler(app, 'reject_with_reason');

      await handler({
        ack: mockAck,
        body: { user: { id: 'U_MANAGER' } },
        view: {
          private_metadata: '',
          state: {
            values: {
              dept_block: { dept_select: { selected_option: { value: 'dept_it' } } },
              reason_block: { reason_input: { value: 'Reason' } },
            },
          },
        },
        client: mockClient,
      });

      expect(mockLogger.error).toHaveBeenCalledWith('Approval ID missing from view metadata');
    });

    test('logs error if request is not found during rejection view submission', async () => {
      mockGetRequest.mockResolvedValueOnce(undefined);
      const handler = getViewHandler(app, 'reject_with_reason');

      await handler({
        ack: mockAck,
        body: { user: { id: 'U_MANAGER' } },
        view: {
          private_metadata: JSON.stringify({ approvalId: 'approval-999', channelId: 'C1', messageTs: '11' }),
          state: {
            values: {
              dept_block: { dept_select: { selected_option: { value: 'dept_it' } } },
              reason_block: { reason_input: { value: 'Bad' } },
            },
          },
        },
        client: mockClient,
      });

      expect(mockLogger.error).toHaveBeenCalledWith(
        'Error final rejection',
        { error: 'Request not found' }
      );
    });
  });

  // ==========================================
  // CENTRAL FUNCTION: processApproval
  // ==========================================

  describe('processApproval function', () => {
    test('executes workflow approval, creates ticket and triggers notifications', async () => {
      await processApproval('approval-123', 'dept_it', 'U_MANAGER', 'Urgent note');

      expect(mockGetRequest).toHaveBeenCalledWith('approval-123');
      expect(mockApprove).toHaveBeenCalledWith('approval-123', 'U_MANAGER', 'dept_it', 'Urgent note');
      expect(mockTicketCreate).toHaveBeenCalled();
      expect(mockNotifySuccess).toHaveBeenCalled();
      expect(mockNotifyDepartment).toHaveBeenCalled();
    });

    test('throws error if request is not found during processApproval', async () => {
      mockGetRequest.mockResolvedValueOnce(undefined);

      await expect(
        processApproval('approval-999', 'dept_it', 'U_MANAGER', '')
      ).rejects.toThrow('Request not found');
    });
  });
});