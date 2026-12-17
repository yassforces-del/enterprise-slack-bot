/**
 * @fileoverview Workflow service handling ticket approval requests, approvals, and rejections.
 */

import { IApprovalRepository } from '../ports/IApprovalRepository';
import { ApprovalRequest } from '../types/approval';
import { TicketWizardData } from '../types/ticket';

export class ApprovalWorkflow {
  private repo: IApprovalRepository;

  constructor(repo: IApprovalRepository) {
    this.repo = repo; // Constructor injection for testability
  }

  /**
   * Creates and saves a new approval request for a ticket within a specific tenant.
   */
  async requestApproval(ticketData: TicketWizardData, userId: string, managerId: string, teamId: string): Promise<string> {
    // Dynamic import: uuid ships as pure ESM; static import breaks under Jest's CommonJS environment.

    const request: ApprovalRequest = {
      approvalId: '',
      teamId, // 👈 Tenant identifier for multi-tenancy support
      ticketData,
      status: 'pending',
      requestedBy: userId,
      assignedToManager: managerId,
      createdAt: new Date(),
    };

    const savedRequest = await this.repo.save(request);
    return savedRequest.approvalId;
  }

  /**
   * Fetches a request and enforces the shared guard clauses used by both
   * approve() and reject(): must exist, caller must be the assigned manager,
   * and it must still be pending. Factored out to avoid duplicating these
   * checks in both methods.
   */
  private async getPendingRequestForManager(
    approvalId: string,
    managerId: string
  ): Promise<ApprovalRequest> {
    const request = await this.repo.findById(approvalId);
    if (!request) throw new Error('Request not found');

    // Security check: only the manager originally assigned can act on this request
    if (request.assignedToManager !== managerId) {
      throw new Error('Unauthorized action for this manager');
    }

    // Prevent re-processing a request that's already been resolved
    if (request.status !== 'pending') {
      throw new Error(`Request already processed: ${request.status}`);
    }

    return request;
  }

  async approve(
    approvalId: string,
    managerId: string,
    assignedDept?: string,
    managerComment?: string
  ): Promise<ApprovalRequest> {
    await this.getPendingRequestForManager(approvalId, managerId);

    return this.repo.update(approvalId, {
      status: 'approved',
      approvedBy: managerId,
      validatedAt: new Date(),
      assignedDept,
      managerComment,
    });
  }

  async reject(approvalId: string, managerId: string, reason?: string): Promise<ApprovalRequest> {
    await this.getPendingRequestForManager(approvalId, managerId);

    return this.repo.update(approvalId, {
      status: 'rejected',
      rejectedBy: managerId,
      rejectionReason: reason,
      validatedAt: new Date(),
    });
  }

  async getRequest(approvalId: string): Promise<ApprovalRequest | undefined> {
    // Convert Prisma's null (not found) into undefined to match the service contract
    return (await this.repo.findById(approvalId)) ?? undefined;
  }
}