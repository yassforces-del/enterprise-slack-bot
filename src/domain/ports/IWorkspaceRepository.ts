// src/domain/ports/IWorkspaceRepository.ts
// @ts-check
import { Workspace } from '../types/Workspace';

export interface IWorkspaceRepository {
  save(workspace: Workspace): Promise<Workspace>;
  findByTeamId(teamId: string): Promise<Workspace | null>;
  delete(teamId: string): Promise<void>;
}