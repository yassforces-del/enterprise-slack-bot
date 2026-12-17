// @ts-check
import { IWorkspaceRepository } from '../../domain/ports/IWorkspaceRepository';
import { Workspace } from '../../domain/types/Workspace';

export class WorkspaceService {
  constructor(private readonly workspaceRepository: IWorkspaceRepository) {}

  /**
   * Enregistre ou met à jour un workspace (généralement appelé lors de l'installation du bot Slack)
   */
  async registerWorkspace(workspace: Workspace): Promise<Workspace> {
    const workspaceData: Workspace = {
      ...workspace,
      updatedAt: new Date(),
    };

    return await this.workspaceRepository.save(workspaceData);
  }

  /**
   * Récupère un workspace à partir de son teamId Slack
   */
  async getWorkspaceByTeamId(teamId: string): Promise<Workspace | null> {
    if (!teamId) {
      throw new Error('Team ID is required to find a workspace');
    }

    return await this.workspaceRepository.findByTeamId(teamId);
  }

  /**
   * Supprime un workspace (lors de la désinstallation du bot)
   */
  async removeWorkspace(teamId: string): Promise<void> {
    if (!teamId) {
      throw new Error('Team ID is required to delete a workspace');
    }

    await this.workspaceRepository.delete(teamId);
  }
}