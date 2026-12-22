// src/infrastructure/prisma/prismaErrorHandler.ts
import { Prisma } from '@prisma/client';
import logger from '../../utils/logger';

/**
 * Custom error class for structured Prisma error handling in the infrastructure layer.
 */
export class DatabaseError extends Error {
  constructor(
    message: string,
    public readonly code: string,
    public readonly resource: string,
    public readonly meta?: Record<string, unknown>,
    cause?: unknown
  ) {
    super(message, { cause });
    this.name = 'DatabaseError';
  }
}

/**
 * Centralized Prisma error handler.
 * Maps known Prisma database errors into standardized DatabaseError instances and logs them cleanly.
 */
export function handlePrismaError(error: unknown, entityName: string): never {
  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    const metaObj = error.meta;

    switch (error.code) {
      case 'P2002': {
        const modelName = typeof metaObj?.modelName === 'string' ? metaObj.modelName : entityName;
        const rawTarget = metaObj?.target;
        const target = Array.isArray(rawTarget) ? rawTarget.join(', ') : 'field';
        const message = `${modelName} with this (${target}) already exists.`;

        logger.warn(`[Prisma] Unique constraint violation on ${entityName}`, {
          code: error.code,
          target,
          meta: metaObj,
        });

        throw new DatabaseError(message, error.code, entityName, metaObj, error);
      }

      case 'P2025': {
        const modelName = typeof metaObj?.modelName === 'string' ? metaObj.modelName : entityName;
        const message = `${modelName} not found.`;

        logger.warn(`[Prisma] Record not found for ${entityName}`, {
          code: error.code,
          meta: metaObj,
        });

        throw new DatabaseError(message, error.code, entityName, metaObj, error);
      }

      case 'P2003': {
        const fieldName = typeof metaObj?.field_name === 'string' ? metaObj.field_name : '';
        const cleanField = fieldName
          .replace(/(Id_fkey|_fkey|Id|id)$/, '')
          .replace(/^[A-Za-z]+_/, '')
          .trim();
        const relatedEntity = cleanField ? cleanField.charAt(0).toUpperCase() + cleanField.slice(1) : entityName;
        const message = `${relatedEntity} reference not found or relational constraint failed.`;

        logger.warn(`[Prisma] Foreign key constraint failed on ${entityName}`, {
          code: error.code,
          field: fieldName,
          meta: metaObj,
        });

        throw new DatabaseError(message, error.code, entityName, metaObj, error);
      }

      default: {
        const message = `Database operation failed (${error.code}) on ${entityName}.`;

        logger.error(`[Prisma] Unhandled known error code ${error.code} on ${entityName}`, {
          error: error.message,
          meta: metaObj,
        });

        throw new DatabaseError(message, error.code, entityName, metaObj, error);
      }
    }
  }

  // Rethrow standard JS or connection errors
  if (error instanceof Error) {
    logger.error(`[Database Error] Unexpected error on ${entityName}`, { error: error.message });
    throw error;
  }

  logger.error(`[Database Error] Unknown thrown object on ${entityName}`);
  throw new Error(`An unexpected database error occurred on resource ${entityName}`);
}
