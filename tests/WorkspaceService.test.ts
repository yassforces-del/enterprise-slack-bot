// tests/WorkspaceRepository.test.ts
import { WorkspaceRepository } from '../src/infrastructure/prisma/WorkspaceRepository';
import prisma from '../src/infrastructure/prisma/prisma';
import { Workspace } from '../src/domain/types/Workspace';
import { Workspace as PrismaWorkspace } from '@prisma/client';
import { handlePrismaError } from '../src/infrastructure/prisma/prismaErrorHandler';

// 1. Mock du Singleton Prisma pour Workspace
jest.mock('../src/infrastructure/prisma/prisma', () => ({
  __esModule: true,
  default: {
    workspace: {
      upsert:     jest.fn(),
      findUnique: jest.fn(),
      delete:     jest.fn(),
    }
  }
}));

// 2. Mock du gestionnaire d'erreurs Prisma
jest.mock('../src/infrastructure/prisma/prismaErrorHandler', () => ({
  handlePrismaError: jest.fn((error) => {
    throw error;
  }),
}));

const mockUpsert     = jest.mocked(prisma.workspace.upsert);
const mockFindUnique = jest.mocked(prisma.workspace.findUnique);
const mockDelete     = jest.mocked(prisma.workspace.delete);

const installedAt = new Date('2024-01-01T00:00:00.000Z');
const updatedAt = new Date('2024-01-02T00:00:00.000Z');
const TEST_TEAM_ID = 'T_TEST_TEAM';

const mockWorkspace: Workspace = {
  teamId:      TEST_TEAM_ID,
  teamName:    'Test Team',
  botToken:    'xoxb-token-123',
  installedAt,
  updatedAt,
};

const mockRaw: PrismaWorkspace = {
  teamId:      TEST_TEAM_ID,
  teamName:    'Test Team',
  botToken:    'xoxb-token-123',
  installedAt,
  updatedAt,
};

describe('WorkspaceRepository', () => {
  let repo: WorkspaceRepository;

  beforeEach(() => {
    repo = new WorkspaceRepository();
    jest.clearAllMocks();
  });

  // ── save (upsert) ─────────────────────────────────────────────────────────

  describe('save', () => {
    it('should call prisma.workspace.upsert with correct parameters and map result', async () => {
      mockUpsert.mockResolvedValue(mockRaw);
      
      const result = await repo.save(mockWorkspace);

      expect(mockUpsert).toHaveBeenCalledTimes(1);
      expect(mockUpsert).toHaveBeenCalledWith({
        where: { teamId: TEST_TEAM_ID },
        update: {
          teamName: 'Test Team',
          botToken: 'xoxb-token-123',
          updatedAt,
        },
        create: {
          teamId: TEST_TEAM_ID,
          teamName: 'Test Team',
          botToken: 'xoxb-token-123',
          installedAt,
          updatedAt,
        },
      });
      expect(result).toEqual(mockWorkspace);
    });

    it('should convert null teamName to undefined in domain entity', async () => {
      const rawWithNullName: PrismaWorkspace = {
        ...mockRaw,
        teamName: null,
      };
      mockUpsert.mockResolvedValue(rawWithNullName);

      const result = await repo.save(mockWorkspace);

      expect(result.teamName).toBeUndefined();
    });

    it('should propagate Prisma errors and call handlePrismaError', async () => {
      const dbError = new Error('Database connection failed');
      mockUpsert.mockRejectedValue(dbError);

      await expect(repo.save(mockWorkspace)).rejects.toThrow('Database connection failed');
      expect(handlePrismaError).toHaveBeenCalledWith(dbError, 'Workspace');
    });
  });

  // ── findByTeamId ──────────────────────────────────────────────────────────

  describe('findByTeamId', () => {
    it('should return mapped workspace if found', async () => {
      mockFindUnique.mockResolvedValue(mockRaw);

      const result = await repo.findByTeamId(TEST_TEAM_ID);

      expect(mockFindUnique).toHaveBeenCalledWith({ where: { teamId: TEST_TEAM_ID } });
      expect(result).toEqual(mockWorkspace);
    });

    it('should return null if workspace does not exist', async () => {
      mockFindUnique.mockResolvedValue(null);

      const result = await repo.findByTeamId('nonexistent');

      expect(result).toBeNull();
    });

    it('should propagate Prisma errors and call handlePrismaError', async () => {
      const dbError = new Error('Database timeout');
      mockFindUnique.mockRejectedValue(dbError);

      await expect(repo.findByTeamId(TEST_TEAM_ID)).rejects.toThrow('Database timeout');
      expect(handlePrismaError).toHaveBeenCalledWith(dbError, 'Workspace');
    });
  });

  // ── delete ────────────────────────────────────────────────────────────────

  describe('delete', () => {
    it('should call prisma.workspace.delete with teamId', async () => {
      mockDelete.mockResolvedValue(mockRaw);

      await repo.delete(TEST_TEAM_ID);

      expect(mockDelete).toHaveBeenCalledWith({ where: { teamId: TEST_TEAM_ID } });
    });

    it('should propagate Prisma errors and call handlePrismaError', async () => {
      const dbError = new Error('Record not found');
      mockDelete.mockRejectedValue(dbError);

      await expect(repo.delete(TEST_TEAM_ID)).rejects.toThrow('Record not found');
      expect(handlePrismaError).toHaveBeenCalledWith(dbError, 'Workspace');
    });
  });
});