// tests/slackInstallationStore.test.ts
import { slackInstallationStore } from '../src/infrastructure/slack/slackInstallationStore';
import { workspaceService } from '../src/config/container';
import logger from '../src/utils/logger';
import type { Installation, InstallationQuery } from '@slack/bolt';

// ==========================================
// MOCKS SETUP
// ==========================================

jest.mock('../src/config/container', () => ({
  workspaceService: {
    registerWorkspace: jest.fn(),
    getWorkspaceByTeamId: jest.fn(),
    removeWorkspace: jest.fn(),
  },
}));

jest.mock('../src/utils/logger', () => ({
  __esModule: true,
  default: {
    info: jest.fn(),
    warn: jest.fn(),
    error: jest.fn(),
  },
}));

const mockWorkspaceService = jest.mocked(workspaceService);
const mockLogger = jest.mocked(logger);

describe('slackInstallationStore', () => {
  const TEST_TEAM_ID = 'T_TEST_TEAM';
  const TEST_BOT_TOKEN = 'xoxb-test-token';
  const TEST_TEAM_NAME = 'Test Workspace';

  beforeEach(() => {
    jest.clearAllMocks();
  });

  // ==========================================
  // STORE INSTALLATION
  // ==========================================

  describe('storeInstallation', () => {
    test('should register workspace and log info when teamId and botToken are present', async () => {
      const mockInstallation: Installation = {
        team: { id: TEST_TEAM_ID, name: TEST_TEAM_NAME },
        bot: { token: TEST_BOT_TOKEN, scopes: [], userId: '', id: '' },
      } as unknown as Installation;

      mockWorkspaceService.registerWorkspace.mockResolvedValue(undefined as never);

      await slackInstallationStore.storeInstallation(mockInstallation);

      expect(mockWorkspaceService.registerWorkspace).toHaveBeenCalledWith(
        expect.objectContaining({
          teamId: TEST_TEAM_ID,
          teamName: TEST_TEAM_NAME,
          botToken: TEST_BOT_TOKEN,
          installedAt: expect.any(Date),
          updatedAt: expect.any(Date),
        })
      );
      expect(mockLogger.info).toHaveBeenCalledWith(
        `✅ Workspace ${TEST_TEAM_ID} saved/updated in database.`
      );
    });

    test('should use enterprise name if available, fallback to team name', async () => {
      const mockInstallation: Installation = {
        enterprise: { id: 'E_TEST', name: 'Enterprise Workspace' },
        team: { id: TEST_TEAM_ID, name: TEST_TEAM_NAME },
        bot: { token: TEST_BOT_TOKEN, scopes: [], userId: '', id: '' },
      } as unknown as Installation;

      mockWorkspaceService.registerWorkspace.mockResolvedValue(undefined as never);

      await slackInstallationStore.storeInstallation(mockInstallation);

      expect(mockWorkspaceService.registerWorkspace).toHaveBeenCalledWith(
        expect.objectContaining({
          teamName: 'Enterprise Workspace',
        })
      );
    });

    test('should throw error if teamId or botToken is missing', async () => {
      const invalidInstallation: Installation = {
        team: { id: TEST_TEAM_ID },
        // missing bot token
      } as unknown as Installation;

      await expect(slackInstallationStore.storeInstallation(invalidInstallation)).rejects.toThrow(
        'Team ID and Bot Token are required to store installation'
      );

      expect(mockWorkspaceService.registerWorkspace).not.toHaveBeenCalled();
      expect(mockLogger.info).not.toHaveBeenCalled();
    });
  });

  // ==========================================
  // FETCH INSTALLATION
  // ==========================================

  describe('fetchInstallation', () => {
    test('should throw error if teamId is missing in query', async () => {
      const query = {} as InstallationQuery<boolean>;

      await expect(slackInstallationStore.fetchInstallation(query)).rejects.toThrow(
        'Team ID is required to fetch installation'
      );
      expect(mockWorkspaceService.getWorkspaceByTeamId).not.toHaveBeenCalled();
    });

    test('should throw error if workspace is not found in database', async () => {
      const query = { teamId: TEST_TEAM_ID } as InstallationQuery<boolean>;
      mockWorkspaceService.getWorkspaceByTeamId.mockResolvedValue(null);

      await expect(slackInstallationStore.fetchInstallation(query)).rejects.toThrow(
        `❌ Workspace not found in database for teamId: ${TEST_TEAM_ID}`
      );
    });

    test('should successfully fetch and return mapped Installation object when workspace exists', async () => {
      const query = { teamId: TEST_TEAM_ID } as InstallationQuery<boolean>;
      const mockWorkspace = {
        teamId: TEST_TEAM_ID,
        botToken: TEST_BOT_TOKEN,
        teamName: TEST_TEAM_NAME,
      };

      mockWorkspaceService.getWorkspaceByTeamId.mockResolvedValue(mockWorkspace as any);

      const result = await slackInstallationStore.fetchInstallation(query);

      expect(mockWorkspaceService.getWorkspaceByTeamId).toHaveBeenCalledWith(TEST_TEAM_ID);
      expect(result).toEqual({
        team: { id: TEST_TEAM_ID },
        bot: {
          token: TEST_BOT_TOKEN,
          userId: '',
          scopes: [],
          id: '',
        },
      });
    });
  });

  // ==========================================
  // DELETE INSTALLATION
  // ==========================================

  describe('deleteInstallation', () => {
    test('should remove workspace and log info when teamId is provided', async () => {
      const query = { teamId: TEST_TEAM_ID } as InstallationQuery<boolean>;
      mockWorkspaceService.removeWorkspace.mockResolvedValue(undefined);

      if (slackInstallationStore.deleteInstallation) {
        await slackInstallationStore.deleteInstallation(query);
      }

      expect(mockWorkspaceService.removeWorkspace).toHaveBeenCalledWith(TEST_TEAM_ID);
      expect(mockLogger.info).toHaveBeenCalledWith(`🗑️ Workspace ${TEST_TEAM_ID} deleted.`);
    });

    test('should throw error if teamId is not provided in query', async () => {
      const query = {} as InstallationQuery<boolean>;

      if (slackInstallationStore.deleteInstallation) {
        await expect(slackInstallationStore.deleteInstallation(query)).rejects.toThrow(
          'Team ID is required to delete installation'
        );
      }
      expect(mockWorkspaceService.removeWorkspace).not.toHaveBeenCalled();
    });
  });
});
