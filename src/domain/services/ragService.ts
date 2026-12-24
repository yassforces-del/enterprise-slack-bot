import { IKnowledgeRepository } from '../ports/IKnowledgeRepository';
import { IAiProvider } from '../ports/IAiProvider';
import logger from '../../utils/logger';

export class RagService {
  constructor(
    private readonly knowledgeRepo: IKnowledgeRepository,
    private readonly aiProvider: IAiProvider
  ) {}

  private chunkText(text: string, maxLength: number = 800): string[] {
    const cleaned = text.trim();
    if (!cleaned) return [];

    const chunks: string[] = [];
    for (let i = 0; i < cleaned.length; i += maxLength) {
      chunks.push(cleaned.slice(i, i + maxLength));
    }
    return chunks;
  }

  async ingestDocument(params: {
    teamId: string;
    title: string;
    content: string;
  }): Promise<number> {
    const chunks = this.chunkText(params.content);

    for (const chunk of chunks) {
      const embedding = await this.aiProvider.embedText(chunk);
      await this.knowledgeRepo.saveChunk({
        teamId: params.teamId,
        title: params.title,
        content: chunk,
        embedding,
      });
    }

    logger.info('RAG document ingested', {
      teamId: params.teamId,
      title: params.title,
      chunksCount: chunks.length,
    });

    return chunks.length;
  }

  async askQuestion(teamId: string, question: string): Promise<string> {
    const queryEmbedding = await this.aiProvider.embedText(question);
    const matches = await this.knowledgeRepo.searchSimilar(teamId, queryEmbedding, 3);

    if (matches.length === 0) {
      return 'No documents found in your team’s knowledge base to answer this question.';
    }

    const contextBlock = matches
      .map((m, idx) => `[Source ${idx + 1}: ${m.title}]\n${m.content}`)
      .join('\n\n');

    const prompt = [
      'You are a professional internal company assistant.',
      'Answer the question clearly and concisely using ONLY the context provided below.',
      'If the information is not present in the context, state it honestly without making anything up.',
      '',
      '--- CONTEXT ---',
      contextBlock,
      '',
      '--- QUESTION ---',
      question,
    ].join('\n');

    return this.aiProvider.generateAnswer(prompt);
  }
}
