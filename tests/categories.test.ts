import {
  CATEGORIES,
  CATEGORY_TO_DEPARTMENT,
  DEPARTMENTS,
  getCategoryLabel,
  getPriorityEmoji,
} from '../src/config/categories';

describe('categories config', () => {
  test('CATEGORIES contient des objets valides', () => {
    expect(Array.isArray(CATEGORIES)).toBe(true);
    expect(CATEGORIES.length).toBeGreaterThan(0);

    for (const cat of CATEGORIES) {
      expect(cat).toEqual(
        expect.objectContaining({
          label: expect.any(String),
          value: expect.any(String),
          department: expect.any(String),
          defaultDept: expect.any(String),
        })
      );
    }
  });

  test('CATEGORY_TO_DEPARTMENT mappe chaque catégorie vers son defaultDept', () => {
    for (const cat of CATEGORIES) {
      expect(CATEGORY_TO_DEPARTMENT[cat.value]).toBe(cat.defaultDept);
    }
  });

  test('defaultDept pointe vers un département existant', () => {
    for (const cat of CATEGORIES) {
      expect(DEPARTMENTS[cat.defaultDept]).toBeDefined();
    }
  });
});

describe('categories helpers', () => {
  test('getCategoryLabel retourne le label si la catégorie existe', () => {
    const sample = CATEGORIES[0];
    expect(getCategoryLabel(sample.value)).toBe(sample.label);
  });

  test('getCategoryLabel retourne la valeur si la catégorie est inconnue', () => {
    expect(getCategoryLabel('unknown')).toBe('unknown');
  });

  test('getPriorityEmoji retourne le bon emoji', () => {
    expect(getPriorityEmoji('low')).toBe('🟢');
    expect(getPriorityEmoji('medium')).toBe('🟡');
    expect(getPriorityEmoji('high')).toBe('🔴');
  });

  test('getPriorityEmoji retourne ⚪ pour une priorité invalide', () => {
    expect(getPriorityEmoji('invalid' as unknown as 'low' | 'medium' | 'high')).toBe('⚪');
  });
});
