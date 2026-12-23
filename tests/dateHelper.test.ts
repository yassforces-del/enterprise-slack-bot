import { DateHelper } from '../src/utils/dateHelper';

describe('DateHelper', () => {

  test('formatDate retourne une string au format YYYY-MM-DD', () => {
    const date = new Date('2026-01-15');
    expect(DateHelper.formatDate(date)).toBe('2026-01-15');
  });

  test('addDays ajoute des jours a une date', () => {
    const date = new Date('2026-01-15');
    const result = DateHelper.addDays(date, 7);
    expect(DateHelper.formatDate(result)).toBe('2026-01-22');
  });

  test('isWeekend retourne true si samedi ou dimanche', () => {
    const samedi = new Date('2026-01-17');   // samedi
    const dimanche = new Date('2026-01-18'); // dimanche
    const lundi = new Date('2026-01-19');    // lundi

    expect(DateHelper.isWeekend(samedi)).toBe(true);
    expect(DateHelper.isWeekend(dimanche)).toBe(false);
    expect(DateHelper.isWeekend(lundi)).toBe(false);
  });

});