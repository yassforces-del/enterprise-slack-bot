// tests/prismaErrorHandler.test.ts
import { Prisma } from '@prisma/client';
import { handlePrismaError, DatabaseError } from '../src/infrastructure/prisma/prismaErrorHandler';

describe('Prisma Error Handler', () => {
  const entity = 'Ticket';

  it('should handle P2002 (Unique constraint violation) using entityName fallback', () => {
    const prismaError = new Prisma.PrismaClientKnownRequestError(
      'Unique constraint failed',
      { code: 'P2002', clientVersion: '5.0.0', meta: { target: ['title'] } }
    );

    expect(() => handlePrismaError(prismaError, entity)).toThrow(DatabaseError);
    try {
      handlePrismaError(prismaError, entity);
    } catch (error) {
      const err = error as DatabaseError;
      expect(err.code).toBe('P2002');
      expect(err.message).toContain('Ticket with this (title) already exists');
    }
  });

  it('should handle P2002 using meta.modelName when provided', () => {
    const prismaError = new Prisma.PrismaClientKnownRequestError(
      'Unique constraint failed',
      { code: 'P2002', clientVersion: '5.0.0', meta: { modelName: 'Workspace', target: ['teamId'] } }
    );

    try {
      handlePrismaError(prismaError, entity);
    } catch (error) {
      const err = error as DatabaseError;
      expect(err.code).toBe('P2002');
      expect(err.resource).toBe('Ticket');
      expect(err.message).toContain('Workspace with this (teamId) already exists');
    }
  });

  it('should handle P2025 (Record not found)', () => {
    const prismaError = new Prisma.PrismaClientKnownRequestError(
      'Record to update not found',
      { code: 'P2025', clientVersion: '5.0.0', meta: { modelName: 'Ticket' } }
    );

    expect(() => handlePrismaError(prismaError, entity)).toThrow(DatabaseError);
    try {
      handlePrismaError(prismaError, entity);
    } catch (error) {
      const err = error as DatabaseError;
      expect(err.code).toBe('P2025');
      expect(err.message).toContain('Ticket not found');
    }
  });

  it('should handle P2003 (Foreign key constraint failed)', () => {
    const prismaError = new Prisma.PrismaClientKnownRequestError(
      'Foreign key constraint failed',
      { code: 'P2003', clientVersion: '5.0.0', meta: { field_name: 'workspaceId_fkey' } }
    );

    expect(() => handlePrismaError(prismaError, entity)).toThrow(DatabaseError);
    try {
      handlePrismaError(prismaError, entity);
    } catch (error) {
      const err = error as DatabaseError;
      expect(err.code).toBe('P2003');
      expect(err.message).toContain('Workspace reference not found');
    }
  });

  it('should handle P2003 with table-prefixed foreign key name (e.g. Ticket_workspaceId_fkey)', () => {
    const prismaError = new Prisma.PrismaClientKnownRequestError(
      'Foreign key constraint failed',
      { code: 'P2003', clientVersion: '5.0.0', meta: { field_name: 'Ticket_workspaceId_fkey' } }
    );

    try {
      handlePrismaError(prismaError, entity);
    } catch (error) {
      const err = error as DatabaseError;
      expect(err.code).toBe('P2003');
      expect(err.message).toContain('Workspace reference not found');
    }
  });

  it('should handle default/unknown Prisma known request errors', () => {
    const prismaError = new Prisma.PrismaClientKnownRequestError(
      'Some other error',
      { code: 'P9999', clientVersion: '5.0.0' }
    );

    expect(() => handlePrismaError(prismaError, entity)).toThrow(DatabaseError);
    try {
      handlePrismaError(prismaError, entity);
    } catch (error) {
      const err = error as DatabaseError;
      expect(err.code).toBe('P9999');
      expect(err.message).toContain('Database operation failed (P9999)');
    }
  });

  it('should rethrow standard Error instances', () => {
    const standardError = new Error('Standard network or runtime error');

    expect(() => handlePrismaError(standardError, entity)).toThrow('Standard network or runtime error');
  });

  it('should wrap unknown thrown objects into a standard Error', () => {
    const strangeObject = 'Just a string thrown as an error';

    expect(() => handlePrismaError(strangeObject, entity)).toThrow(
      'An unexpected database error occurred on resource Ticket'
    );
  });
});
