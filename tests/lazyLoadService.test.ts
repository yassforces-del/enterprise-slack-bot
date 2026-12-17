import logger from '../src/utils/logger';
import { CATEGORIES, DEPARTMENTS } from '../src/config/categories';
import { LazyLoadService } from '../src/domain/services/lazyLoadService';

jest.mock('../src/utils/logger', () => ({
  __esModule: true,
  default: {
    info: jest.fn(),
    warn: jest.fn(),
    error: jest.fn(),
  },
}));

describe('LazyLoadService', () => {
  const mockLogger = jest.mocked(logger);

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('return label and value', async () => {
    const res = await LazyLoadService.loadCategories();
    const tab = CATEGORIES.map(cat => ({
      label: cat.label,
      value: cat.value,
    }));

    expect(res).toHaveLength(tab.length);
    expect(res).toEqual(tab);
    expect(mockLogger.info).toHaveBeenCalledWith('Lazy load: categories');
  });

  it('load dispo departments for the manager', async () => {
    const res = await LazyLoadService.loadDepartments();
    const expected = Object.entries(DEPARTMENTS).map(([key, dept]) => ({
      label: `${dept.emoji} ${dept.name}`,
      value: key,
    }));

    expect(res).toHaveLength(expected.length);
    expect(res).toEqual(expected);
    expect(mockLogger.info).toHaveBeenCalledWith('Lazy load: departments');
  });

  it('loadUsers is deprecated and delegates to loadDepartments', async () => {
    const res = await LazyLoadService.loadUsers();
    const expected = Object.entries(DEPARTMENTS).map(([key, dept]) => ({
      label: `${dept.emoji} ${dept.name}`,
      value: key,
    }));

    expect(res).toEqual(expected);
    expect(mockLogger.warn).toHaveBeenCalledWith(
      'loadUsers() is deprecated - use loadDepartments() instead'
    );
  });
});
