import {validateFeedback,validateRating}  from  '../src/utils/validation';

// src/validation.test.ts

describe('validateFeedback', () => {

  test('should return true for valid feedback', () => {
    expect(validateFeedback('Great app!')).toBe(true);
  });

  test('should return false for empty string', () => {
    expect(validateFeedback('')).toBe(false);
  });

  test('should return false for only spaces', () => {
    expect(validateFeedback('   ')).toBe(false);
  });

  test('should return false for feedback longer than 1000 chars', () => {
    const longText = 'a'.repeat(1001);
    expect(validateFeedback(longText)).toBe(false);
  });

  test('should return true for feedback exactly 1000 chars', () => {
    const text = 'a'.repeat(1000);
    expect(validateFeedback(text)).toBe(true);
  });

});


describe('validateRating', () => {

  test('should return true for valid rating (1-5)', () => {
    expect(validateRating('1')).toBe(true);
    expect(validateRating('3')).toBe(true);
    expect(validateRating('5')).toBe(true);
  });

  test('should return false for number below 1', () => {
    expect(validateRating('0')).toBe(false);
    expect(validateRating('-1')).toBe(false);
  });

  test('should return false for number above 5', () => {
    expect(validateRating('6')).toBe(false);
    expect(validateRating('10')).toBe(false);
  });

  test('should return false for non-numeric input', () => {
    expect(validateRating('abc')).toBe(false);
    expect(validateRating('')).toBe(false);
  });

});