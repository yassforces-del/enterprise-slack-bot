// @ts-check
import prisma from './prisma';
import { Workspace } from '../../domain/types/Workspace';
import { Prisma } from '@prisma/client';
import { IWorkspaceRepository } from '../../domain/ports/IWorkspaceRepository';
import { handlePrismaError } from './prismaErrorHandler';

function toWorkspace(raw: Prisma.WorkspaceGetPayload<Record<string, never>>): Workspace {
  return {
    ...raw,
    teamName: raw.teamName ?? undefined,
  };
}

function toPrismaWorkspace(workspace: Workspace): Prisma.WorkspaceCreateInput {
  return {
    teamId: workspace.teamId,
    teamName: workspace.teamName ?? null,
    botToken: workspace.botToken,
    installedAt: workspace.installedAt,
    updatedAt: workspace.updatedAt,
  };
}

export class WorkspaceRepository implements IWorkspaceRepository {
  async save(workspace: Workspace): Promise<Workspace> {
    try {
      const raw = await prisma.workspace.upsert({
        where: { teamId: workspace.teamId },
        update: {
          teamName: workspace.teamName ?? null,
          botToken: workspace.botToken,
          updatedAt: workspace.updatedAt,
        },
        create: toPrismaWorkspace(workspace),
      });
      return toWorkspace(raw);
    } catch (error) {
      handlePrismaError(error, 'Workspace');
    }
  }

  async findByTeamId(teamId: string): Promise<Workspace | null> {
    try {
      const raw = await prisma.workspace.findUnique({
        where: { teamId },
      });
      return raw ? toWorkspace(raw) : null;
    } catch (error) {
      handlePrismaError(error, 'Workspace');
    }
  }

  async delete(teamId: string): Promise<void> {
    try {
      await prisma.workspace.delete({
        where: { teamId },
      });
    } catch (error) {
      handlePrismaError(error, 'Workspace');
    }
  }
}