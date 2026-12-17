/* global beforeAll, jest, console */

beforeAll(() => {
  jest.spyOn(console, 'log').mockImplementation(() => {});// Mock console.log to prevent cluttering test output
});
