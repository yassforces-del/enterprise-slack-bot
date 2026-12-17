import { z } from 'zod';

/**
 * List of all valid categories
 */
const validCategories = [
  // HR
  'paid_leave',
  'sick_leave',
  'parental_leave',
  'training',
  'hr_document',
  'remote_work',
  // IT
  'bug',
  'access_request',
  'feature_request',
  'hardware_request',
  // Support
  'customer_question',
  'customer_complaint',
  // Admin
  'procurement',
  'facilities',
] as const; // as const so z.enum can infer exact types in strict mode

/**
 * Complete Zod schema for ticket data validation
 * (type of data from the ticket creation wizard, before approval)
 *
 * IMPORTANT: no .catch() here. A .catch() would silently mask
 * invalid values instead of rejecting them, defeating schema validation.
 */
export const TicketDataSchema = z.object({
  title: z.string().min(3, 'Title too short (min 3 characters)').max(100, 'Title too long (max 100 characters)'),
  description: z.string().min(10, 'Description too short (min 10 characters)').max(2000, 'Description too long (max 2000 characters)'),
  category: z.enum(validCategories, {
    message: 'Invalid category, please choose an option from the list',
  }),
  priority: z.enum(['low', 'medium', 'high'], {
    message: 'Invalid priority, please choose an option from the list',
  }),
});

/**
 * Derived sub-schemas to validate each wizard step
 * independently without duplicating rules.
 */
export const Step1Schema = TicketDataSchema.pick({ title: true, description: true });
export const Step2Schema = TicketDataSchema.pick({ category: true, priority: true });

export type TicketWizardData = z.infer<typeof TicketDataSchema>;

/**
 * Type for an approval request
 */
export interface ApprovalRequest {
  id: string;
  teamId: string; // 👈 Tenant identifier for multi-tenancy
  ticketData: TicketWizardData;
  requesterId: string;
  managerId: string;
  status: 'pending' | 'approved' | 'rejected';
  createdAt: Date;
  resolvedAt?: Date;
  assignedDept?: string;
  managerComment?: string;
}

/**
 * Type for a created ticket
 */
export interface Ticket extends TicketWizardData {
  id: string;
  teamId: string; // 👈 Tenant identifier for multi-tenancy
  assignedTo?: string;
  createdBy: string;
  approvedBy?: string;
  status: 'open' | 'in_progress' | 'closed' | 'resolved';
  createdAt: Date;
  managerComment?: string;
}