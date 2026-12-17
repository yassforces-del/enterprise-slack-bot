type SlackOption = {
  text: { type: 'plain_text'; text: string };
  value: string;
};

export class LRUCache<V> {
  private cache: Map<string, V>;
  private max: number;

  constructor(max: number = 10) {
    if (max <= 0) throw new Error("max must be > 0");
    this.cache = new Map();
    this.max = max;
  }

  get(key: string): V | undefined {
    if (!this.cache.has(key)) return undefined;

    const value = this.cache.get(key) as V;
    this.cache.delete(key);
    this.cache.set(key, value);
    return value;
  }

  set(key: string, value: V): void {
    if (this.cache.has(key)) {
      this.cache.delete(key);
    } else if (this.cache.size === this.max) {
      const oldestKey = this.cache.keys().next().value;// Get the first key (oldest)
      if (oldestKey !== undefined && oldestKey !== null) {
        this.cache.delete(oldestKey);
      }
    }
    this.cache.set(key, value);
  }

  printCache(): void {
    console.log('Cache actuel :');
    for (const [key, value] of this.cache) {
      console.log(`  ${key} =>`, value);
    }
    console.log('----------');
  }
}

const blocksCache = new LRUCache<SlackOption[]>(10);
export default blocksCache;