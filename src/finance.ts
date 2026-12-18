import {Tx} from './types';
import {todayISO} from './format';

export interface CategorySlice {
  name: string;
  icon: string;
  color: string;
  amount: number;
  share: number;
}

export interface DayPoint {
  date: string;
  label: string;
  amount: number;
}

export interface Dashboard {
  hasData: boolean;
  monthLabel: string;
  income: number;
  expense: number;
  net: number;
  savingsRate: number;
  score: number;
  scoreLabel: string;
  scoreTone: 'success' | 'warning' | 'danger' | 'accent';
  slices: CategorySlice[];
  week: DayPoint[];
  weekTotal: number;
  monthCount: number;
  allTimeBalance: number;
  subScores: {label: string; value: number; max: number}[];
}

function clamp(v: number, lo: number, hi: number) {
  return Math.max(lo, Math.min(hi, v));
}

const DAY_LABELS = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];
const MONTH_NAMES = [
  'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
  'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember',
];

export function computeDashboard(txs: Tx[]): Dashboard {
  const now = new Date();
  const y = now.getFullYear();
  const m = now.getMonth() + 1;
  const monthKey = `${y}-${String(m).padStart(2, '0')}`;

  const monthTxs = txs.filter(t => t.date.startsWith(monthKey));
  const income = monthTxs.filter(t => t.kind === 'income').reduce((a, t) => a + t.amount, 0);
  const expense = monthTxs.filter(t => t.kind === 'expense').reduce((a, t) => a + t.amount, 0);
  const net = income - expense;
  const savingsRate = income > 0 ? net / income : expense > 0 ? -1 : 0;

  // last 7 days (including today)
  const week: DayPoint[] = [];
  const dayTotals: Record<string, number> = {};
  for (const t of txs) {
    if (t.kind !== 'expense') continue;
    dayTotals[t.date] = (dayTotals[t.date] || 0) + t.amount;
  }
  for (let i = 6; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    week.push({
      date: key,
      label: DAY_LABELS[d.getDay()],
      amount: dayTotals[key] || 0,
    });
  }
  const weekTotal = week.reduce((a, d) => a + d.amount, 0);
  const activeDays = week.filter(d => d.amount > 0).length;

  // category slices (expenses this month)
  const catMap: Record<string, CategorySlice> = {};
  for (const t of monthTxs) {
    if (t.kind !== 'expense') continue;
    const key = t.categoryName || 'Lainnya';
    if (!catMap[key]) {
      catMap[key] = {
        name: key,
        icon: t.categoryIcon || 'package',
        color: t.categoryColor || '#6B7280',
        amount: 0,
        share: 0,
      };
    }
    catMap[key].amount += t.amount;
  }
  const slices = Object.values(catMap).sort((a, b) => b.amount - a.amount);
  const totalExpense = slices.reduce((a, s) => a + s.amount, 0);
  for (const s of slices) s.share = totalExpense > 0 ? s.amount / totalExpense : 0;

  // Health score 0-100:
  //  50 pts savings rate (net/income, clamp >= 0)
  //  30 pts expense control (1 - expense/income)
  //  20 pts consistency (active days in last 7 days)
  const savingsPart = income > 0 ? clamp(savingsRate, 0, 1) * 50 : 0;
  const controlPart = income > 0 ? clamp(1 - expense / income, 0, 1) * 30 : 0;
  const consistencyPart = clamp(activeDays / 7, 0, 1) * 20;
  const score = Math.round(clamp(savingsPart + controlPart + consistencyPart, 0, 100));

  let scoreLabel = 'Belum ada data';
  let scoreTone: Dashboard['scoreTone'] = 'accent';
  if (txs.length > 0) {
    if (score >= 80) {
      scoreLabel = 'Sangat sehat';
      scoreTone = 'success';
    } else if (score >= 60) {
      scoreLabel = 'Sehat';
      scoreTone = 'success';
    } else if (score >= 40) {
      scoreLabel = 'Cukup';
      scoreTone = 'warning';
    } else {
      scoreLabel = 'Perlu perhatian';
      scoreTone = 'danger';
    }
  }

  const allTimeBalance = txs.reduce((a, t) => a + (t.kind === 'income' ? t.amount : -t.amount), 0);

  return {
    hasData: txs.length > 0,
    monthLabel: `${MONTH_NAMES[m - 1]} ${y}`,
    income,
    expense,
    net,
    savingsRate,
    score,
    scoreLabel,
    scoreTone,
    slices,
    week,
    weekTotal,
    monthCount: monthTxs.length,
    allTimeBalance,
    subScores: [
      {label: 'Rasio tabungan', value: Math.round(savingsPart), max: 50},
      {label: 'Kendali pengeluaran', value: Math.round(controlPart), max: 30},
      {label: 'Konsistensi 7 hari', value: Math.round(consistencyPart), max: 20},
    ],
  };
}

export function todayStr(): string {
  return todayISO();
}
