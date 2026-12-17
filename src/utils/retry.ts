import logger from "./logger";

/**
 * Retries an async function up to a specified number of attempts.
 * @param fn Function to execute
 * @param maxRetries Maximum number of attempts (default 3)
 * @param delay Delay between attempts in ms (default 1000)
 * @returns Result of the function
 * @throws Last error if all attempts fail
 */
export async function retry<T>( 
  fn: () => Promise<T>,
  maxRetries: number = 3,
  delay: number = 1000
): Promise<T> {
  let lastError: Error | null = null; // Initialize lastError variable

  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    try {
      return await fn();
    } catch (error) {
      lastError = error instanceof Error ? error : new Error('Unknown error');
      logger.info(`Attempt ${attempt}/${maxRetries} failed. Retrying in ${delay}ms...`);
      logger.error('Captured error:', lastError.message);
      
      if (attempt < maxRetries) {
        logger.info(`Resuming attempt in ${delay}ms...`);
        await new Promise(resolve => setTimeout(resolve, delay)); // Equivalent to await sleep
      }
    }
  }

  throw lastError ?? new Error('Operation failed after maximum retries');
}

/**
 * Executes a Promise with a maximum timeout limit.
 * @param promise Promise to execute
 * @param timeoutMs Timeout in ms (default 5000)
 */
export async function withTimeout<T>(
  promise: Promise<T>,
  timeoutMs: number = 5000
): Promise<T> {
  return Promise.race([
    promise,
    new Promise<T>((_, reject) => 
      setTimeout(() => reject(new Error(`Timeout after ${timeoutMs}ms`)), timeoutMs)
    )
  ]);
}