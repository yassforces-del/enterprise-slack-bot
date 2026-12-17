export interface Category {
  label: string;
  value: string;
  department: string;
  defaultDept: string;
  description?: string;
}

export interface Department {
  name: string;
  emoji: string;
  channel: string;
  responsables: string[];
}

export type Priority = 'low' | 'medium' | 'high';

// ===== Raw arrays =====
const rawCategories = [
  // HR
  ['🏖️ Paid Leave', 'paid_leave', 'HR', 'dept_hr', 'Annual leave request'],
  ['🏥 Sick Leave', 'sick_leave', 'HR', 'dept_hr', 'Medical or sick leave'],
  ['👶 Parental Leave', 'parental_leave', 'HR', 'dept_hr', 'Maternity/paternity leave'],
  ['🎓 Professional Training', 'training', 'HR', 'dept_hr', 'Training or development request'],
  ['📋 HR Administrative Document', 'hr_document', 'HR', 'dept_hr', 'Certificate, attestation, HR documents'],
  ['🚗 Remote Work / Expense Report', 'remote_work', 'HR', 'dept_hr', 'Remote work request or reimbursement'],
  // IT
  ['💻 Bug / Technical Issue', 'bug', 'IT', 'dept_other', 'Report a bug or technical problem'],
  ['🔑 Access / User Account', 'access_request', 'IT', 'dept_other', 'Access request or account creation'],
  ['💡 New Feature', 'feature_request', 'IT', 'dept_other', 'Propose a new feature'],
  ['🖥️ IT Hardware', 'hardware_request', 'IT', 'dept_other', 'Hardware request (PC, monitor, etc.)'],
  // Support
  ['🎧 Customer Question', 'customer_question', 'Support', 'dept_other', 'Customer question to handle'],
  ['😡 Customer Complaint', 'customer_complaint', 'Support', 'dept_other', 'Customer complaint or dissatisfaction'],
  // Admin
  ['📦 Order / Purchase', 'procurement', 'Admin', 'dept_other', 'Purchase or order request'],
  ['🏢 Office / Facilities Management', 'facilities', 'Admin', 'dept_other', 'Office or facilities issue']
];

// ===== Generate Category objects =====
export const CATEGORIES: Category[] = rawCategories.map(
  ([label, value, department, defaultDept, description]) => ({
    label,
    value,
    department,
    defaultDept,
    description
  })
);

// ===== Auto-generate CATEGORY_TO_DEPARTMENT =====
export const CATEGORY_TO_DEPARTMENT: Record<string, string> = Object.fromEntries(
  CATEGORIES.map(c => [c.value, c.defaultDept])
);

// ===== Departments =====
export const DEPARTMENTS: Record<string, Department> = {
  dept_hr: { name: 'Human Resources', emoji: '🏢', channel: 'C0BDCM0G2TX', responsables: ['U0AD84A9FCN'] },
  dept_other: { name: 'Other', emoji: '📦', channel: 'C0BRHS3HJUD', responsables: ['U0AD84A9FCN'] }
};

// ===== Helpers =====
export function getCategoryLabel(val: string): string {
  const category = CATEGORIES.find(c => c.value === val);
  return category?.label || val;
}

export function getPriorityEmoji(priority: Priority): string {
  const emojis: Record<Priority, string> = { low: '🟢', medium: '🟡', high: '🔴' };
  return emojis[priority] ?? '⚪';
}