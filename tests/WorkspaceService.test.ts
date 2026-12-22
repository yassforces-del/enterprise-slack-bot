import { WorkspaceService } from '../src/domain/services/WorkspaceService';
import { IWorkspaceRepository } from '../src/domain/ports/IWorkspaceRepository';
import { Workspace } from '../src/domain/types/Workspace';

describe('WorkspaceService', () => {
  let service: WorkspaceService;
  let mockRepo: jest.Mocked<IWorkspaceRepository>;

  const sample: Workspace = {
    teamId: 'T999',
    teamName: 'Acme Corp',
    botToken: 'xoxb-secret',
    installedAt: new Date('2026-01-01'),
    updatedAt: new Date('2026-01-01'),
  };

  beforeEach(() => {
    mockRepo = {
      save: jest.fn(),
      findByTeamId: jest.fn(),
      delete: jest.fn(),
    };
    service = new WorkspaceService(mockRepo);
  });

  test('registerWorkspace updates timestamp and saves', async () => {
    mockRepo.save.mockResolvedValue(sample);
    const res = await service.registerWorkspace(sample);
    expect(mockRepo.save).toHaveBeenCalledWith(
      expect.objectContaining({ teamId: 'T999', updatedAt: expect.any(Date) })
    );
    expect(res).toEqual(sample);
  });

  test('getWorkspaceByTeamId throws if teamId is empty', async () => {
    await expect(service.getWorkspaceByTeamId('')).rejects.toThrow(
      'Team ID is required to find a workspace'
    );
  });

  test('getWorkspaceByTeamId returns workspace from repo', async () => {
    mockRepo.findByTeamId.mockResolvedValue(sample);
    const res = await service.getWorkspaceByTeamId('T999');
    expect(mockRepo.findByTeamId).toHaveBeenCalledWith('T999');
    expect(res).toEqual(sample);
  });

  test('removeWorkspace throws if teamId is empty', async () => {
    await expect(service.removeWorkspace('')).rejects.toThrow(
      'Team ID is required to delete a workspace'
    );
  });

  test('removeWorkspace deletes workspace via repo', async () => {
    mockRepo.delete.mockResolvedValue(undefined);
    await service.removeWorkspace('T999');
    expect(mockRepo.delete).toHaveBeenCalledWith('T999');
  });
});
