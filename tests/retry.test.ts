import logger from '../src/utils/logger';
import { retry, withTimeout } from '../src/utils/retry';

jest.mock('../src/utils/logger', () => ({
  __esModule: true,
  default: {
    info: jest.fn(),        
    error: jest.fn(),        
    warn: jest.fn(),          
  }
}));

const mockLogger = jest.mocked(logger);

describe('retry', () => {
    beforeEach(() => {
        jest.clearAllMocks();
        jest.useFakeTimers();
    });

    afterEach(() => {
        jest.useRealTimers(); 
    });

    test('returns a result after one attempt', async () => {
        const fn = jest.fn().mockResolvedValue('ok');
        const res = await retry(fn, 1, 1000);
        expect(fn).toHaveBeenCalled();
        expect(res).toBe('ok');
    });

    test('returns a result on the second attempt', async () => {
        const fn = jest.fn().mockRejectedValueOnce(new Error('error')).mockResolvedValue('ok');
        const promise = retry(fn, 2, 1000);
        await jest.advanceTimersByTimeAsync(1000);
        expect(await promise).toBe('ok');
        expect(fn).toHaveBeenCalledTimes(2);
        expect(mockLogger.info).toHaveBeenCalledTimes(2);
        expect(mockLogger.error).toHaveBeenCalledTimes(1);
    });

    test('fails after 3 attempts', async () => {
        const fn = jest.fn().mockRejectedValue(new Error('error'));
        const promise = retry(fn, 3, 1000);
        const expectPromise = expect(promise).rejects.toThrow('error');
        await jest.advanceTimersByTimeAsync(2000);
        await expectPromise;
        expect(fn).toHaveBeenCalledTimes(3);
    });

    test('uses default values', async () => {
        const fn = jest.fn().mockResolvedValue('ok');
        const result = await retry(fn);
        expect(result).toBe('ok');
        expect(fn).toHaveBeenCalledTimes(1);
    });
});
    
describe('withTimeout', () => {
    beforeEach(() => {
        jest.clearAllMocks();
        jest.useFakeTimers();
    });
    
    afterEach(() => {
        jest.useRealTimers();
    });

    test('promise resolves first', async () => {
        const promise = new Promise((resolve) => {
            resolve('ok');
        });
        const result = await withTimeout(promise, 5000);
        expect(result).toBe('ok');
    });

    test('timeout wins', async () => {
        const promise = new Promise(() => {});
        const res = withTimeout(promise, 5000);
        jest.advanceTimersByTime(5000);
        await expect(res).rejects.toThrow('Timeout after 5000ms');
    });

    test('uses default timeout', async () => {
        const promise = Promise.resolve('ok');
        const result = await withTimeout(promise);
        expect(result).toBe('ok');
    });

    test('promise rejects early', async () => {
        const promise = Promise.reject(new Error('database error'));
        await expect(withTimeout(promise, 5000)).rejects.toThrow('database error');
    });
});