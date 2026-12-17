import { ApprovalRequest } from '../types/approval';

export interface IApprovalRepository {
  save(approval: ApprovalRequest): Promise<ApprovalRequest>;
  findById(approvalId: string): Promise<ApprovalRequest | null>;
  findAll(): Promise<ApprovalRequest[]>;
  update(approvalId: string, data: Partial<ApprovalRequest>): Promise<ApprovalRequest>;
}
