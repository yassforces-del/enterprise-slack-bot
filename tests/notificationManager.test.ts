// tests/notificationManager.test.ts
import { NotificationManager } from '../src/domain/services/notificationManager'; 
import { WebClient } from '@slack/web-api';
import logger from '../src/utils/logger';
import {
  getCategoryLabel,
  getPriorityEmoji,
} from '../src/config/categories';
import type { ApprovalRequest } from '../src/domain/types/approval';

// ==========================================
// MOCKS SETUP
// ==========================================

jest.mock('@slack/web-api', () => ({
  WebClient: jest.fn().mockImplementation(() => ({
    chat: {
      postMessage: jest.fn().mockResolvedValue({ ok: true }),
    },
  })),
}));

jest.mock('../src/utils/logger', () => ({
  __esModule: true,
  default: {
    info: jest.fn(),
    warn: jest.fn(),
    error: jest.fn(),
    debug: jest.fn(),
  },
}));

jest.mock('../src/config/categories', () => ({
  getCategoryLabel: jest.fn((cat) => `Label for ${cat}`),
  getPriorityEmoji: jest.fn(() => '🟡'),
  CATEGORY_TO_DEPARTMENT: {
    access_request: 'dept_it',
  },
  DEPARTMENTS: {
    dept_it: { name: 'IT / Technique', emoji: '💻', channel: 'C_IT', key: 'dept_it' },
    dept_empty_channel: { name: 'HR', emoji: '👥', channel: '', key: 'dept_empty_channel' },
    dept_invalid: { name: '', emoji: '', channel: '', key: 'dept_invalid' },
  },
}));

jest.mock('../src/utils/ticketStatus', () => ({
  labelStatus: jest.fn((status) => `Status-${status}`),
  labelPriority: jest.fn((prio) => `Priority-${prio}`),
}));

const mockLogger = jest.mocked(logger);
const mockGetCategoryLabel = jest.mocked(getCategoryLabel);
const mockGetPriorityEmoji = jest.mocked(getPriorityEmoji);

// ==========================================
// MOCK DATA & FIXTURES
// ==========================================

const TEST_TEAM_ID = 'T_TEST_TEAM';
const FIXED_TEST_DATE = new Date('2026-01-01T00:00:00.000Z');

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

// ==========================================
// TESTS SUITE
// ==========================================

describe('NotificationManager', () => {
  let notificationManager: NotificationManager;
  let mockWebClient: jest.Mocked<WebClient>;

  beforeEach(() => {
    jest.clearAllMocks();
    mockWebClient = new WebClient() as jest.Mocked<WebClient>;
    notificationManager = new NotificationManager(mockWebClient);
  });

  // ─── 1. notifyApprovalRequest ──────────────────────────────────────────────

  describe('notifyApprovalRequest', () => {
    test('successfully sends notification message to manager with suggested department', async () => {
      await notificationManager.notifyApprovalRequest(MOCK_REQUEST);

      expect(mockGetCategoryLabel).toHaveBeenCalledWith('access_request');
      expect(mockGetPriorityEmoji).toHaveBeenCalledWith('medium');
      expect(mockWebClient.chat.postMessage).toHaveBeenCalledTimes(1);
      
      const callArgs = (mockWebClient.chat.postMessage as jest.Mock).mock.calls[0][0];
      expect(callArgs.channel).toBe('U_MANAGER');
      expect(callArgs.blocks).toBeDefined();

      expect(mockLogger.info).toHaveBeenCalledWith(
        '✅ Notification sent to manager successfully',
        expect.objectContaining({
          managerId: 'U_MANAGER',
          approvalId: 'approval-123',
          suggestedDept: 'dept_it',
        })
      );
    });

    test('throws error and logs when department configuration is missing', async () => {
      const invalidRequest: ApprovalRequest = {
        ...MOCK_REQUEST,
        ticketData: {
          ...MOCK_REQUEST.ticketData,
          category: 'unknown_category' as never, // Force an invalid category to simulate missing department
        },
      };

      await expect(
        notificationManager.notifyApprovalRequest(invalidRequest)
      ).rejects.toThrow('Department undefined not configured');

      expect(mockLogger.error).toHaveBeenCalledWith(
        'Manager notification error occurred',
        expect.objectContaining({
          error: 'Department undefined not configured',
          requestId: 'approval-123',
        })
      );
    });
  });

  // ─── 2. notifyApprovalSuccess ──────────────────────────────────────────────

  describe('notifyApprovalSuccess', () => {
    test('successfully sends approval success message with manager comment', async () => {
      await notificationManager.notifyApprovalSuccess(
        'U_USER',
        'approval-123',
        'TICKET-111',
        'Need VPN',
        'dept_it',
        'Looks good to me',
        'open',
        'medium'
      );

      expect(mockWebClient.chat.postMessage).toHaveBeenCalledTimes(1);
      const callArgs = (mockWebClient.chat.postMessage as jest.Mock).mock.calls[0][0];
      expect(callArgs.channel).toBe('U_USER');

      expect(mockLogger.info).toHaveBeenCalledWith(
        '✅ Approval success notification sent',
        { userId: 'U_USER', ticketId: 'TICKET-111' }
      );
    });

    test('successfully sends approval success message without manager comment', async () => {
      await notificationManager.notifyApprovalSuccess(
        'U_USER',
        'approval-123',
        'TICKET-111',
        'Need VPN',
        'dept_it'
      );

      expect(mockWebClient.chat.postMessage).toHaveBeenCalledTimes(1);
      expect(mockLogger.info).toHaveBeenCalledWith(
        '✅ Approval success notification sent',
        { userId: 'U_USER', ticketId: 'TICKET-111' }
      );
    });

    test('returns early if department is not found in configuration', async () => {
      await notificationManager.notifyApprovalSuccess(
        'U_USER',
        'approval-123',
        'TICKET-111',
        'Need VPN',
        'non_existent_dept'
      );

      expect(mockWebClient.chat.postMessage).not.toHaveBeenCalled();
      expect(mockLogger.error).toHaveBeenCalledWith(
        'Department not found in configuration',
        { department: 'non_existent_dept' }
      );
    });
  });

  // ─── 3. notifyApprovalRejection ────────────────────────────────────────────

  describe('notifyApprovalRejection', () => {
    test('successfully sends rejection notification with reason', async () => {
      await notificationManager.notifyApprovalRejection(
        'U_USER',
        'approval-123',
        'Need VPN',
        'Incomplete information'
      );

      expect(mockWebClient.chat.postMessage).toHaveBeenCalledTimes(1);
      const callArgs = (mockWebClient.chat.postMessage as jest.Mock).mock.calls[0][0];
      expect(callArgs.channel).toBe('U_USER');

      expect(mockLogger.info).toHaveBeenCalledWith(
        '✅ Rejection notification sent',
        { userId: 'U_USER', approvalId: 'approval-123' }
      );
    });

    test('successfully sends rejection notification without reason', async () => {
      await notificationManager.notifyApprovalRejection(
        'U_USER',
        'approval-123',
        'Need VPN'
      );

      expect(mockWebClient.chat.postMessage).toHaveBeenCalledTimes(1);
      expect(mockLogger.info).toHaveBeenCalledWith(
        '✅ Rejection notification sent',
        { userId: 'U_USER', approvalId: 'approval-123' }
      );
    });
  });

  // ─── 4. notifyDepartment ───────────────────────────────────────────────────

  describe('notifyDepartment', () => {
    test('successfully sends ticket assignment notification to department channel', async () => {
      await notificationManager.notifyDepartment(
        'dept_it',
        'TICKET-111',
        'Need VPN',
        'Description here',
        'medium',
        'U_USER',
        'U_MANAGER'
      );

      expect(mockWebClient.chat.postMessage).toHaveBeenCalledTimes(1);
      const callArgs = (mockWebClient.chat.postMessage as jest.Mock).mock.calls[0][0];
      expect(callArgs.channel).toBe('C_IT');

      expect(mockLogger.info).toHaveBeenCalledWith(
        '✅ Department notification sent',
        { department: 'dept_it', ticketId: 'TICKET-111' }
      );
    });

    test('returns early if department is not found', async () => {
      await notificationManager.notifyDepartment(
        'non_existent_dept',
        'TICKET-111',
        'Need VPN',
        'Description',
        'medium',
        'U_USER',
        'U_MANAGER'
      );

      expect(mockWebClient.chat.postMessage).not.toHaveBeenCalled();
      expect(mockLogger.error).toHaveBeenCalledWith(
        'Department not found in configuration',
        { department: 'non_existent_dept' }
      );
    });

    test('warns and returns if department channel is not configured', async () => {
      await notificationManager.notifyDepartment(
        'dept_empty_channel',
        'TICKET-111',
        'Need VPN',
        'Description',
        'medium',
        'U_USER',
        'U_MANAGER'
      );

      expect(mockWebClient.chat.postMessage).not.toHaveBeenCalled();
      expect(mockLogger.warn).toHaveBeenCalledWith(
        'Department channel is not configured',
        { department: 'dept_empty_channel' }
      );
    });

    test('handles channel_not_found Slack error gracefully with warning log', async () => {
      const slackError = { data: { error: 'channel_not_found' } };
      (mockWebClient.chat.postMessage as jest.Mock).mockRejectedValue(slackError);

      await notificationManager.notifyDepartment(
        'dept_it',
        'TICKET-111',
        'Need VPN',
        'Description',
        'medium',
        'U_USER',
        'U_MANAGER'
      );

      expect(mockLogger.warn).toHaveBeenCalledWith(
        'Department channel is inaccessible',
        expect.objectContaining({
          department: 'dept_it',
          channel: 'C_IT',
          error: 'channel_not_found',
        })
      );
    });

    test('handles not_in_channel Slack error gracefully with warning log', async () => {
      const slackError = { data: { error: 'not_in_channel' } };
      (mockWebClient.chat.postMessage as jest.Mock).mockRejectedValue(slackError);

      await notificationManager.notifyDepartment(
        'dept_it',
        'TICKET-111',
        'Need VPN',
        'Description',
        'medium',
        'U_USER',
        'U_MANAGER'
      );

      expect(mockLogger.warn).toHaveBeenCalledWith(
        'Department channel is inaccessible',
        expect.objectContaining({
          department: 'dept_it',
          channel: 'C_IT',
          error: 'not_in_channel',
        })
      );
    });

    test('throws and logs error on generic unhandled exceptions', async () => {
      const genericError = new Error('Network timeout');
      (mockWebClient.chat.postMessage as jest.Mock).mockRejectedValue(genericError);

      await expect(
        notificationManager.notifyDepartment(
          'dept_it',
          'TICKET-111',
          'Need VPN',
          'Description',
          'medium',
          'U_USER',
          'U_MANAGER'
        )
      ).rejects.toThrow('Network timeout');

      expect(mockLogger.error).toHaveBeenCalledWith(
        'Department notification error occurred',
        expect.objectContaining({
          department: 'dept_it',
          channel: 'C_IT',
          error: 'Network timeout',
        })
      );
    });
  });
});