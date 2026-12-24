import { RagService } from '../src/domain/services/ragService';
import { IKnowledgeRepository } from '../src/domain/ports/IKnowledgeRepository';
import { IAiProvider } from '../src/domain/ports/IAiProvider';

describe('RagService', () => {
  let mockRepo: jest.Mocked<IKnowledgeRepository>;
  let mockAi: jest.Mocked<IAiProvider>;
  let ragService: RagService;

  beforeEach(() => {
    mockRepo = {
      saveChunk: jest.fn().mockResolvedValue(undefined),
      searchSimilar: jest.fn(),
    };
    mockAi = {
      embedText: jest.fn().mockResolvedValue([0.1, 0.2, 0.3]),
      generateAnswer: jest.fn().mockResolvedValue('Remote work is allowed 3 days a week.'),
    };
    ragService = new RagService(mockRepo, mockAi);
  });

  describe('ingestDocument', () => {
    it('should return 0 and do nothing when content is empty or whitespace', async () => {
      const count = await ragService.ingestDocument({
        teamId: 'T123',
        title: 'Empty Doc',
        content: '   ',
      });

      expect(count).toBe(0);
      expect(mockAi.embedText).not.toHaveBeenCalled();
      expect(mockRepo.saveChunk).not.toHaveBeenCalled();
    });

    it('should split long content into chunks of 800 chars and save each with teamId', async () => {
      const longContent = 'A'.repeat(1700); // 3 chunks: 800 + 800 + 100

      const count = await ragService.ingestDocument({
        teamId: 'T123',
        title: 'Long Policy',
        content: longContent,
      });

      expect(count).toBe(3);
      expect(mockAi.embedText).toHaveBeenCalledTimes(3);
      expect(mockRepo.saveChunk).toHaveBeenCalledTimes(3);
      expect(mockRepo.saveChunk).toHaveBeenCalledWith({
        teamId: 'T123',
        title: 'Long Policy',
        content: expect.any(String),
        embedding: [0.1, 0.2, 0.3],
      });
    });
  });

  describe('askQuestion', () => {
    it('should return a fallback message when no matching documents are found for the team', async () => {
      mockRepo.searchSimilar.mockResolvedValue([]);

      const answer = await ragService.askQuestion('T123', 'What is the policy?');

      expect(mockAi.embedText).toHaveBeenCalledWith('What is the policy?');
      expect(mockRepo.searchSimilar).toHaveBeenCalledWith('T123', [0.1, 0.2, 0.3], 3);
      expect(answer).toContain('No documents found');
      expect(mockAi.generateAnswer).not.toHaveBeenCalled();
    });

    it('should build a grounded prompt from matched chunks and return AI answer', async () => {
      mockRepo.searchSimilar.mockResolvedValue([
        { id: '1', title: 'Remote Policy', content: '3 days per week', similarity: 0.92 },
      ]);

      const answer = await ragService.askQuestion('T123', 'How many remote days?');

      expect(answer).toBe('Remote work is allowed 3 days a week.');
      expect(mockAi.generateAnswer).toHaveBeenCalledWith(
        expect.stringContaining('[Source 1: Remote Policy]\n3 days per week')
      );
      expect(mockAi.generateAnswer).toHaveBeenCalledWith(
        expect.stringContaining('How many remote days?')
      );
    });
  });
});
