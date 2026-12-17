// tests/ticketService.test.ts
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
    id: 'cmsahkbqi0000utjkq734w7gd',
    teamId: TEST_TEAM_ID,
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

describe('TicketService', () => {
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

  afterEach(() => {
    jest.restoreAllMocks();
  });

  test('createTicket should create a ticket with default open status, empty string ID, and teamId delegated to Prisma', async () => {
    const dbTicket = makeTicket({ id: 'cmsahkbqi0000utjkq734w7gd' });
    mockRepo.save.mockResolvedValue(dbTicket);

    const result = await service.createTicket(
      { title: 'Bug', description: 'desc', category: 'bug', priority: 'high' },
      'U001',
      TEST_TEAM_ID
    );

    expect(mockRepo.save).toHaveBeenCalledWith(
      expect.objectContaining({
        id: '',
        teamId: TEST_TEAM_ID,
        status: 'open',
        createdBy: 'U001',
      }),
      TEST_TEAM_ID
    );

    expect(result.status).toBe('open');
    expect(result.createdBy).toBe('U001');
    expect(result.teamId).toBe(TEST_TEAM_ID);
    expect(result.id).toBe('cmsahkbqi0000utjkq734w7gd');
  });

  test('create should pass down approvedBy and managerComment inputs down to storage layer with teamId', async () => {
    const dbTicket = makeTicket({ id: 'cmsahkbqi0000utjkq734w7gd', approvedBy: 'Manager001', managerComment: 'Urgent' });
    mockRepo.save.mockResolvedValue(dbTicket);

    const result = await service.create({
      title: 'Bug critique',
      description: 'desc',
      category: 'bug',
      priority: 'high',
      createdBy: 'U001',
      approvedBy: 'Manager001',
      managerComment: 'Urgent',
      teamId: TEST_TEAM_ID,
    });

    expect(result.approvedBy).toBe('Manager001');
    expect(result.managerComment).toBe('Urgent');
    expect(mockRepo.save).toHaveBeenCalledWith(expect.any(Object), TEST_TEAM_ID);
  });

  test(`assignTicketToUser should carry out assignment successfully and log info track on success`, async () => {
    const ticket = makeTicket({ id: 'cmsahkbqi0000utjkq734w7gd' });
    mockRepo.findById.mockResolvedValue(ticket);
    mockRepo.countAssignedTickets.mockResolvedValue(0);
    mockRepo.update.mockResolvedValue({ ...ticket, assignedTo: 'U002' });

    const result = await service.assignTicketToUser('cmsahkbqi0000utjkq734w7gd', 'U002', TEST_TEAM_ID);
    expect(result).toBe(true);

    expect(mockRepo.findById).toHaveBeenCalledWith('cmsahkbqi0000utjkq734w7gd', TEST_TEAM_ID);
    expect(mockRepo.countAssignedTickets).toHaveBeenCalledWith('U002', TEST_TEAM_ID);
    expect(mockRepo.update).toHaveBeenCalledWith('cmsahkbqi0000utjkq734w7gd', { assignedTo: 'U002' }, TEST_TEAM_ID);

    expect(mockLogger.info).toHaveBeenCalledWith(
      'Assigning ticket to user',
      expect.objectContaining({ ticketId: 'cmsahkbqi0000utjkq734w7gd', userId: 'U002' })
    );
  });

  test('assignTicketToUser should return false and emit warning log if requested identifier is non-existent', async () => {
    mockRepo.findById.mockResolvedValue(null);

    const result = await service.assignTicketToUser('FAKE-ID', 'U001', TEST_TEAM_ID);
    expect(result).toBe(false);

    expect(mockLogger.warn).toHaveBeenCalledWith(
      'Ticket not found',
      { ticketId: 'FAKE-ID', teamId: TEST_TEAM_ID }
    );
  });

  test('assignTicketToUser should return false and emit warning log if target user max ticket limit is hit', async () => {
    const ticket = makeTicket({ id: 'cmsahkbqi0000utjkq734w7gd' });
    mockRepo.findById.mockResolvedValue(ticket);
    mockRepo.countAssignedTickets.mockResolvedValue(5);

    const result = await service.assignTicketToUser('cmsahkbqi0000utjkq734w7gd', 'U002', TEST_TEAM_ID);
    expect(result).toBe(false);

    expect(mockLogger.warn).toHaveBeenCalledWith(
      'User has reached the limit of assigned tickets',
      expect.objectContaining({ userId: 'U002', maxLimit: 5, teamId: TEST_TEAM_ID })
    );
  });

  test('updateTicket should mutate open ticket status record instances successfully with teamId', async () => {
    const ticket = makeTicket({ id: 'cmsahkbqi0000utjkq734w7gd', status: 'open' });
    const updatedTicket = { ...ticket, title: 'Nouveau titre' };

    mockRepo.findById.mockResolvedValue(ticket);
    mockRepo.update.mockResolvedValue(updatedTicket);

    const result = await service.updateTicket('cmsahkbqi0000utjkq734w7gd', { title: 'Nouveau titre' }, TEST_TEAM_ID);

    expect(result.title).toBe('Nouveau titre');
    expect(mockRepo.findById).toHaveBeenCalledWith('cmsahkbqi0000utjkq734w7gd', TEST_TEAM_ID);
    expect(mockRepo.update).toHaveBeenCalledWith('cmsahkbqi0000utjkq734w7gd', { title: 'Nouveau titre' }, TEST_TEAM_ID);
  });

  test('updateTicket should throw entity not found exception and emit log warning on non-matching target updates', async () => {
    mockRepo.findById.mockResolvedValue(null);

    await expect(service.updateTicket('FAKE-ID', { title: 'X' }, TEST_TEAM_ID)).rejects.toThrow('Ticket not found');

    expect(mockLogger.warn).toHaveBeenCalledWith(
      'Ticket not found',
      { ticketId: 'FAKE-ID', teamId: TEST_TEAM_ID }
    );
    expect(mockRepo.update).not.toHaveBeenCalled();
  });

  test('updateTicket should reject execution calls targeting an already processed ticket instance', async () => {
    const ticket = makeTicket({ id: 'cmsahkbqi0000utjkq734w7gd', status: 'in_progress' });
    mockRepo.findById.mockResolvedValue(ticket);

    await expect(service.updateTicket('cmsahkbqi0000utjkq734w7gd', { title: 'X' }, TEST_TEAM_ID)).rejects.toThrow('Ticket already processed');

    expect(mockLogger.warn).toHaveBeenCalledWith(
      'Attempted to modify an already processed ticket',
      expect.objectContaining({ ticketId: 'cmsahkbqi0000utjkq734w7gd', status: 'in_progress', teamId: TEST_TEAM_ID })
    );
    expect(mockRepo.update).not.toHaveBeenCalled();
  });

  test('getTicket and listTickets should match repository query slice distributions correctly with teamId', async () => {
    const ticket1 = makeTicket({ id: 'cmsahkbqi0000utjkq734w7g1', title: 'T1' });
    const ticket2 = makeTicket({ id: 'cmsahkbqi0000utjkq734w7g2', title: 'T2' });

    mockRepo.findById.mockResolvedValueOnce(ticket1);
    mockRepo.findById.mockResolvedValueOnce(null);
    mockRepo.findAll.mockResolvedValue([ticket1, ticket2]);

    expect(await service.getTicket('cmsahkbqi0000utjkq734w7g1', TEST_TEAM_ID)).toEqual(ticket1);
    expect(await service.getTicket('FAKE', TEST_TEAM_ID)).toBeNull();

    const tickets = await service.listTickets(TEST_TEAM_ID);
    expect(tickets).toHaveLength(2);
    expect(mockRepo.findAll).toHaveBeenCalledWith(TEST_TEAM_ID, 20, 1);
  });

  test('listTickets should relay explicit pagination query bounds into infrastructure search requests with teamId', async () => {
    mockRepo.findAll.mockResolvedValue([]);

    await service.listTickets(TEST_TEAM_ID, 10, 2);

    expect(mockRepo.findAll).toHaveBeenCalledWith(TEST_TEAM_ID, 10, 2);
  });

  test('getStatisticsByStatus should pull exact metric collection summaries transparently with teamId', async () => {
    mockRepo.countTicketsByStatus.mockResolvedValue({ open: 2 });

    const stats = await service.getStatisticsByStatus(TEST_TEAM_ID);
    expect(stats).toEqual({ open: 2 });
    expect(mockRepo.countTicketsByStatus).toHaveBeenCalledWith(TEST_TEAM_ID);
  });

  test('canAssignTicketToUser should return false if allocation threshold context bound is met', async () => {
    mockRepo.countAssignedTickets.mockResolvedValue(5);

    expect(await service.canAssignTicketToUser('U002', TEST_TEAM_ID)).toBe(false);
    expect(mockRepo.countAssignedTickets).toHaveBeenCalledWith('U002', TEST_TEAM_ID);
  });

  test('getTicketCountForUser should return zero early without consulting storage collections if identity reference is missing', async () => {
    expect(await service.getTicketCountForUser(undefined, TEST_TEAM_ID)).toBe(0);
  });

  test('logTicketCreated should format structured metrics into active logger streams correctly', async () => {
    const dbTicket = makeTicket({ id: 'cmsahkbqi0000utjkq734w7gd' });
    mockRepo.save.mockResolvedValue(dbTicket);

    const result = await service.createTicket(
      { title: 'T1', description: '', category: 'bug', priority: 'high' },
      'U001',
      TEST_TEAM_ID
    );

    TicketService.logTicketCreated(result, 200);

    expect(mockLogger.info).toHaveBeenCalledWith(
      'Ticket created',
      expect.objectContaining({ ticketId: 'cmsahkbqi0000utjkq734w7gd', duration: 200 })
    );
  });
});