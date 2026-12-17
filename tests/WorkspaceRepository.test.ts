// @ts-check
import { WorkspaceRepository } from '../src/infrastructure/prisma/WorkspaceRepository';
import prisma from '../src/infrastructure/prisma/prisma';
import { Workspace } from '../src/domain/types/Workspace';
import { Workspace as PrismaWorkspace } from '@prisma/client';

jest.mock('../src/infrastructure/prisma/prisma', () => ({
  __esModule: true,
  default: {
    workspace: {
      upsert:     jest.fn(),
      findUnique: jest.fn(),
      delete:     jest.fn(),
    },
  },
}));

// 2. Safe retrieval of strongly-typed Jest mock signatures
const workspaceMock = jest.mocked(prisma.workspace);

const installedAt = new Date('2026-01-01T00:00:00.000Z');
const staticUpdatedAt = new Date('2026-11-09T00:00:00.000Z');

const mockWorkspace: Workspace = {
  teamId: 'team-123',
  teamName: 'L\'équipe de choc',
  botToken: 'xoxb-token',
  installedAt,
  updatedAt: staticUpdatedAt,
};

const mockRaw: PrismaWorkspace = {
  teamId: 'team-123',
  teamName: 'L\'équipe de choc',
  botToken: 'xoxb-token',
  installedAt,
  updatedAt: staticUpdatedAt,
};

describe('WorkspaceRepository', () => {
  let repo: WorkspaceRepository;

  beforeEach(() => {
    repo = new WorkspaceRepository();
    jest.clearAllMocks();
  });

  // ── save ──────────────────────────────────────────────────────────────────

  describe('save', () => {
    it('should call prisma.upsert with converted data (undefined → null) and an injected Date', async () => {
      workspaceMock.upsert.mockResolvedValue(mockRaw);
      
      const workspaceWithUndefined = { ...mockWorkspace, teamName: undefined };
      await repo.save(workspaceWithUndefined);
      
      expect(workspaceMock.upsert).toHaveBeenCalledTimes(1);
      
      const callArgs = workspaceMock.upsert.mock.calls[0][0];
      expect(callArgs.where.teamId).toBe('team-123');
      expect(callArgs.update.teamName).toBeNull();
      // Anti-Flaky Test Pattern: Asserts that the property is a valid Date object without risking a few-millisecond delta crash
      expect(callArgs.update.updatedAt).toBeInstanceOf(Date); // This ensures that the updatedAt field is a Date object, which is crucial for database operations.
      expect(callArgs.create.teamName).toBeNull();
      expect(callArgs.create.updatedAt).toBeInstanceOf(Date);// This ensures that the updatedAt field is a Date object, which is crucial for database operations.
    });

    it('should return mapped workspace with null converted to undefined', async () => {
      const rawWithNull: PrismaWorkspace = { ...mockRaw, teamName: null };
      workspaceMock.upsert.mockResolvedValue(rawWithNull);

      const result = await repo.save(mockWorkspace);

      expect(result.teamId).toBe('team-123');
      expect(result.teamName).toBeUndefined();
    });

    it('should preserve teamName when it is set', async () => {
      workspaceMock.upsert.mockResolvedValue(mockRaw);

      const result = await repo.save(mockWorkspace);

      expect(result.teamName).toBe('L\'équipe de choc');
    });

    it('should propagate Prisma errors without swallowing them', async () => {
      workspaceMock.upsert.mockRejectedValue(new Error('Database connection failed'));
      await expect(repo.save(mockWorkspace)).rejects.toThrow('Database connection failed');
    });
  });

  // ── findByTeamId ──────────────────────────────────────────────────────────

  describe('findByTeamId', () => {
    it('should return mapped workspace if found', async () => {
      workspaceMock.findUnique.mockResolvedValue(mockRaw);
      
      const result = await repo.findByTeamId('team-123');

      expect(workspaceMock.findUnique).toHaveBeenCalledWith({ where: { teamId: 'team-123' } });
      expect(result).not.toBeNull();
      expect(result?.teamId).toBe('team-123');
      expect(result?.teamName).toBe('L\'équipe de choc');
    });

    it('should return null if workspace does not exist', async () => {
      workspaceMock.findUnique.mockResolvedValue(null);

      const result = await repo.findByTeamId('nonexistent');

      expect(result).toBeNull();
    });

    it('should convert null teamName to undefined', async () => {
      const rawWithNull: PrismaWorkspace = { ...mockRaw, teamName: null };
      workspaceMock.findUnique.mockResolvedValue(rawWithNull);

      const result = await repo.findByTeamId('team-123');

      expect(result?.teamName).toBeUndefined();
    });

    it('should propagate Prisma errors without swallowing them', async () => {
      workspaceMock.findUnique.mockRejectedValue(new Error('Database error'));
      await expect(repo.findByTeamId('team-123')).rejects.toThrow('Database error');
    });
  });

  // ── delete ────────────────────────────────────────────────────────────────

  describe('delete', () => {
    it('should call prisma.delete with the correct teamId', async () => {
      workspaceMock.delete.mockResolvedValue(mockRaw);

      await repo.delete('team-123');

      expect(workspaceMock.delete).toHaveBeenCalledWith({ where: { teamId: 'team-123' } });
    });

    it('should propagate Prisma errors without swallowing them', async () => {
      workspaceMock.delete.mockRejectedValue(new Error('Delete target not found'));
      await expect(repo.delete('team-123')).rejects.toThrow('Delete target not found');
    });
  });
});