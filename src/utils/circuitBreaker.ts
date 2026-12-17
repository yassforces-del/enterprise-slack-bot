/**
 * Simple implementation of the Circuit Breaker pattern.
 *
 * The circuit has three states:
 * - CLOSED: calls are allowed normally
 * - OPEN: calls are blocked after too many failures
 * - HALF_OPEN: a test call is allowed after a cooldown delay
 *
 * Objective: prevent overloading an unstable external API with repeated failing calls.
 */
export class CircuitBreaker {      
  private failureCount: number = 0;
  private state: 'CLOSED' | 'OPEN' | 'HALF_OPEN' = 'CLOSED';
  private lastFailureTime: number = 0;

  private readonly failureThreshold: number = 5;
  private readonly resetTimeout: number = 30000;

  /**
   * Executes an asynchronous function protected by the circuit breaker.
   * 
   * @param fn Async function to execute (API call, external service, etc.)
   * @returns The result returned by the function
   * @throws Error if the circuit is OPEN or if the function fails
   */
  async execute<T>(fn: () => Promise<T>): Promise<T> {
    if (this.state === 'OPEN') {
      const elapsedTime = Date.now() - this.lastFailureTime;

      if (elapsedTime > this.resetTimeout){
        this.state = 'HALF_OPEN'; // Implicit transition to HALF_OPEN
      } else {
        throw new Error('Circuit Breaker OPEN - API unavailable');
      }
    }

    try {
      const result = await fn();
      this.onSuccess();
      return result;
    } catch (error) {
      this.onFailure();
      throw error;
    }
  }

  /**
   * Resets the circuit state after a successful call.
   */
  private onSuccess(): void {
    this.failureCount = 0;
    this.state = 'CLOSED';
  }

  /**
   * Handles a call failure.
   * Increments the error counter and opens the circuit if the threshold is exceeded.
   */
  private onFailure(): void {
    this.failureCount++;
    this.lastFailureTime = Date.now();

    if (this.failureCount >= this.failureThreshold) {
      this.state = 'OPEN';
    }
  }
}

/**
 * Singleton instances of the CircuitBreaker.
 * Can be imported and shared to protect specific external services independently.
 */
export const weatherCircuitBreaker = new CircuitBreaker();
export const groqCircuitBreaker = new CircuitBreaker();