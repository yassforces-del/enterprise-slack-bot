import { labelStatus, labelPriority } from '../src/utils/ticketStatus';
import type { Ticket } from '../src/domain/types/ticket';

describe('labelStatus', () => {

  it('should return label for open status', () => {
    expect(labelStatus('open')).toBe('Open');
  });

  it('should return label for in_progress status', () => {
    expect(labelStatus('in_progress')).toBe('In Progress');
  });

  it('should return label for closed status', () => {
    expect(labelStatus('closed')).toBe('Closed');
  });

  it('should return label for resolved status', () => {
    expect(labelStatus('resolved')).toBe('Resolved');
  });

  it('should throw an error for unknown status — exhaustive check', () => {
    expect(() => labelStatus('invalid' as unknown as Ticket['status'])).toThrow('Unsupported ticket status: invalid');
  });

});

describe('labelPriority', () => {

  it('should return label for low priority', () => {
    expect(labelPriority('low')).toBe('Low');
  });

  it('should return label for medium priority', () => {
    expect(labelPriority('medium')).toBe('Medium');
  });

  it('should return label for high priority', () => {
    expect(labelPriority('high')).toBe('High');
  });

  it('should throw an error for unknown priority — exhaustive check', () => {
    expect(() => labelPriority('invalid' as never)).toThrow('Unsupported priority: invalid');
  });

});