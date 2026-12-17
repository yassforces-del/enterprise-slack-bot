// tests/approvalRepository.test.ts
import { ApprovalRepository } from '../src/infrastructure/prisma/approvalRepository';
import prisma from '../src/infrastructure/prisma/prisma';
import { ApprovalRequest } from '../src/domain/types/approval';
import { ApprovalRequest as PrismaApprovalRequest } from '@prisma/client';

// Mock Prisma client
jest.mock('../src/infrastructure/prisma/prisma', () => ({
  __esModule: true,
  default: {
    approvalRequest: {
      create:     jest.fn(),
      findUnique: jest.fn(),
      findMany:   jest.fn(),
      update:     jest.fn(),
    }
  }
}));

const mockCreate     = jest.mocked(prisma.approvalRequest.create);
const mockFindUnique = jest.mocked(prisma.approvalRequest.findUnique);
const mockFindMany   = jest.mocked(prisma.approvalRequest.findMany);
const mockUpdate     = jest.mocked(prisma.approvalRequest.update);

const createdAt = new Date('2024-01-01T00:00:00.000Z');
const TEST_TEAM_ID = 'T_TEST_TEAM';

const mockTicketData = {
  title: 'Test ticket',
  description: 'Description',
  category: 'bug' as const,
  priority: 'high' as const,
};

const mockApproval: ApprovalRequest = {
  approvalId:        'APPROVAL-123',
  teamId:            TEST_TEAM_ID,
  ticketData:        mockTicketData,
  status:            'pending',
  requestedBy:       'user1',
  assignedToManager: 'manager1',
  createdAt,
  managerComment:    undefined,
  assignedDept:      undefined,
  resolvedBy:        undefined,
  approvedBy:        undefined,
  rejectedBy:        undefined,
  rejectionReason:   undefined,
  validatedAt:       undefined,
};

const mockRaw: PrismaApprovalRequest = {
  approvalId:        'APPROVAL-123',
  teamId:            TEST_TEAM_ID,
  ticketData:        JSON.stringify(mockTicketData),
  status:            'pending',
  requestedBy:       'user1',
  assignedToManager: 'manager1',
  createdAt,
  managerComment:    null,
  assignedDept:      null,
  resolvedBy:        null,
  approvedBy:        null,
  rejectedBy:        null,
  rejectionReason:   null,
  validatedAt:       null,
};

describe('ApprovalRepository', () => {
  let repo: ApprovalRepository;

  beforeEach(() => {
    repo = new ApprovalRepository();
    jest.clearAllMocks();
  });

  // ── save ──────────────────────────────────────────────────────────────────

  describe('save', () => {
    it('should call prisma.create converting domain undefined properties into database null values', async () => {
      mockCreate.mockResolvedValue(mockRaw);
      
      await repo.save(mockApproval);
      
      expect(mockCreate).toHaveBeenCalledTimes(1);
      
      const callData = mockCreate.mock.calls[0][0].data;
      expect(callData.teamId).toBe(TEST_TEAM_ID);
      expect(callData.approvalId).toBe('APPROVAL-123');
      expect(callData.assignedDept).toBeNull();
      expect(callData.managerComment).toBeNull();
      expect(callData.approvedBy).toBeNull();
      expect(callData.resolvedBy).toBeNull();
      expect(callData.rejectedBy).toBeNull();
      expect(callData.rejectionReason).toBeNull();
      expect(callData.validatedAt).toBeNull();
    });

    it('should return mapped record with database null values converted back to domain undefined properties', async () => {
      mockCreate.mockResolvedValue(mockRaw);
      const result = await repo.save(mockApproval);
      
      expect(result.approvalId).toBe('APPROVAL-123');
      expect(result.teamId).toBe(TEST_TEAM_ID);
      expect(result.ticketData).toEqual(mockTicketData);
      expect(result.assignedDept).toBeUndefined();
      expect(result.managerComment).toBeUndefined();
      expect(result.approvedBy).toBeUndefined();
    });

    it('should preserve optional fields when they are set', async () => {
      const rawWithOptionals: PrismaApprovalRequest = {
        ...mockRaw,
        managerComment: 'Looks good',
        assignedDept:   'IT',
        approvedBy:     'manager1',
      };
      mockCreate.mockResolvedValue(rawWithOptionals);
      const result = await repo.save(mockApproval);
      
      expect(result.managerComment).toBe('Looks good');
      expect(result.assignedDept).toBe('IT');
      expect(result.approvedBy).toBe('manager1');
    });

    it('should propagate Prisma errors without swallowing them', async () => {
      mockCreate.mockRejectedValue(new Error('Database connection failed'));
      await expect(repo.save(mockApproval)).rejects.toThrow('Database connection failed');
    });
  });

  // ── findById ──────────────────────────────────────────────────────────────

  describe('findById', () => {
    it('should return mapped approval request if found', async () => {
      mockFindUnique.mockResolvedValue(mockRaw);
      const result = await repo.findById('APPROVAL-123');
      
      expect(mockFindUnique).toHaveBeenCalledWith({ where: { approvalId: 'APPROVAL-123' } });
      expect(result).not.toBeNull();
      expect(result?.approvalId).toBe('APPROVAL-123');
      expect(result?.teamId).toBe(TEST_TEAM_ID);
    });

    it('should return null if approval request does not exist', async () => {
      mockFindUnique.mockResolvedValue(null);
      const result = await repo.findById('nonexistent');
      
      expect(result).toBeNull();
    });

    it('should convert null fields to undefined', async () => {
      mockFindUnique.mockResolvedValue(mockRaw);
      const result = await repo.findById('APPROVAL-123');
      
      expect(result?.assignedDept).toBeUndefined();
      expect(result?.managerComment).toBeUndefined();
      expect(result?.approvedBy).toBeUndefined();
    });

    it('should propagate Prisma errors without swallowing them', async () => {
      mockFindUnique.mockRejectedValue(new Error('Database timeout'));
      await expect(repo.findById('APPROVAL-123')).rejects.toThrow('Database timeout');
    });
  });

  // ── findAll ───────────────────────────────────────────────────────────────

  describe('findAll', () => {
    it('should return all mapped approval requests', async () => {
      mockFindMany.mockResolvedValue([mockRaw, mockRaw]);
      const results = await repo.findAll();
      
      expect(results).toHaveLength(2);
      expect(results[0].approvalId).toBe('APPROVAL-123');
      expect(results[0].teamId).toBe(TEST_TEAM_ID);
    });

    it('should return empty array if no requests exist', async () => {
      mockFindMany.mockResolvedValue([]);
      const results = await repo.findAll();
      
      expect(results).toHaveLength(0);
    });

    it('should propagate Prisma errors without swallowing them', async () => {
      mockFindMany.mockRejectedValue(new Error('Database error'));
      await expect(repo.findAll()).rejects.toThrow('Database error');
    });
  });

  // ── update ────────────────────────────────────────────────────────────────

  describe('update', () => {
    it('should throw error if no valid fields provided', async () => {
      await expect(repo.update('APPROVAL-123', {}))
        .rejects.toThrow('No valid fields to update');
      
      expect(mockUpdate).not.toHaveBeenCalled();
    });

    it('should update status and teamId correctly', async () => {
      const updatedRaw: PrismaApprovalRequest = {
        ...mockRaw,
        status: 'approved',
        teamId: 'NEW_TEAM_ID',
      };
      mockUpdate.mockResolvedValue(updatedRaw);

      const result = await repo.update('APPROVAL-123', {
        status: 'approved',
        teamId: 'NEW_TEAM_ID',
      });

      expect(mockUpdate).toHaveBeenCalledWith({
        where: { approvalId: 'APPROVAL-123' },
        data: expect.objectContaining({
          status: 'approved',
          teamId: 'NEW_TEAM_ID',
        }),
      });
      expect(result.status).toBe('approved');
      expect(result.teamId).toBe('NEW_TEAM_ID');
    });

    it('should convert undefined optional fields to null when updating', async () => {
      mockUpdate.mockResolvedValue(mockRaw);
      
      await repo.update('APPROVAL-123', {
        managerComment: undefined,
        assignedDept:   undefined,
      });

      const callData = mockUpdate.mock.calls[0][0].data;
      expect(callData.managerComment).toBeNull();
      expect(callData.assignedDept).toBeNull();
    });

    it('should propagate Prisma errors without swallowing them', async () => {
      mockUpdate.mockRejectedValue(new Error('Record not found'));
      await expect(repo.update('APPROVAL-123', { status: 'rejected' }))
        .rejects.toThrow('Record not found');
    });
  });
});