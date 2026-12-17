// src/infrastructure/prisma/approvalRepository.ts
import prisma from './prisma';
import { ApprovalRequest } from '../../domain/types/approval';
import { TicketDataSchema } from '../../domain/types/ticket';
import { Prisma } from '@prisma/client';
import { IApprovalRepository } from '../../domain/ports/IApprovalRepository';
import { handlePrismaError } from './prismaErrorHandler';

/**
 * Maps a raw database record from Prisma into a clean domain entity structure.
 * Converts database null values into domain undefined properties.
 */
function toApproval(raw: Prisma.ApprovalRequestGetPayload<Record<string, never>>): ApprovalRequest {
  return {
    approvalId:        raw.approvalId,
    teamId:            String(raw.teamId), // 👈 Explicitly cast/convert to string to satisfy linter & type checks
    ticketData:        TicketDataSchema.parse(JSON.parse(raw.ticketData)),
    status:            raw.status, 
    requestedBy:       raw.requestedBy,
    assignedToManager: raw.assignedToManager,
    createdAt:         raw.createdAt,
    managerComment:    raw.managerComment    ?? undefined,
    assignedDept:      raw.assignedDept      ?? undefined,
    resolvedBy:        raw.resolvedBy        ?? undefined,
    approvedBy:        raw.approvedBy        ?? undefined,
    rejectedBy:        raw.rejectedBy        ?? undefined,
    rejectionReason:   raw.rejectionReason   ?? undefined,
    validatedAt:       raw.validatedAt       ?? undefined,
  };
}

/**
 * Maps a complete domain entity into a database-compatible Prisma record format.
 * Keeps defaults management clean while preserving domain control over IDs and Status.
 */
function toPrismaApproval(approval: ApprovalRequest): Prisma.ApprovalRequestCreateInput {
  return {
    approvalId:        approval.approvalId || undefined, // Allows auto-generation if blank, or explicit ID
    teamId:            approval.teamId,                    // 👈 Include tenant identifier for multi-tenancy
    ticketData:        JSON.stringify(approval.ticketData),
    status:            approval.status,                    // Kept to allow explicit states during creation
    requestedBy:       approval.requestedBy,
    assignedToManager: approval.assignedToManager,
    validatedAt:       approval.validatedAt       ?? null,
    resolvedBy:        approval.resolvedBy        ?? null,
    assignedDept:      approval.assignedDept      ?? null,
    managerComment:    approval.managerComment    ?? null,
    approvedBy:        approval.approvedBy        ?? null,
    rejectedBy:        approval.rejectedBy        ?? null,
    rejectionReason:   approval.rejectionReason   ?? null,
  };
}

/**
 * Maps a partial domain entity mutation into a strict Prisma update input payload.
 */
function toPrismaPartialApproval(data: Partial<ApprovalRequest>): Prisma.ApprovalRequestUpdateInput {
  const result: Prisma.ApprovalRequestUpdateInput = {};

  if ('status' in data && data.status !== undefined) {
    result.status = data.status;
  }
  
  if ('ticketData' in data && data.ticketData !== undefined) {
    const validatedData = TicketDataSchema.parse(data.ticketData);
    result.ticketData = JSON.stringify(validatedData);
  }
  
  if ('teamId' in data && data.teamId !== undefined) {
    result.teamId = data.teamId; // 👈 Allow updating teamId if provided
  }

  if ('assignedToManager' in data) result.assignedToManager = data.assignedToManager;
  if ('validatedAt' in data) result.validatedAt = data.validatedAt;
  if ('resolvedBy' in data) result.resolvedBy = data.resolvedBy;
  
  if ('assignedDept' in data) result.assignedDept = data.assignedDept ?? null;
  if ('managerComment' in data) result.managerComment = data.managerComment ?? null;
  if ('approvedBy' in data) result.approvedBy = data.approvedBy ?? null;
  if ('rejectedBy' in data) result.rejectedBy = data.rejectedBy ?? null;
  if ('rejectionReason' in data) result.rejectionReason = data.rejectionReason ?? null;

  return result;
}


export class ApprovalRepository implements IApprovalRepository {
  constructor() {}

  async save(approval: ApprovalRequest): Promise<ApprovalRequest> {
    try {
      const raw = await prisma.approvalRequest.create({ data: toPrismaApproval(approval) });
      return toApproval(raw);
    } catch (error) {
      handlePrismaError(error, 'ApprovalRequest');
    }
  }

  async findById(approvalId: string): Promise<ApprovalRequest | null> {
    try {
      const raw = await prisma.approvalRequest.findUnique({ where: { approvalId } });
      return raw ? toApproval(raw) : null;
    } catch (error) {
      handlePrismaError(error, 'ApprovalRequest');
    }
  }

  async findAll(): Promise<ApprovalRequest[]> {
    try {
      const raws = await prisma.approvalRequest.findMany();
      return raws.map(toApproval);
    } catch (error) {
      handlePrismaError(error, 'ApprovalRequest');
    }
  }

  async update(approvalId: string, data: Partial<ApprovalRequest>): Promise<ApprovalRequest> {
    try {
      if (Object.keys(data).length === 0) throw new Error('No valid fields to update');
      
      const updateData = toPrismaPartialApproval(data);
      const raw = await prisma.approvalRequest.update({ where: { approvalId }, data: updateData });
      return toApproval(raw);
    } catch (error) {
      handlePrismaError(error, 'ApprovalRequest');
    }
  }
}