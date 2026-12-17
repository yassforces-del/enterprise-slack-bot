// tests/dashboardService.test.ts
import { DashboardService } from '../src/domain/services/dashboardService';
import { ITicketRepository } from '../src/domain/ports/ITicketRepository';
import { Ticket } from '../src/domain/types/ticket';

describe('DashboardService', () => {
  let dashboardService: DashboardService;
  let mockRepository: jest.Mocked<ITicketRepository>;
  const TEST_TEAM_ID = 'T_TEST_TEAM';
  const FIXED_TEST_DATE = new Date('2026-01-01T00:00:00.000Z');

  beforeEach(() => {
    // Complete mock of the repository based on the ITicketRepository port
    mockRepository = {
      save: jest.fn(),
      findById: jest.fn(),
      findAll: jest.fn(),
      update: jest.fn(),
      countAssignedTickets: jest.fn(),
      countTicketsByStatus: jest.fn(),
    };

    dashboardService = new DashboardService(mockRepository);
  });

  test('should aggregate ticket counts, calculate total, and fetch recent tickets with tenant isolation', async () => {
    // 1. Simulate repository responses with the teamId
    mockRepository.countTicketsByStatus.mockResolvedValue({ open: 3, closed: 2 });
    
    const mockTicket: Ticket = {
      id: 'TICKET-1',
      teamId: TEST_TEAM_ID,
      title: 'Test Ticket',
      description: 'Description',
      category: 'bug',
      priority: 'high',
      status: 'open',
      createdBy: 'user1',
      createdAt: FIXED_TEST_DATE,
    };

    mockRepository.findAll.mockResolvedValue([mockTicket]);

    // 2. Call the service method
    const result = await dashboardService.getDashboardData(TEST_TEAM_ID);

    // 3. Assertions on the expected result
    expect(result.totalTickets).toBe(5); // 3 open + 2 closed
    expect(result.statusCounts).toEqual({ open: 3, closed: 2 });
    expect(result.recentTickets).toHaveLength(1);
    expect(result.recentTickets[0]).toEqual(mockTicket);

    // 4. Verify that the repository was queried with the strict teamId
    expect(mockRepository.countTicketsByStatus).toHaveBeenCalledTimes(1);
    expect(mockRepository.countTicketsByStatus).toHaveBeenCalledWith(TEST_TEAM_ID);
    
    expect(mockRepository.findAll).toHaveBeenCalledTimes(1);
    expect(mockRepository.findAll).toHaveBeenCalledWith(TEST_TEAM_ID, 5, 1);
  });

  test('should handle empty ticket data gracefully', async () => {
    mockRepository.countTicketsByStatus.mockResolvedValue({});
    mockRepository.findAll.mockResolvedValue([]);

    const result = await dashboardService.getDashboardData(TEST_TEAM_ID);

    expect(result.totalTickets).toBe(0);
    expect(result.statusCounts).toEqual({});
    expect(result.recentTickets).toEqual([]);

    expect(mockRepository.countTicketsByStatus).toHaveBeenCalledWith(TEST_TEAM_ID);
    expect(mockRepository.findAll).toHaveBeenCalledWith(TEST_TEAM_ID, 5, 1);
  });
});