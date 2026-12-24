export interface IAiProvider {
  embedText(text: string): Promise<number[]>;
  generateAnswer(prompt: string): Promise<string>;
}
