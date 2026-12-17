import { debounce } from '../src/utils/debounce';

describe('debounce', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.useFakeTimers();
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  test('should not execute immediately', () => {
    const fn = jest.fn();
    const debounced = debounce(fn, 500);

    debounced('hello');

    expect(fn).not.toHaveBeenCalled();
  });

  test('should call fn after a 500ms delay', () => {
    const fn = jest.fn();
    const debounced = debounce(fn, 500);

    debounced('hello', 'allo');
    jest.advanceTimersByTime(500);

    expect(fn).toHaveBeenCalledTimes(1);
    expect(fn).toHaveBeenCalledWith('hello', 'allo');
  });

  test('should prevent spamming by only executing the last call', () => {
    const fn = jest.fn();
    const debounced = debounce(fn, 500);

    debounced('a');
    debounced('b');
    debounced('c');
    jest.advanceTimersByTime(500);

    expect(fn).toHaveBeenCalledTimes(1);
    expect(fn).toHaveBeenCalledWith('c');
  });

  test('should reset the timer on consecutive calls', () => {
    const fn = jest.fn();
    const debounced = debounce(fn, 500);

    debounced('hello');
    jest.advanceTimersByTime(300);

    debounced('Hello');
    jest.advanceTimersByTime(200);  // sans reset → fn aurait fire ici

    expect(fn).not.toHaveBeenCalled();  // prouve le reset

    jest.advanceTimersByTime(300);  // complète les 500ms depuis le 2ème appel
    expect(fn).toHaveBeenCalledTimes(1);
    expect(fn).toHaveBeenCalledWith('Hello');
  });

  test('should be reusable after the delay has passed', () => {
    const fn = jest.fn();
    const debounced = debounce(fn, 500);

    debounced('first');
    jest.advanceTimersByTime(500);
    expect(fn).toHaveBeenCalledWith('first');

    debounced('second');
    jest.advanceTimersByTime(500);
    expect(fn).toHaveBeenCalledWith('second');

    expect(fn).toHaveBeenCalledTimes(2);
  });
});