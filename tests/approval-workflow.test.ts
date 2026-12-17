// tests/approval-workflow.test.ts
import { ApprovalWorkflow } from '../src/domain/services/approval-workflow';  
import { IApprovalRepository } from '../src/domain/ports/IApprovalRepository';
import { ApprovalRequest } from '../src/domain/types/approval';
import { TicketWizardData } from '../src/domain/types/ticket';


describe('ApprovalWorkflow', () => {
  let workflow: ApprovalWorkflow;
  let mockRepo: jest.Mocked<IApprovalRepository>;
  const TEST_TEAM_ID = 'T_TEST_TEAM';

  // Fixed timestamp to anchor time across evaluations and prevent timing instabilities
  const fixedDate = new Date('2026-01-01T00:00:00.000Z');

  beforeEach(() => {
    // Structural strict mock definition complying with port specifications
    mockRepo = {
      save: jest.fn(),
      findById: jest.fn(),
      update: jest.fn(),
      findAll: jest.fn(),
    };

    workflow = new ApprovalWorkflow(mockRepo);
    jest.clearAllMocks();
  });

  const mockTicketData: TicketWizardData = { 
    title: 'Test Ticket', 
    description: 'Desc',
    category: 'remote_work', 
    priority: 'low'           
  };
  
  const userId = 'user1';
  const managerId = 'manager1';
  const wrongManagerId = 'unauthorized_manager';

  describe('requestApproval', () => {
    it('should create a pending approval request and save it to the repository with teamId', async () => {
      const generatedId = 'clh5x8k9v0000xyz';
      
      mockRepo.save.mockResolvedValue({
        approvalId: generatedId,
        teamId: TEST_TEAM_ID,
        ticketData: mockTicketData,
        status: 'pending',
        requestedBy: userId,
        assignedToManager: managerId,
        createdAt: fixedDate,
      });

      const approvalId = await workflow.requestApproval(mockTicketData, userId, managerId, TEST_TEAM_ID);

      // Verify the explicit string returned by the underlying dynamic module import
      expect(approvalId).toBe(generatedId);
      
      // Strict argument inspection validating the repository state save request
      expect(mockRepo.save).toHaveBeenCalledWith(expect.objectContaining({
        approvalId: '', 
        teamId: TEST_TEAM_ID,
        ticketData: mockTicketData,
        status: 'pending',
        requestedBy: userId,
        assignedToManager: managerId,
        createdAt: expect.any(Date),
      }));
    });
  });

  describe('approve', () => {
    it('should approve a pending request and forward optional department and comment information', async () => {
      const existingRequest: ApprovalRequest = {
        approvalId: '123',
        teamId: TEST_TEAM_ID,
        ticketData: mockTicketData,
        status: 'pending',
        requestedBy: userId,
        assignedToManager: managerId,
        createdAt: fixedDate,
      };

      mockRepo.findById.mockResolvedValue(existingRequest);
      mockRepo.update.mockResolvedValue({ 
        ...existingRequest, 
        status: 'approved', 
        approvedBy: managerId,
        assignedDept: 'IT',
        managerComment: 'Approved by management',
        validatedAt: fixedDate
      });

      const result = await workflow.approve('123', managerId, 'IT', 'Approved by management');

      expect(result.status).toBe('approved');
      expect(result.approvedBy).toBe(managerId);
      expect(result.assignedDept).toBe('IT');
      expect(result.managerComment).toBe('Approved by management');
      expect(mockRepo.update).toHaveBeenCalledWith('123', expect.objectContaining({ 
        status: 'approved',
        approvedBy: managerId,
        assignedDept: 'IT',
        managerComment: 'Approved by management',
        validatedAt: expect.any(Date)
      }));
    });

    it('should throw an error if the approval request is not found', async () => {
      mockRepo.findById.mockResolvedValue(null);
      await expect(workflow.approve('999', managerId)).rejects.toThrow('Request not found');
    });

    it('should throw an error if the manager trying to approve is not the assigned one', async () => {
      const existingRequest: ApprovalRequest = {
        approvalId: '123',
        teamId: TEST_TEAM_ID,
        ticketData: mockTicketData,
        status: 'pending',
        requestedBy: userId,
        assignedToManager: managerId,
        createdAt: fixedDate,
      };
      mockRepo.findById.mockResolvedValue(existingRequest);

      await expect(workflow.approve('123', wrongManagerId))
        .rejects.toThrow('Unauthorized action for this manager');
    });

    it('should throw an error if the request has already been approved', async () => {
      const existingRequest: ApprovalRequest = {
        approvalId: '123',
        teamId: TEST_TEAM_ID,
        ticketData: mockTicketData,
        status: 'approved', 
        requestedBy: userId,
        assignedToManager: managerId,
        createdAt: fixedDate,
      };
      mockRepo.findById.mockResolvedValue(existingRequest);

      await expect(workflow.approve('123', managerId)).rejects.toThrow('Request already processed: approved');
    });
  });

  describe('reject', () => {
    it('should reject a pending request along with an optional reason', async () => {
      const existingRequest: ApprovalRequest = {
        approvalId: '123',
        teamId: TEST_TEAM_ID,
        ticketData: mockTicketData,
        status: 'pending',
        requestedBy: userId,
        assignedToManager: managerId,
        createdAt: fixedDate,
      };

      mockRepo.findById.mockResolvedValue(existingRequest);
      mockRepo.update.mockResolvedValue({ 
        ...existingRequest, 
        status: 'rejected', 
        rejectedBy: managerId,
        rejectionReason: 'Missing documentation',
        validatedAt: fixedDate
      });

      const result = await workflow.reject('123', managerId, 'Missing documentation');

      expect(result.status).toBe('rejected');
      expect(result.rejectionReason).toBe('Missing documentation');
      expect(mockRepo.update).toHaveBeenCalledWith('123', expect.objectContaining({ 
        status: 'rejected',
        rejectedBy: managerId,
        rejectionReason: 'Missing documentation',
        validatedAt: expect.any(Date)
      }));
    });

    it('should throw an error if the manager trying to reject is unauthorized', async () => {
      const existingRequest: ApprovalRequest = {
        approvalId: '123',
        teamId: TEST_TEAM_ID,
        ticketData: mockTicketData,
        status: 'pending',
        requestedBy: userId,
        assignedToManager: managerId,
        createdAt: fixedDate,
      };
      mockRepo.findById.mockResolvedValue(existingRequest);

      await expect(workflow.reject('123', wrongManagerId, 'Invalid manager context'))
        .rejects.toThrow('Unauthorized action for this manager');
    });

    it('should throw an error if trying to reject a request that is already rejected', async () => {
      const existingRequest: ApprovalRequest = {
        approvalId: '123',
        teamId: TEST_TEAM_ID,
        ticketData: mockTicketData,
        status: 'rejected', 
        requestedBy: userId,
        assignedToManager: managerId,
        createdAt: fixedDate,
      };
      mockRepo.findById.mockResolvedValue(existingRequest);

      await expect(workflow.reject('123', managerId, 'Secondary evaluation')).rejects.toThrow('Request already processed: rejected');
    });
  });

  describe('getRequest', () => {
    it('should return the underlying approval data structure if matching entity exists', async () => {
      const existingRequest: ApprovalRequest = {
        approvalId: '123',
        teamId: TEST_TEAM_ID,
        ticketData: mockTicketData,
        status: 'pending',
        requestedBy: userId,
        assignedToManager: managerId,
        createdAt: fixedDate,
      };
      mockRepo.findById.mockResolvedValue(existingRequest);

      const result = await workflow.getRequest('123');
      expect(result).toEqual(existingRequest);
    });

    it('should return undefined if repository layer queries resolve to null', async () => {
      mockRepo.findById.mockResolvedValue(null);
      const result = await workflow.getRequest('999');
      expect(result).toBeUndefined();
    });
  });
});