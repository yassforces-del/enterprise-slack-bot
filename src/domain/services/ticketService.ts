import logger from '../../utils/logger';
import { Ticket, TicketWizardData } from '../types/ticket';
import { ITicketRepository } from '../ports/ITicketRepository';

export function getMaxTicketsPerUser() {
  return parseInt(process.env.MAX_TICKETS_PER_USER || '5', 10);
}

const MAX_TICKETS_PER_USER = getMaxTicketsPerUser();  

type TicketCreateInput = TicketWizardData & {
  teamId: string; // 👈 Tenant identifier required for multi-tenancy
  assignedTo?: string;
  createdBy: string;
  approvedBy?: string;
  managerComment?: string;
  status?: Ticket['status'];    
};  

type TicketCreatedLog = {
  ticketId: string;
  teamId: string;
  title: string;
  priority: Ticket['priority'];
  category: Ticket['category'];
  assignedTo?: string;
  createdBy: string;
  duration: number;
};

export class TicketService {
  private repo: ITicketRepository;

  constructor(repo: ITicketRepository) {
    this.repo = repo; // Repository dependency injection to facilitate unit testing
  }

  async create(data: TicketCreateInput): Promise<Ticket> { 
    const ticket: Ticket = {
      id: '', // Left blank; the repository and the Prisma model handle CUID generation automatically
      teamId: data.teamId,
      title: data.title,
      description: data.description,
      category: data.category,
      priority: data.priority,
      assignedTo: data.assignedTo,
      createdBy: data.createdBy,
      approvedBy: data.approvedBy,
      status: data.status ?? 'open',
      createdAt: new Date(),
      managerComment: data.managerComment,
    };
    
    // Persists the record and returns the clean domain entity containing the definitive database ID
    return this.repo.save(ticket, data.teamId);
  }

  async createTicket(data: TicketWizardData, userId: string, teamId: string): Promise<Ticket> {
    return this.create({
      ...data,
      teamId,
      createdBy: userId,
      status: 'open',
    });
  }

  async getTicket(id: string, teamId: string): Promise<Ticket | null> {
    return this.repo.findById(id, teamId);
  }

  async listTickets(teamId: string, limit: number = 20, page: number = 1): Promise<Ticket[]> {
    return this.repo.findAll(teamId, limit, page);
  }

  async getStatisticsByStatus(teamId: string): Promise<Record<string, number>> {
    return this.repo.countTicketsByStatus(teamId);
  }

  async getTicketCountForUser(userId: string | undefined, teamId: string): Promise<number> {
    if (!userId) return 0;
    return this.repo.countAssignedTickets(userId, teamId);
  }

  async canAssignTicketToUser(userId: string, teamId: string): Promise<boolean> {
    const count = await this.getTicketCountForUser(userId, teamId);
    return count < MAX_TICKETS_PER_USER;
  }

  async assignTicketToUser(ticketId: string, userId: string, teamId: string): Promise<boolean> {
    const ticket = await this.getTicket(ticketId, teamId);

    if (!ticket) {
      logger.warn('Ticket not found', { ticketId, teamId });
      return false;
    }

    const count = await this.getTicketCountForUser(userId, teamId);
    if (count >= MAX_TICKETS_PER_USER) {
      logger.warn('User has reached the limit of assigned tickets', {
        userId,
        teamId,
        currentCount: count,
        maxLimit: MAX_TICKETS_PER_USER,
      });
      
      return false;
    }

    await this.repo.update(ticketId, { assignedTo: userId }, teamId);
    logger.info('Assigning ticket to user', { ticketId, userId, teamId, count });
    return true;
  }

  async updateTicket(id: string, data: Partial<Ticket>, teamId: string): Promise<Ticket> {
    const ticket = await this.repo.findById(id, teamId);

    if (!ticket) {
      logger.warn('Ticket not found', { ticketId: id, teamId });
      throw new Error('Ticket not found');
    }

    if (ticket.status !== 'open') {
      logger.warn('Attempted to modify an already processed ticket', {
        ticketId: id,
        teamId,
        status: ticket.status,
      });
      throw new Error('Ticket already processed');
    }

    return this.repo.update(id, data, teamId);
  }

  static logTicketCreated(ticket: Ticket, duration: number): void {
    const logData: TicketCreatedLog = { 
      ticketId: ticket.id,
      teamId: ticket.teamId,
      title: ticket.title,
      priority: ticket.priority,
      category: ticket.category,
      assignedTo: ticket.assignedTo,
      createdBy: ticket.createdBy,
      duration,
    };
    logger.info('Ticket created', logData);
  }
}