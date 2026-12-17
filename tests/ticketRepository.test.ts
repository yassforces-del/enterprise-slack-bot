// tests/ticketRepository.test.ts
import { TicketRepository } from '../src/infrastructure/prisma/ticketRepository';
import prisma from '../src/infrastructure/prisma/prisma';
import { Ticket } from '../src/domain/types/ticket';
import { Ticket as PrismaTicket } from '@prisma/client';
import { handlePrismaError } from '../src/infrastructure/prisma/prismaErrorHandler';

jest.mock('../src/infrastructure/prisma/prisma', () => ({
  __esModule: true,
  default: {
    ticket: {
      create:     jest.fn(),
      findUnique: jest.fn(),
      findFirst:  jest.fn(),
      findMany:   jest.fn(),
      update:     jest.fn(),
      count:      jest.fn(),
      groupBy:    jest.fn(),
    }
  }
}));

// Mock de gestion des erreurs Prisma
jest.mock('../src/infrastructure/prisma/prismaErrorHandler', () => ({
  handlePrismaError: jest.fn((error) => {
    throw error;
  }),
}));

const mockCreate     = jest.mocked(prisma.ticket.create);
const mockFindFirst  = jest.mocked(prisma.ticket.findFirst);
const mockFindMany   = jest.mocked(prisma.ticket.findMany);
const mockUpdate     = jest.mocked(prisma.ticket.update);
const mockCount      = jest.mocked(prisma.ticket.count);
const mockGroupBy    = jest.mocked(prisma.ticket.groupBy);

const createdAt = new Date('2024-01-01T00:00:00.000Z');
const TEST_TEAM_ID = 'T_TEST_TEAM';

const mockTicket: Ticket = {
  id:             'TICKET-123',
  teamId:         TEST_TEAM_ID,
  title:          'Test ticket',
  description:    'Description test',
  category:       'bug',
  priority:       'high',
  status:         'open',
  createdBy:      'user1',
  createdAt,
  assignedTo:     undefined,
  approvedBy:     undefined,
  managerComment: undefined,
};

const mockRaw: PrismaTicket = {
  id:             'TICKET-123',
  teamId:         TEST_TEAM_ID,
  title:          'Test ticket',
  description:    'Description test',
  category:       'bug',
  priority:       'high',
  status:         'open',
  createdBy:      'user1',
  createdAt,
  assignedTo:     null,
  approvedBy:     null,
  managerComment: null,
};

describe('TicketRepository', () => {
  let repo: TicketRepository;

  beforeEach(() => {
    repo = new TicketRepository();
    jest.clearAllMocks();
  });

  // ── save ──────────────────────────────────────────────────────────────────

  describe('save', () => {
    it('should call prisma.create with converted data (undefined → null)', async () => {
      mockCreate.mockResolvedValue(mockRaw);
      await repo.save(mockTicket, TEST_TEAM_ID);
      expect(mockCreate).toHaveBeenCalledTimes(1);
      
      const callData = mockCreate.mock.calls[0][0].data;
      expect(callData.teamId).toBe(TEST_TEAM_ID);
      expect(callData.category).toBe('bug');
      expect(callData.assignedTo).toBeNull();
      expect(callData.approvedBy).toBeNull();
      expect(callData.managerComment).toBeNull();
    });

    it('should return mapped ticket with null converted to undefined', async () => {
      mockCreate.mockResolvedValue(mockRaw);
      const result = await repo.save(mockTicket, TEST_TEAM_ID);
      
      expect(result.id).toBe('TICKET-123');
      expect(result.teamId).toBe(TEST_TEAM_ID);
      expect(result.category).toBe('bug');
      expect(result.assignedTo).toBeUndefined();
      expect(result.approvedBy).toBeUndefined();
      expect(result.managerComment).toBeUndefined();
    });

    it('should validate category with Zod', async () => {
      mockCreate.mockResolvedValue(mockRaw);
      const result = await repo.save(mockTicket, TEST_TEAM_ID);
      
      expect(result.category).toBe('bug');
    });

    it('should preserve optional fields when they are set', async () => {
      const rawWithOptionals: PrismaTicket = {
        ...mockRaw,
        assignedTo:    'agent-1',
        approvedBy:    'manager-1',
        managerComment: 'OK',
      };
      mockCreate.mockResolvedValue(rawWithOptionals);
      const result = await repo.save(mockTicket, TEST_TEAM_ID);
      
      expect(result.assignedTo).toBe('agent-1');
      expect(result.approvedBy).toBe('manager-1');
      expect(result.managerComment).toBe('OK');
    });

    it('should propagate Prisma errors and call handlePrismaError', async () => {
      const dbError = new Error('Database connection failed');
      mockCreate.mockRejectedValue(dbError);
      
      await expect(repo.save(mockTicket, TEST_TEAM_ID)).rejects.toThrow('Database connection failed');
      expect(handlePrismaError).toHaveBeenCalledTimes(1);
      expect(handlePrismaError).toHaveBeenCalledWith(dbError, 'Ticket');
    });
  });

  // ── findById ──────────────────────────────────────────────────────────────

  describe('findById', () => {
    it('should return mapped ticket if found', async () => {
      mockFindFirst.mockResolvedValue(mockRaw);
      const result = await repo.findById('TICKET-123', TEST_TEAM_ID);
      
      expect(mockFindFirst).toHaveBeenCalledWith({ where: { id: 'TICKET-123', teamId: TEST_TEAM_ID } });
      expect(result).not.toBeNull();
      expect(result?.id).toBe('TICKET-123');
    });

    it('should return null if ticket does not exist', async () => {
      mockFindFirst.mockResolvedValue(null);
      const result = await repo.findById('nonexistent', TEST_TEAM_ID);
      
      expect(result).toBeNull();
    });

    it('should convert null fields to undefined', async () => {
      mockFindFirst.mockResolvedValue(mockRaw);
      const result = await repo.findById('TICKET-123', TEST_TEAM_ID);
      
      expect(result?.assignedTo).toBeUndefined();
      expect(result?.approvedBy).toBeUndefined();
      expect(result?.managerComment).toBeUndefined();
    });

    it('should validate category with Zod', async () => {
      mockFindFirst.mockResolvedValue(mockRaw);
      const result = await repo.findById('TICKET-123', TEST_TEAM_ID);
      
      expect(result?.category).toBe('bug');
    });

    it('should preserve optional fields when they are set', async () => {
      const rawWithOptionals: PrismaTicket = {
        ...mockRaw,
        assignedTo:    'agent-1',
        approvedBy:    'manager-1',
        managerComment: 'OK',
      };
      mockFindFirst.mockResolvedValue(rawWithOptionals);
      const result = await repo.findById('TICKET-123', TEST_TEAM_ID);
      
      expect(result?.assignedTo).toBe('agent-1');
      expect(result?.approvedBy).toBe('manager-1');
      expect(result?.managerComment).toBe('OK');
    });

    it('should propagate Prisma errors and call handlePrismaError', async () => {
      const dbError = new Error('Database connection failed');
      mockFindFirst.mockRejectedValue(dbError);
      
      await expect(repo.findById('TICKET-123', TEST_TEAM_ID)).rejects.toThrow('Database connection failed');
      expect(handlePrismaError).toHaveBeenCalledWith(dbError, 'Ticket');
    });
  });

  // ── findAll ───────────────────────────────────────────────────────────────

  describe('findAll', () => {
    it('should return all mapped tickets', async () => {
      mockFindMany.mockResolvedValue([mockRaw, mockRaw]);
      const result = await repo.findAll(TEST_TEAM_ID);
      
      expect(result).toHaveLength(2);
      expect(result[0].id).toBe('TICKET-123');
    });

    it('should return empty array if no tickets in database', async () => {
      mockFindMany.mockResolvedValue([]);
      const result = await repo.findAll(TEST_TEAM_ID);
      
      expect(result).toHaveLength(0);
    });

    it('should convert null fields to undefined for each ticket', async () => {
      mockFindMany.mockResolvedValue([mockRaw]);
      const [result] = await repo.findAll(TEST_TEAM_ID);
      
      expect(result.assignedTo).toBeUndefined();
      expect(result.approvedBy).toBeUndefined();
      expect(result.managerComment).toBeUndefined();
    });

    it('should validate category with Zod for each ticket', async () => {
      mockFindMany.mockResolvedValue([mockRaw]);
      const [result] = await repo.findAll(TEST_TEAM_ID);
      
      expect(result.category).toBe('bug');
    });

    it('should preserve optional fields when they are set', async () => {
      const rawWithOptionals: PrismaTicket = {
        ...mockRaw,
        assignedTo:    'agent-2',
        approvedBy:    'manager-2',
        managerComment: 'OK',
      };
      mockFindMany.mockResolvedValue([rawWithOptionals]);
      const [result] = await repo.findAll(TEST_TEAM_ID);
      
      expect(result.assignedTo).toBe('agent-2');
      expect(result.approvedBy).toBe('manager-2');
      expect(result.managerComment).toBe('OK');
    });

    it('should apply default values: limit=20, page=1', async () => {
      mockFindMany.mockResolvedValue([]);
      await repo.findAll(TEST_TEAM_ID);
      
      expect(mockFindMany).toHaveBeenCalledWith({ where: { teamId: TEST_TEAM_ID }, take: 20, skip: 0, orderBy: { createdAt: 'desc' } });
    });

    it('should cap limit to maximum of 100', async () => {
      mockFindMany.mockResolvedValue([]);
      await repo.findAll(TEST_TEAM_ID, 999);
      
      expect(mockFindMany).toHaveBeenCalledWith({ where: { teamId: TEST_TEAM_ID }, take: 100, skip: 0, orderBy: { createdAt: 'desc' } });
    });

    it('should force limit to minimum of 1', async () => {
      mockFindMany.mockResolvedValue([]);
      await repo.findAll(TEST_TEAM_ID, -5);
      
      expect(mockFindMany).toHaveBeenCalledWith({ where: { teamId: TEST_TEAM_ID }, take: 1, skip: 0, orderBy: { createdAt: 'desc' } });
    });

    it('should force page to minimum of 1 if negative', async () => {
      mockFindMany.mockResolvedValue([]);
      await repo.findAll(TEST_TEAM_ID, 10, -3);
      
      expect(mockFindMany).toHaveBeenCalledWith({ where: { teamId: TEST_TEAM_ID }, take: 10, skip: 0, orderBy: { createdAt: 'desc' } });
    });

    it('should calculate skip correctly for page=2', async () => {
      mockFindMany.mockResolvedValue([]);
      await repo.findAll(TEST_TEAM_ID, 10, 2);
      
      expect(mockFindMany).toHaveBeenCalledWith({ where: { teamId: TEST_TEAM_ID }, take: 10, skip: 10, orderBy: { createdAt: 'desc' } });
    });

    it('should propagate Prisma errors and call handlePrismaError', async () => {
      const dbError = new Error('Database timeout');
      mockFindMany.mockRejectedValue(dbError);
      
      await expect(repo.findAll(TEST_TEAM_ID)).rejects.toThrow('Database timeout');
      expect(handlePrismaError).toHaveBeenCalledWith(dbError, 'Ticket');
    });
  });

  // ── update ────────────────────────────────────────────────────────────────

  describe('update', () => {
    it('should throw error if no valid fields provided', async () => {
      await expect(repo.update('TICKET-123', {}, TEST_TEAM_ID))
        .rejects.toThrow('No valid fields to update');
      
      expect(mockUpdate).not.toHaveBeenCalled();
    });

    it('should only include whitelisted fields (title, description, category, priority, assignedTo)', async () => {
      mockFindFirst.mockResolvedValue(mockRaw);
      mockUpdate.mockResolvedValue(mockRaw);
      
      await repo.update('TICKET-123', {
        title:      'new title',
        status:     'closed',      // filtered out
        createdBy:  'hacker',      // filtered out
        approvedBy: 'manager',     // filtered out
      }, TEST_TEAM_ID);
      
      const data = mockUpdate.mock.calls[0][0].data;
      expect(data).toEqual({ title: 'new title' });
      expect(data).not.toHaveProperty('status');
      expect(data).not.toHaveProperty('createdBy');
      expect(data).not.toHaveProperty('approvedBy');
    });

    it('should update title correctly', async () => {
      mockFindFirst.mockResolvedValue(mockRaw);
      mockUpdate.mockResolvedValue({ ...mockRaw, title: 'new title' });
      const result = await repo.update('TICKET-123', { title: 'new title' }, TEST_TEAM_ID);
      
      expect(mockUpdate).toHaveBeenCalledWith({
        where: { id: 'TICKET-123' },
        data:  { title: 'new title' },
      });
      expect(result.title).toBe('new title');
    });

    it('should update description correctly', async () => {
      mockFindFirst.mockResolvedValue(mockRaw);
      mockUpdate.mockResolvedValue(mockRaw);
      await repo.update('TICKET-123', { description: 'new description' }, TEST_TEAM_ID);
      
      const data = mockUpdate.mock.calls[0][0].data;
      expect(data).toHaveProperty('description', 'new description');
    });

    it('should update category correctly and validate with Zod', async () => {
      mockFindFirst.mockResolvedValue(mockRaw);
      mockUpdate.mockResolvedValue({ ...mockRaw, category: 'feature_request' });
      await repo.update('TICKET-123', { category: 'feature_request' }, TEST_TEAM_ID);
      
      const data = mockUpdate.mock.calls[0][0].data;
      expect(data).toHaveProperty('category', 'feature_request');
    });

    it('should update priority correctly', async () => {
      mockFindFirst.mockResolvedValue(mockRaw);
      mockUpdate.mockResolvedValue(mockRaw);
      await repo.update('TICKET-123', { priority: 'low' }, TEST_TEAM_ID);
      
      const data = mockUpdate.mock.calls[0][0].data;
      expect(data).toHaveProperty('priority', 'low');
    });

    it('should update multiple whitelisted fields at once', async () => {
      mockFindFirst.mockResolvedValue(mockRaw);
      mockUpdate.mockResolvedValue(mockRaw);
      
      await repo.update('TICKET-123', {
        title:       'new title',
        description: 'new description',
        category:    'bug',
        priority:    'low',
      }, TEST_TEAM_ID);
      
      const data = mockUpdate.mock.calls[0][0].data;
      expect(Object.keys(data)).toHaveLength(4);
      expect(data).toHaveProperty('title', 'new title');
      expect(data).toHaveProperty('description', 'new description');
      expect(data).toHaveProperty('category', 'bug');
      expect(data).toHaveProperty('priority', 'low');
    });

    it('should return mapped ticket after update', async () => {
      mockFindFirst.mockResolvedValue(mockRaw);
      mockUpdate.mockResolvedValue({ ...mockRaw, title: 'new title' });
      const result = await repo.update('TICKET-123', { title: 'new title' }, TEST_TEAM_ID);
      
      expect(result.title).toBe('new title');
      expect(result.assignedTo).toBeUndefined();
    });

    it('should propagate Prisma errors and call handlePrismaError', async () => {
      const dbError = new Error('Record not found');
      mockFindFirst.mockResolvedValue(mockRaw);
      mockUpdate.mockRejectedValue(dbError);
      
      await expect(repo.update('TICKET-123', { title: 'new' }, TEST_TEAM_ID))
        .rejects.toThrow('Record not found');
      expect(handlePrismaError).toHaveBeenCalledWith(dbError, 'Ticket');
    });
  });

  // ── countAssignedTickets ──────────────────────────────────────────────────

  describe('countAssignedTickets', () => {
    it('should count tickets assigned to given user', async () => {
      mockCount.mockResolvedValue(3);
      const count = await repo.countAssignedTickets('user2', TEST_TEAM_ID);
      
      expect(mockCount).toHaveBeenCalledWith({ where: { assignedTo: 'user2', teamId: TEST_TEAM_ID } });
      expect(count).toBe(3);
    });

    it('should return 0 if no tickets are assigned to user', async () => {
      mockCount.mockResolvedValue(0);
      const count = await repo.countAssignedTickets('nonexistent-user', TEST_TEAM_ID);
      
      expect(count).toBe(0);
    });

    it('should propagate Prisma errors and call handlePrismaError', async () => {
      const dbError = new Error('Database connection failed');
      mockCount.mockRejectedValue(dbError);
      
      await expect(repo.countAssignedTickets('user2', TEST_TEAM_ID)).rejects.toThrow('Database connection failed');
      expect(handlePrismaError).toHaveBeenCalledWith(dbError, 'Ticket');
    });
  });

  // ── countTicketsByStatus ──────────────────────────────────────────────────

  describe('countTicketsByStatus', () => {
    it('should group tickets by status and format result', async () => {
      const mockPrismaGroupBy = [
        { status: 'open',   _count: { status: 2 } },
        { status: 'closed', _count: { status: 1 } },
      ];
      type GroupByResult = Awaited<ReturnType<typeof prisma.ticket.groupBy>>;
      mockGroupBy.mockResolvedValue(mockPrismaGroupBy as unknown as GroupByResult);
      
      const stats = await repo.countTicketsByStatus(TEST_TEAM_ID);
      
      expect(mockGroupBy).toHaveBeenCalledWith({ where: { teamId: TEST_TEAM_ID }, by: ['status'], _count: { status: true } });
      expect(stats).toEqual({ open: 2, closed: 1 });
    });

    it('should return empty object if no tickets exist', async () => {
      mockGroupBy.mockResolvedValue([]);
      const stats = await repo.countTicketsByStatus(TEST_TEAM_ID);
      expect(stats).toEqual({});
    });

    it('should handle multiple distinct statuses correctly', async () => {
      const mockPrismaGroupBy = [
        { status: 'open',        _count: { status: 5 } },
        { status: 'in_progress', _count: { status: 3 } },
        { status: 'closed',      _count: { status: 8 } },
      ];
      type GroupByResult = Awaited<ReturnType<typeof prisma.ticket.groupBy>>;
      mockGroupBy.mockResolvedValue(mockPrismaGroupBy as unknown as GroupByResult);
      
      const stats = await repo.countTicketsByStatus(TEST_TEAM_ID);
      
      expect(Object.keys(stats)).toHaveLength(3);
      expect(stats['in_progress']).toBe(3);
    });

    it('should propagate Prisma errors and call handlePrismaError', async () => {
      const dbError = new Error('Database timeout');
      mockGroupBy.mockRejectedValue(dbError);
      
      await expect(repo.countTicketsByStatus(TEST_TEAM_ID)).rejects.toThrow('Database timeout');
      expect(handlePrismaError).toHaveBeenCalledWith(dbError, 'Ticket');
    });
  });
});