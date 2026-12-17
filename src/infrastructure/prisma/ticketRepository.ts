// src/infrastructure/prisma/TicketRepository.ts
import prisma from './prisma';
import { Ticket, TicketDataSchema } from '../../domain/types/ticket';
import { Prisma } from '@prisma/client';
import { ITicketRepository } from '../../domain/ports/ITicketRepository';
import { handlePrismaError } from './prismaErrorHandler';

function toTicket(raw: Prisma.TicketGetPayload<Record<string, never>>): Ticket {
  return {
    ...raw,
    category: TicketDataSchema.shape.category.parse(raw.category),
    assignedTo: raw.assignedTo ?? undefined,
    approvedBy: raw.approvedBy ?? undefined,
    managerComment: raw.managerComment ?? undefined,
  };
}

function toPrismaTicket(ticket: Ticket, teamId: string): Prisma.TicketCreateInput {
  return {
    teamId, // 👈 Linking the ticket to the tenant
    title: ticket.title,
    description: ticket.description,
    category: ticket.category,
    priority: ticket.priority,
    assignedTo: ticket.assignedTo ?? null,
    approvedBy: ticket.approvedBy ?? null,
    createdBy: ticket.createdBy,
    managerComment: ticket.managerComment ?? null,
  };
}

function toPrismaPartialTicket(data: Partial<Ticket>): Prisma.TicketUpdateInput {
  const result: Prisma.TicketUpdateInput = {};

  if ('title' in data) result.title = TicketDataSchema.shape.title.parse(data.title);
  if ('description' in data) result.description = TicketDataSchema.shape.description.parse(data.description);
  if ('category' in data) {
    result.category = TicketDataSchema.shape.category.parse(data.category);
  }
  if ('priority' in data) result.priority = TicketDataSchema.shape.priority.parse(data.priority);
  if ('assignedTo' in data) result.assignedTo = data.assignedTo ?? null;
  
  return result;
}

export class TicketRepository implements ITicketRepository {

  async save(ticket: Ticket, teamId: string): Promise<Ticket> {
    try {
      const raw = await prisma.ticket.create({ data: toPrismaTicket(ticket, teamId) });
      return toTicket(raw);
    } catch (error) {
      handlePrismaError(error, 'Ticket');
    }
  }

  async findById(id: string, teamId: string): Promise<Ticket | null> {
    try {
      // 👈 Using findFirst to ensure that the ID actually belongs to the correct teamId
      const raw = await prisma.ticket.findFirst({ where: { id, teamId } });
      return raw ? toTicket(raw) : null;
    } catch (error) {
      handlePrismaError(error, 'Ticket');
    }
  }

  async findAll(teamId: string, limit: number = 20, page: number = 1): Promise<Ticket[]> {
    try {
      const safeLimit = Math.min(Math.max(1, limit), 100);
      const safePage = Math.max(1, page);
      const raws = await prisma.ticket.findMany({
        where: { teamId }, // 👈 Tenant-based filtering
        take: safeLimit,
        skip: (safePage - 1) * safeLimit,
        orderBy: { createdAt: 'desc' },
      });
      return raws.map(toTicket);
    } catch (error) {
      handlePrismaError(error, 'Ticket');
    }
  }

  async update(id: string, data: Partial<Ticket>, teamId: string): Promise<Ticket> {
    try {
      const updateData = toPrismaPartialTicket(data);
      if (Object.keys(updateData).length === 0) throw new Error('No valid fields to update');
      
      // 👈 Security: Verify that the ticket belongs to the tenant before modifying it
      const existing = await prisma.ticket.findFirst({ where: { id, teamId } });
      if (!existing) {
        throw new Error(`Ticket with id ${id} not found for this tenant`);
      }

      const raw = await prisma.ticket.update({ where: { id }, data: updateData });
      return toTicket(raw);
    } catch (error) {
      handlePrismaError(error, 'Ticket');
    }
  }

  async countAssignedTickets(userId: string, teamId: string): Promise<number> {
    try {
      return await prisma.ticket.count({
        where: { assignedTo: userId, teamId } // 👈 Isolation for accounting
      });
    } catch (error) {
      handlePrismaError(error, 'Ticket');
    }
  }

  async countTicketsByStatus(teamId: string): Promise<Record<string, number>> {
    try {
      const groups = await prisma.ticket.groupBy({
        by: ['status'],
        where: { teamId }, // 👈 Isolation for dashboard agregation 
        _count: { status: true }
      });

      return groups.reduce((acc, curr) => {
        acc[String(curr.status)] = Number(curr._count.status);
        return acc;
      }, {} as Record<string, number>);
    } catch (error) {
      handlePrismaError(error, 'Ticket');
    }
  }
}