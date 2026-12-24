import type { GoogleGenAI } from '@google/genai' with { 'resolution-mode': 'import' };
import { IAiProvider } from '../../domain/ports/IAiProvider';

export class GeminiAiAdapter implements IAiProvider {
  private aiPromise: Promise<GoogleGenAI> | null = null;

  constructor(private readonly apiKey: string) {}

  private getClient(): Promise<GoogleGenAI> {
    if (!this.aiPromise) {
      this.aiPromise = import('@google/genai').then(
        ({ GoogleGenAI }) => new GoogleGenAI({ apiKey: this.apiKey })
      );
    }
    return this.aiPromise;
  }

    async embedText(text: string): Promise<number[]> {
    const ai = await this.getClient();
    const response = await ai.models.embedContent({
      model: 'gemini-embedding-001',
      contents: text,
      config: {
        outputDimensionality: 768,
      },
    });

    const values = response.embeddings?.[0]?.values;
    if (!values || values.length === 0) {
      throw new Error('Failed to generate embedding from Gemini');
    }
    return values;
  }


    async generateAnswer(prompt: string): Promise<string> {
    const ai = await this.getClient();
    const response = await ai.models.generateContent({
      model: 'gemini-3.5-flash-lite',
      contents: prompt,
    });

    return response.text ?? 'No response generated.';
  }

}