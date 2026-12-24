export interface KnowledgeSearchResult {
  id: string;
  title: string;
  content: string;
  similarity: number;
}

export interface IKnowledgeRepository {
  saveChunk(params: {
    teamId: string;
    title: string;
    content: string;
    embedding: number[];
  }): Promise<void>;

  searchSimilar(
    teamId: string,
    queryEmbedding: number[],
    limit?: number
  ): Promise<KnowledgeSearchResult[]>;
}
