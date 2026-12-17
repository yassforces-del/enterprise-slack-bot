// tests/logger.test.ts
import { TicketService } from '../src/domain/services/ticketService';
import { TicketRepository } from '../src/infrastructure/prisma/ticketRepository';
import { Ticket } from '../src/domain/types/ticket';
import logger from '../src/utils/logger';

jest.mock('../src/utils/logger', () => ({
  __esModule: true,
  default: {
    info: jest.fn(),
    warn: jest.fn(),
    error: jest.fn(),
  },
}));

jest.mock('../src/infrastructure/prisma/ticketRepository');

const TEST_TEAM_ID = 'T_TEST_TEAM';
const FIXED_TEST_DATE = new Date('2026-01-01T00:00:00.000Z');

function makeTicket(overrides: Partial<Ticket> = {}): Ticket {
  return {
    id: 'TICKET-1',
    teamId: TEST_TEAM_ID, // 👈 Required strict teamId property
    title: 'Bug',
    description: 'desc',
    category: 'bug',
    priority: 'high',
    createdBy: 'U001',
    status: 'open',
    createdAt: FIXED_TEST_DATE,
    ...overrides,
  };
}

describe('TicketService - Logger', () => {
  let service: TicketService;
  let mockRepo: jest.Mocked<TicketRepository>;
  const mockLogger = jest.mocked(logger);

  beforeEach(() => {
    jest.clearAllMocks();

    mockRepo = {
      save: jest.fn(),
      findById: jest.fn(),
      findAll: jest.fn(),
      update: jest.fn(),
      countAssignedTickets: jest.fn(),
      countTicketsByStatus: jest.fn(),
    };

    service = new TicketService(mockRepo);
  });

  test('log info when assignment succeeds', async () => {
    const ticket = makeTicket({ id: 'TICKET-1' });
    mockRepo.findById.mockResolvedValue(ticket);
    mockRepo.countAssignedTickets.mockResolvedValue(0);
    mockRepo.update.mockResolvedValue({ ...ticket, assignedTo: 'U002' });

    // 👈 Pass TEST_TEAM_ID as the third argument
    const result = await service.assignTicketToUser('TICKET-1', 'U002', TEST_TEAM_ID);
    
    expect(result).toBe(true);
    expect(mockLogger.info).toHaveBeenCalledWith(
      'Assigning ticket to user',
      expect.objectContaining({ ticketId: 'TICKET-1', userId: 'U002' })
    );
  });

  test('log warn if ticket does not exist', async () => {
    mockRepo.findById.mockResolvedValue(null);

    const result = await service.assignTicketToUser('FAKE-ID', 'U001', TEST_TEAM_ID);
    
    expect(result).toBe(false);
    expect(mockLogger.warn).toHaveBeenCalledWith(
      'Ticket not found',
      { ticketId: 'FAKE-ID', teamId: TEST_TEAM_ID }
    );
  });

  test('log warn if limit reached', async () => {
    const ticket = makeTicket({ id: 'TICKET-1' });
    mockRepo.findById.mockResolvedValue(ticket);
    mockRepo.countAssignedTickets.mockResolvedValue(5);

    const result = await service.assignTicketToUser('TICKET-1', 'U002', TEST_TEAM_ID);
    
    expect(result).toBe(false);
    expect(mockLogger.warn).toHaveBeenCalledWith(
      'User has reached the limit of assigned tickets',
      expect.objectContaining({ userId: 'U002', maxLimit: 5, teamId: TEST_TEAM_ID })
    );
  });

  test('log info during creation (audit)', async () => {
    const ticket = makeTicket({ id: 'TICKET-1' });
    mockRepo.save.mockResolvedValue(ticket);

    const result = await service.createTicket(
      { title: 'Bug', description: 'desc', category: 'bug', priority: 'high' },
      'U001',
      TEST_TEAM_ID // 👈 Pass TEST_TEAM_ID
    );

    TicketService.logTicketCreated(result, 200);

    expect(mockLogger.info).toHaveBeenCalledWith(
      'Ticket created',
      expect.objectContaining({ ticketId: result.id, duration: 200 })
    );
  });
});