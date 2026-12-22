import { IWorkspaceRepository } from '../../domain/ports/IWorkspaceRepository';
import { Workspace } from '../../domain/types/Workspace';

export class WorkspaceService {
  constructor(private readonly workspaceRepository: IWorkspaceRepository) {}

  /**
   * Registers or updates a workspace (typically called during Slack bot installation)
   */
  async registerWorkspace(workspace: Workspace): Promise<Workspace> {
    const workspaceData: Workspace = {
      ...workspace,
      updatedAt: new Date(),
    };

    return await this.workspaceRepository.save(workspaceData);
  }

  /**
   * Retrieves a workspace by its Slack teamId
   */
  async getWorkspaceByTeamId(teamId: string): Promise<Workspace | null> {
    if (!teamId) {
      throw new Error('Team ID is required to find a workspace');
    }

    return await this.workspaceRepository.findByTeamId(teamId);
  }

  /**
   * Deletes a workspace (called when the bot is uninstalled)
   */
  async removeWorkspace(teamId: string): Promise<void> {
    if (!teamId) {
      throw new Error('Team ID is required to delete a workspace');
    }

    await this.workspaceRepository.delete(teamId);
  }
}
