import { GeminiAiAdapter } from '../src/infrastructure/external-apis/geminiAiAdapter';

const mockEmbedContent = jest.fn();
const mockGenerateContent = jest.fn();

jest.mock('@google/genai', () => ({
  GoogleGenAI: jest.fn().mockImplementation(() => ({
    models: {
      embedContent: mockEmbedContent,
      generateContent: mockGenerateContent,
    },
  })),
}));

describe('GeminiAiAdapter', () => {
  let adapter: GeminiAiAdapter;

  beforeEach(() => {
    jest.clearAllMocks();
    adapter = new GeminiAiAdapter('fake-api-key');
  });

  it('should return 768-dim embedding vector from Gemini', async () => {
    mockEmbedContent.mockResolvedValue({
      embeddings: [{ values: [0.5, -0.2, 0.9] }],
    });

    const vector = await adapter.embedText('Sample text');

    expect(vector).toEqual([0.5, -0.2, 0.9]);
    expect(mockEmbedContent).toHaveBeenCalledWith({
      model: 'gemini-embedding-001',
      contents: 'Sample text',
      config: { outputDimensionality: 768 },
    });
  });

  it('should throw an error if Gemini returns empty embedding values', async () => {
    mockEmbedContent.mockResolvedValue({ embeddings: [] });

    await expect(adapter.embedText('Sample text')).rejects.toThrow(
      'Failed to generate embedding from Gemini'
    );
  });

  it('should generate answer text and fallback when text is undefined', async () => {
    mockGenerateContent.mockResolvedValueOnce({ text: 'Generated answer' });
    const res1 = await adapter.generateAnswer('Prompt 1');
    expect(res1).toBe('Generated answer');

    mockGenerateContent.mockResolvedValueOnce({ text: undefined });
    const res2 = await adapter.generateAnswer('Prompt 2');
    expect(res2).toBe('No response generated.');
  });
});
