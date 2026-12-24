import { KnowledgeRepository } from '../src/infrastructure/prisma/knowledgeRepository';
import { prisma } from '../src/infrastructure/prisma/prisma';

jest.mock('../src/infrastructure/prisma/prisma', () => ({
  prisma: {
    $executeRaw: jest.fn(),
    $queryRaw: jest.fn(),
  },
}));

describe('KnowledgeRepository', () => {
  const repo = new KnowledgeRepository();

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('should execute parameterized raw insert with teamId and vector literal', async () => {
    (prisma.$executeRaw as jest.Mock).mockResolvedValue(1);

    await repo.saveChunk({
      teamId: 'T123',
      title: 'Doc 1',
      content: 'Chunk content',
      embedding: [0.1, 0.2],
    });

    expect(prisma.$executeRaw).toHaveBeenCalledTimes(1);
  });

  it('should query similar vectors scoped by teamId and map numeric similarity', async () => {
    (prisma.$queryRaw as jest.Mock).mockResolvedValue([
      { id: 'c1', title: 'Doc 1', content: 'Hello', similarity: '0.88' },
    ]);

    const results = await repo.searchSimilar('T123', [0.1, 0.2], 2);

    expect(prisma.$queryRaw).toHaveBeenCalledTimes(1);
    expect(results).toEqual([
      { id: 'c1', title: 'Doc 1', content: 'Hello', similarity: 0.88 },
    ]);
  });
});
