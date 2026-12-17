import type { Ticket } from '../domain/types/ticket';

export function labelStatus(status: Ticket['status']): string {
  switch (status) {
    case 'open':
      return 'Open';
    case 'in_progress':
      return 'In Progress';
    case 'closed':
      return 'Closed';
    case 'resolved':
      return 'Resolved';
    default: {
      const _exhaustive: never = status;
      
      throw new Error(`Unsupported ticket status: ${String(_exhaustive)}`);
      
    }
  } // A compile-time safety net 
}

export function labelPriority(priority: Ticket['priority']): string {
  switch (priority) {
    case 'low':
      return 'Low';
    case 'medium':
      return 'Medium';
    case 'high':
      return 'High';
    default: {
      const _exhaustive: never = priority;
      
      // ✅ Reading the _exhaustive variable in the error keeps the linter happy
      throw new Error(`Unsupported priority: ${String(_exhaustive)}`);
    }
  }
}