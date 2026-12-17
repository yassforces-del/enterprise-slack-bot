import { CircuitBreaker } from '../src/utils/circuitBreaker';

describe('CircuitBreaker', () => {
    beforeEach(() => {
        jest.clearAllMocks();
        jest.useFakeTimers();
    });

    afterEach(() => {
        jest.useRealTimers();
    });

    test('returns the result if fn succeeds', async () => {
        const cb = new CircuitBreaker();
        const fn = jest.fn().mockResolvedValue('ok');

        const res = await cb.execute(fn);

        expect(res).toBe('ok');
        expect(fn).toHaveBeenCalledTimes(1);
    });

    test('propagates error from fn', async () => {
        const cb = new CircuitBreaker();
        const fn = jest.fn().mockRejectedValue(new Error('fail'));

        await expect(cb.execute(fn)).rejects.toThrow('fail');
        expect(fn).toHaveBeenCalledTimes(1);
    });

    test('opens the circuit after 5 failures', async () => {
        const cb = new CircuitBreaker();
        const fn = jest.fn().mockRejectedValue(new Error('fail'));

        for (let i = 0; i < 5; i++) {
            await expect(cb.execute(fn)).rejects.toThrow('fail');
        }
        expect(fn).toHaveBeenCalledTimes(5);

        // Circuit is now OPEN, fast-fails without calling fn
        await expect(cb.execute(fn))
            .rejects.toThrow('Circuit Breaker OPEN - API unavailable');
        expect(fn).toHaveBeenCalledTimes(5);
    });

    test('transitions to HALF_OPEN when elapsedTime > resetTimeout and recovers on success', async () => {
        const cb = new CircuitBreaker();
        const fn = jest.fn().mockRejectedValue(new Error('fail'));

        for (let i = 0; i < 5; i++) {
            await expect(cb.execute(fn)).rejects.toThrow('fail');
        }
        expect(fn).toHaveBeenCalledTimes(5);

        // Advance time past the 30000ms reset timeout to trigger HALF_OPEN state
        jest.advanceTimersByTime(30001);

        const fnSuccess = jest.fn().mockResolvedValue('ok');
        expect(await cb.execute(fnSuccess)).toBe('ok');
    });
});