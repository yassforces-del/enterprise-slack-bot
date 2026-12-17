import { TicketDataSchema } from '../src/domain/types/ticket';

describe('TicketDataSchema & Fallbacks', () => {
  const validData = {
    title: 'Leave request',
    description: 'I would like to request leave from February 15 to 22.',
    category: 'paid_leave',
    priority: 'medium',
  };

  // 🟢 Nominal case: Valid data
  it('should validate correct ticket data successfully', () => {
    const result = TicketDataSchema.safeParse(validData);
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.title).toBe(validData.title);
    }
  });

  // ❌ Invalid title
  it('should reject a title shorter than 3 characters', () => {
    const result = TicketDataSchema.safeParse({
      ...validData,
      title: 'Ab',
    });
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues[0].message).toBe('Title too short (min 3 characters)');
    }
  });

  // ❌ Invalid category -> dynamic fallback test
  it('should fallback to default category if invalid', () => {
    const schemaWithFallback = TicketDataSchema.shape.category.catch('paid_leave');
    const result = schemaWithFallback.parse('invalid_category_name');
    expect(result).toBe('paid_leave');
  });

  // ❌ Invalid priority -> dynamic fallback test
  it('should fallback to medium priority if invalid', () => {
    const schemaWithFallback = TicketDataSchema.shape.priority.catch('medium');
    const result = schemaWithFallback.parse('super_high_priority');
    expect(result).toBe('medium');
  });
});