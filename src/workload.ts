import type { Provider } from "./data";

// Team snapshot at 13:53. The operator's own queue is calculated separately.
export type Workload = {
  waiting: number;
  reviewing: number;
  oldestMinutes?: number;
};
export const tasks = {
  Deposits: {
    HSBC: { waiting: 17, reviewing: 7, oldestMinutes: 18 },
    Citi: { waiting: 11, reviewing: 5, oldestMinutes: 12 },
    Visa: { waiting: 12, reviewing: 6, oldestMinutes: 9 },
    Mastercard: { waiting: 9, reviewing: 3, oldestMinutes: 6 },
    PayPal: { waiting: 2, reviewing: 1, oldestMinutes: 4 },
    "Apple Pay": { waiting: 0, reviewing: 1 },
  },
  Withdrawals: {
    HSBC: { waiting: 20, reviewing: 8, oldestMinutes: 31 },
    Citi: { waiting: 16, reviewing: 5, oldestMinutes: 24 },
    Visa: { waiting: 53, reviewing: 14, oldestMinutes: 42 },
    Mastercard: { waiting: 46, reviewing: 11, oldestMinutes: 36 },
    PayPal: { waiting: 10, reviewing: 3, oldestMinutes: 15 },
    "Apple Pay": { waiting: 0, reviewing: 0 },
  },
  Refunds: {
    HSBC: { waiting: 0, reviewing: 1 },
    Citi: { waiting: 1, reviewing: 0, oldestMinutes: 8 },
    Visa: { waiting: 1, reviewing: 0, oldestMinutes: 16 },
    Mastercard: { waiting: 0, reviewing: 0 },
    PayPal: { waiting: 0, reviewing: 0 },
    "Apple Pay": { waiting: 0, reviewing: 0 },
  },
} satisfies Record<string, Record<Provider, Workload>>;
export type Task = keyof typeof tasks;

export function workloadTotal(rows: Workload[]) {
  return rows.reduce((sum, row) => sum + row.waiting + row.reviewing, 0);
}
