import { prisma } from './prisma';
import {
  IKnowledgeRepository,
  KnowledgeSearchResult,
} from '../../domain/ports/IKnowledgeRepository';
import { randomUUID } from 'crypto';

interface RawKnowledgeRow {
  id: string;
  title: string;
  content: string;
  similarity: number;
}

export class KnowledgeRepository implements IKnowledgeRepository {
  async saveChunk(params: {
    teamId: string;
    title: string;
    content: string;
    embedding: number[];
  }): Promise<void> {
    const id = randomUUID();
    const vectorLiteral = `[${params.embedding.join(',')}]`;

    await prisma.$executeRaw`
      INSERT INTO "KnowledgeChunk" ("id", "teamId", "title", "content", "embedding", "createdAt")
      VALUES (${id}, ${params.teamId}, ${params.title}, ${params.content}, ${vectorLiteral}::vector, NOW())
    `;
  }

  async searchSimilar(
    teamId: string,
    queryEmbedding: number[],
    limit: number = 3
  ): Promise<KnowledgeSearchResult[]> {
    const vectorLiteral = `[${queryEmbedding.join(',')}]`;

    const rows = await prisma.$queryRaw<RawKnowledgeRow[]>`
      SELECT
        "id",
        "title",
        "content",
        1 - ("embedding" <=> ${vectorLiteral}::vector) AS "similarity"
      FROM "KnowledgeChunk"
      WHERE "teamId" = ${teamId}
        AND "embedding" IS NOT NULL
      ORDER BY "embedding" <=> ${vectorLiteral}::vector ASC
      LIMIT ${limit}
    `;

    return rows.map((row) => ({
      id: row.id,
      title: row.title,
      content: row.content,
      similarity: Number(row.similarity),
    }));
  }
}
