

// src/types/approval.ts

import { TicketWizardData } from './ticket';

export interface ApprovalRequest {
  approvalId: string;
  teamId: string; // 👈 Tenant identifier for multi-tenancy
  ticketData: TicketWizardData;
  status: 'pending' | 'approved' | 'rejected';
  requestedBy: string;
  assignedToManager: string;
  createdAt: Date;
  managerComment?: string;
  assignedDept?: string;
  resolvedBy?: string;
  approvedBy?: string;
  rejectedBy?: string;
  rejectionReason?: string;
  validatedAt?: Date;
}
//