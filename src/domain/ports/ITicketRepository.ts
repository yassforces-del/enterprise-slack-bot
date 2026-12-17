// src/domain/ports/ITicketRepository.ts
import { Ticket } from '../types/ticket';

export interface ITicketRepository {
  save(ticket: Ticket, teamId: string): Promise<Ticket>;
  findById(id: string, teamId: string): Promise<Ticket | null>;
  findAll(teamId: string, limit?: number, page?: number): Promise<Ticket[]>;
  update(id: string, data: Partial<Ticket>, teamId: string): Promise<Ticket>;
  countAssignedTickets(userId: string, teamId: string): Promise<number>;
  countTicketsByStatus(teamId: string): Promise<Record<string, number>>;
}