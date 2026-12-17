// tests/takeActionHandler.test.ts
import { App } from '@slack/bolt';
import logger from '../src/utils/logger';
import { ticketService } from '../src/config/container';
import { registerTicketActionHandlers } from '../src/handlers/ticketActionHandler';
import type { WebClient } from '@slack/web-api';

// ─── MOCKS ───────────────────────────────────────────────────────────────────

jest.mock('../src/utils/logger', () => ({
  __esModule: true,
  default: {
    info: jest.fn(),
    warn: jest.fn(),
    error: jest.fn(),
  },
}));

jest.mock('../src/config/container', () => ({
  ticketService: {
    assignTicketToUser: jest.fn(),
    getTicketCountForUser: jest.fn(),
  },
}));

jest.mock('../src/domain/services/ticketService', () => ({
  getMaxTicketsPerUser: jest.fn(() => 5),
}));

const mockLogger = jest.mocked(logger);
const mockAssignTicketToUser = jest.mocked(ticketService.assignTicketToUser);
const mockGetTicketCountForUser = jest.mocked(ticketService.getTicketCountForUser);

// ─── HELPERS ─────────────────────────────────────────────────────────────────

const mockApp = () =>
  ({
    action: jest.fn(),
  } as unknown as App);

const getActionHandler = (app: App, actionId: string) =>
  (app.action as jest.Mock).mock.calls.find((call) => call[0] === actionId)?.[1];

// ─── TESTS SUITE ─────────────────────────────────────────────────────────────

describe('registerTicketActionHandlers', () => {
  let app: App;
  let mockAck: jest.Mock;
  let mockClient: jest.Mocked<WebClient>;
  const TEST_TEAM_ID = 'T_TEST_TEAM';

  beforeEach(() => {
    jest.clearAllMocks();

    mockAck = jest.fn().mockResolvedValue(undefined);

    mockClient = {
      chat: {
        postMessage: jest.fn().mockResolvedValue({ ok: true }),
        update: jest.fn().mockResolvedValue({ ok: true }),
      },
    } as unknown as jest.Mocked<WebClient>;

    app = mockApp();
    registerTicketActionHandlers(app);
  });

  // ─── REGISTRATIONS ───────────────────────────────────────────────────────

  test('registers take_ticket action', () => {
    expect(app.action).toHaveBeenCalledWith('take_ticket', expect.any(Function));
  });

  // ─── ACTION: TAKE_TICKET ─────────────────────────────────────────────────

  describe('action take_ticket', () => {
    const baseBody = {
      team_id: TEST_TEAM_ID,
      team: { id: TEST_TEAM_ID },
      user: { id: 'AGENT-1' },
      channel: { id: 'C123' },
      message: { ts: '123.456', blocks: [{ type: 'section', text: { type: 'mrkdwn', text: 'existing' } }] },
    };

    test('assigns ticket successfully with teamId and updates message', async () => {
      mockAssignTicketToUser.mockResolvedValue(true);
      const handler = getActionHandler(app, 'take_ticket');

      await handler({
        ack: mockAck,
        body: baseBody,
        client: mockClient,
        action: { value: 'TICKET-1' },
      });

      expect(mockAck).toHaveBeenCalledTimes(1);
      expect(mockAssignTicketToUser).toHaveBeenCalledWith('TICKET-1', 'AGENT-1', TEST_TEAM_ID);
      expect(mockClient.chat.update).toHaveBeenCalledWith(
        expect.objectContaining({
          channel: 'C123',
          ts: '123.456',
        })
      );
      expect(mockClient.chat.postMessage).toHaveBeenCalledWith(
        expect.objectContaining({
          channel: 'AGENT-1',
          text: expect.any(String),
        })
      );
      expect(mockLogger.info).toHaveBeenCalledWith(
        expect.any(String),
        expect.objectContaining({
          ticketId: 'TICKET-1',
          userId: 'AGENT-1',
        })
      );
    });

    test('notifies limit reached when assignment fails due to max tickets', async () => {
      mockAssignTicketToUser.mockResolvedValue(false);
      mockGetTicketCountForUser.mockResolvedValue(5);
      const handler = getActionHandler(app, 'take_ticket');

      await handler({
        ack: mockAck,
        body: baseBody,
        client: mockClient,
        action: { value: 'TICKET-1' },
      });

      expect(mockAck).toHaveBeenCalledTimes(1);
      expect(mockClient.chat.postMessage).toHaveBeenCalledWith(
        expect.objectContaining({
          channel: 'AGENT-1',
          text: expect.stringContaining('limit'),
        })
      );
    });

    test('notifies ticket not found when assignment fails without hitting limit', async () => {
      mockAssignTicketToUser.mockResolvedValue(false);
      mockGetTicketCountForUser.mockResolvedValue(0);
      const handler = getActionHandler(app, 'take_ticket');

      await handler({
        ack: mockAck,
        body: baseBody,
        client: mockClient,
        action: { value: 'TICKET-1' },
      });

      expect(mockAck).toHaveBeenCalledTimes(1);
      expect(mockClient.chat.postMessage).toHaveBeenCalledWith(
        expect.objectContaining({
          channel: 'AGENT-1',
          text: expect.stringContaining('not found'),
        })
      );
    });

    test('handles errors gracefully with English message', async () => {
      mockAssignTicketToUser.mockRejectedValue(new Error('DB error'));
      const handler = getActionHandler(app, 'take_ticket');

      await handler({
        ack: mockAck,
        body: baseBody,
        client: mockClient,
        action: { value: 'TICKET-1' },
      });

      expect(mockAck).toHaveBeenCalledTimes(1);
      expect(mockClient.chat.postMessage).toHaveBeenCalledWith(
        expect.objectContaining({
          channel: 'AGENT-1',
          text: expect.stringContaining('error'),
        })
      );
      expect(mockLogger.error).toHaveBeenCalledWith(
        expect.any(String),
        expect.objectContaining({
          error: 'DB error',
          userId: 'AGENT-1',
          ticketId: 'TICKET-1',
        })
      );
    });
  });
});