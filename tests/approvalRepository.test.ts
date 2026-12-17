// tests/approvalRepository.test.ts
import { ApprovalRepository } from '../src/infrastructure/prisma/approvalRepository';
import prisma from '../src/infrastructure/prisma/prisma';
import { ApprovalRequest } from '../src/domain/types/approval';
import { ApprovalRequest as PrismaApprovalRequest } from '@prisma/client';
import { handlePrismaError } from '../src/infrastructure/prisma/prismaErrorHandler';

// 1. Mock du Singleton Prisma pour ApprovalRequest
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

// 2. Mock du gestionnaire d'erreurs Prisma
jest.mock('../src/infrastructure/prisma/prismaErrorHandler', () => ({
  handlePrismaError: jest.fn((error) => {
    throw error;
  }),
}));

const mockCreate     = jest.mocked(prisma.approvalRequest.create);
const mockFindUnique = jest.mocked(prisma.approvalRequest.findUnique);
const mockFindMany   = jest.mocked(prisma.approvalRequest.findMany);
const mockUpdate     = jest.mocked(prisma.approvalRequest.update);

const createdAt = new Date('2024-01-01T00:00:00.000Z');
const TEST_TEAM_ID = 'T_TEST_TEAM';

const mockTicketDataObject = {
  title: 'Test Ticket',
  description: 'Description test',
  category: 'bug' as const,
  priority: 'high' as const,
};

const mockApproval: ApprovalRequest = {
  approvalId:          'APP-123',
  teamId:              TEST_TEAM_ID,
  ticketData:          mockTicketDataObject,
  status:              'pending',
  requestedBy:         'user_1',
  assignedToManager:   'manager_1',
  createdAt,
  managerComment:      undefined,
  assignedDept:        undefined,
  resolvedBy:          undefined,
  approvedBy:          undefined,
  rejectedBy:          undefined,
  rejectionReason:     undefined,
  validatedAt:         undefined,
};

const mockRaw: PrismaApprovalRequest = {
  approvalId:          'APP-123',
  teamId:              TEST_TEAM_ID,
  ticketData:          JSON.stringify(mockTicketDataObject),
  status:              'pending',
  requestedBy:         'user_1',
  assignedToManager:   'manager_1',
  createdAt,
  managerComment:      null,
  assignedDept:        null,
  resolvedBy:          null,
  approvedBy:          null,
  rejectedBy:          null,
  rejectionReason:     null,
  validatedAt:         null,
};

describe('ApprovalRepository', () => {
  let repo: ApprovalRepository;

  beforeEach(() => {
    repo = new ApprovalRepository();
    jest.clearAllMocks();
  });

  describe('save', () => {
    it('should call prisma.create with stringified ticketData and converted nulls', async () => {
      mockCreate.mockResolvedValue(mockRaw);
      await repo.save(mockApproval);
      
      expect(mockCreate).toHaveBeenCalledTimes(1);
      const callData = mockCreate.mock.calls[0][0].data;
      
      expect(callData.teamId).toBe(TEST_TEAM_ID);
      expect(callData.ticketData).toBe(JSON.stringify(mockTicketDataObject));
      expect(callData.managerComment).toBeNull();
      expect(callData.validatedAt).toBeNull();
    });

    it('should return mapped approval request with parsed ticketData', async () => {
      mockCreate.mockResolvedValue(mockRaw);
      const result = await repo.save(mockApproval);
      
      expect(result.approvalId).toBe('APP-123');
      expect(result.teamId).toBe(TEST_TEAM_ID);
      expect(result.ticketData).toEqual(mockTicketDataObject);
      expect(result.managerComment).toBeUndefined();
    });

    it('should propagate Prisma errors and call handlePrismaError', async () => {
      const dbError = new Error('Database connection failed');
      mockCreate.mockRejectedValue(dbError);
      
      await expect(repo.save(mockApproval)).rejects.toThrow('Database connection failed');
      expect(handlePrismaError).toHaveBeenCalledWith(dbError, 'ApprovalRequest');
    });
  });

  describe('findById', () => {
    it('should return mapped approval request if found', async () => {
      mockFindUnique.mockResolvedValue(mockRaw);
      const result = await repo.findById('APP-123');
      
      expect(mockFindUnique).toHaveBeenCalledWith({ where: { approvalId: 'APP-123' } });
      expect(result).not.toBeNull();
      expect(result?.approvalId).toBe('APP-123');
    });

    it('should return null if approval request does not exist', async () => {
      mockFindUnique.mockResolvedValue(null);
      const result = await repo.findById('nonexistent');
      
      expect(result).toBeNull();
    });

    it('should propagate Prisma errors and call handlePrismaError', async () => {
      const dbError = new Error('Database error');
      mockFindUnique.mockRejectedValue(dbError);
      
      await expect(repo.findById('APP-123')).rejects.toThrow('Database error');
      expect(handlePrismaError).toHaveBeenCalledWith(dbError, 'ApprovalRequest');
    });
  });

  describe('findAll', () => {
    it('should return all mapped approval requests', async () => {
      mockFindMany.mockResolvedValue([mockRaw, mockRaw]);
      const result = await repo.findAll();
      
      expect(result).toHaveLength(2);
      expect(result[0].approvalId).toBe('APP-123');
    });

    it('should propagate Prisma errors and call handlePrismaError', async () => {
      const dbError = new Error('Database timeout');
      mockFindMany.mockRejectedValue(dbError);
      
      await expect(repo.findAll()).rejects.toThrow('Database timeout');
      expect(handlePrismaError).toHaveBeenCalledWith(dbError, 'ApprovalRequest');
    });
  });

  describe('update', () => {
    it('should throw error if no valid fields provided', async () => {
      await expect(repo.update('APP-123', {}))
        .rejects.toThrow('No valid fields to update');
      
      expect(mockUpdate).not.toHaveBeenCalled();
    });

    it('should update status and stringify validated ticketData correctly', async () => {
      mockUpdate.mockResolvedValue({ ...mockRaw, status: 'approved' });
      
      const result = await repo.update('APP-123', {
        status: 'approved',
        ticketData: mockTicketDataObject,
      });

      expect(mockUpdate).toHaveBeenCalledWith({
        where: { approvalId: 'APP-123' },
        data: {
          status: 'approved',
          ticketData: JSON.stringify(mockTicketDataObject),
        },
      });
      expect(result.status).toBe('approved');
    });

    it('should propagate Prisma errors and call handlePrismaError', async () => {
      const dbError = new Error('Record not found');
      mockUpdate.mockRejectedValue(dbError);
      
      await expect(repo.update('APP-123', { status: 'approved' }))
        .rejects.toThrow('Record not found');
      expect(handlePrismaError).toHaveBeenCalledWith(dbError, 'ApprovalRequest');
    });
  });
});