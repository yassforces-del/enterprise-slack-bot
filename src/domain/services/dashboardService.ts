// src/domain/services/dashboardService.ts
import { ITicketRepository } from '../ports/ITicketRepository';
import { Ticket } from '../types/ticket';

export interface DashboardData {
  totalTickets: number;
  statusCounts: Record<string, number>;
  recentTickets: Ticket[];
}

export class DashboardService {
  constructor(private readonly ticketRepository: ITicketRepository) {}

  async getDashboardData(teamId: string): Promise<DashboardData> {
    const statusCounts = await this.ticketRepository.countTicketsByStatus(teamId);
    const recentTickets = await this.ticketRepository.findAll(teamId, 5, 1);

    const totalTickets = Object.values(statusCounts).reduce((acc, val) => acc + val, 0);

    return {
      totalTickets,
      statusCounts,
      recentTickets,
    };
  }
}