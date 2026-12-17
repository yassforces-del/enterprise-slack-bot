export class DateHelper {
    // Toutes les méthodes sont static
    static formatDate(date: Date): string {
        return date.toISOString().split('T')[0];
    }
    
    static addDays(date: Date, days: number): Date {
        const result = new Date(date);
        result.setDate(result.getDate() + days);
        return result;
    }
    
    
    static isWeekend(date: Date): boolean {
        const day = date.getDay();
        return day === 0 || day === 6;  // Dimanche ou Samedi
    }
}

