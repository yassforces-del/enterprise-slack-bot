// services/lazyLoadService.ts

import logger from '../../utils/logger';
import { CATEGORIES, DEPARTMENTS } from '../../config/categories';

export class LazyLoadService {
  /**
   * Load available categories
   */
  static async loadCategories() {
    logger.info('Lazy load: categories');

    // Could load from a DB here
    // For now return categories from config
    return Promise.resolve(
      CATEGORIES.map(cat => ({
        label: cat.label,
        value: cat.value,
      }))
    );
  }

  /**
   * Load available departments (for manager)
   */
  static async loadDepartments() {
    logger.info('Lazy load: departments');
    //In my loader, the logger doesn't handle database operations: 
    // it acts as a transition watchdog 
    //(to track deprecated code) and a monitoring tool to see when Slack menus are accessed.

    return Promise.resolve(
      Object.entries(DEPARTMENTS).map(([key, dept]) => ({
        label: `${dept.emoji} ${dept.name}`,
        value: key
      }))
    );
  }

  /**
   * @deprecated No longer load users because assignment is done by manager
   */
  static async loadUsers() {
    logger.warn('loadUsers() is deprecated - use loadDepartments() instead');
    return this.loadDepartments();
  }
}
