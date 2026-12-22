import { InstallationStore, Installation, InstallationQuery } from '@slack/bolt';
import { workspaceService } from '../../config/container';
import logger from '../../utils/logger';

export const slackInstallationStore: InstallationStore = {
  storeInstallation: async (installation: Installation): Promise<void> => {
    const teamId = installation.team?.id;
    const botToken = installation.bot?.token;
    const teamName = installation.enterprise?.name || installation.team?.name;

    if (!teamId || !botToken) {
      throw new Error('Team ID and Bot Token are required to store installation');
    }

    await workspaceService.registerWorkspace({
      teamId,
      teamName: teamName || 'Workspace',
      botToken,
      installedAt: new Date(),
      updatedAt: new Date(),
    });
    logger.info(`✅ Workspace ${teamId} saved/updated in database.`);
  },

  fetchInstallation: async (installQuery: InstallationQuery<boolean>): Promise<Installation> => {
    const query = installQuery as { teamId?: string };
    const teamId = query.teamId;

    if (!teamId) {
      throw new Error('Team ID is required to fetch installation');
    }

    const workspace = await workspaceService.getWorkspaceByTeamId(teamId);
    if (!workspace) {
      throw new Error(`❌ Workspace not found in database for teamId: ${teamId}`);
    }

    return {
      team: { id: workspace.teamId },
      bot: {
        token: workspace.botToken,
        userId: '',
        scopes: [],
        id: '',
      },
    } as unknown as Installation;
  },

  deleteInstallation: async (installQuery: InstallationQuery<boolean>): Promise<void> => {
    const query = installQuery as { teamId?: string };
    const teamId = query.teamId;

    if (!teamId) {
      throw new Error('Team ID is required to delete installation');
    }

    await workspaceService.removeWorkspace(teamId);
    logger.info(`🗑️ Workspace ${teamId} deleted.`);
  },
};
