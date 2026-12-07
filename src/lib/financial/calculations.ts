import {
  addMinor,
  calculatePercent,
  parseDecimalToMinor,
  subMinor,
} from "./money";
import type { FiscalPeriod } from "./periods";
import { listOccurrencesInRange, type RecurringFrequency } from "./recurring";

export type AccountType =
  | "cash"
  | "bank_account"
  | "debit_card"
  | "credit_card"
  | "other";

export interface FinancialAccountInput {
  id: string;
  name: string;
  account_type: AccountType;
  currency: string;
  opening_balance: string | number;
  is_active: boolean;
  deleted_at: string | null;
}

export interface FinancialTransactionInput {
  id: string;
  account_id: string;
  category_id: string;
  type: "income" | "expense";
  amount: string | number;
  currency: string;
  transaction_date: string;
  recipient_name?: string | null;
  deleted_at: string | null;
}

export interface FinancialTransferInput {
  id: string;
  from_account_id: string;
  to_account_id: string;
  amount: string | number;
  currency: string;
  transfer_date: string;
  deleted_at: string | null;
}

export interface FinancialBudgetInput {
  id: string;
  category_id: string;
  category_name?: string;
  category_color?: string;
  currency: string;
  limit_amount: string | number;
  alert_threshold_percent: number;
  is_active: boolean;
  deleted_at: string | null;
}

export interface FinancialRecurringInput {
  id: string;
  account_id: string;
  category_id: string;
  type: "income" | "expense";
  amount: string | number;
  currency: string;
  frequency: RecurringFrequency;
  next_run_date: string;
  end_date: string | null;
  description: string | null;
  is_active: boolean;
  deleted_at: string | null;
}

export interface ComputedAccountBalance {
  accountId: string;
  name: string;
  accountType: AccountType;
  currency: string;
  openingBalanceMinor: bigint;
  incomeMinor: bigint;
  expenseMinor: bigint;
  transferInMinor: bigint;
  transferOutMinor: bigint;
  currentBalanceMinor: bigint;
  creditCardDebtMinor: bigint;
}

export type BudgetStatusLevel = "normal" | "warning" | "exceeded";

export interface ComputedBudgetStatus {
  budgetId: string;
  categoryId: string;
  categoryName: string;
  categoryColor: string;
  currency: string;
  limitMinor: bigint;
  spentMinor: bigint;
  remainingMinor: bigint;
  usagePercent: number;
  level: BudgetStatusLevel;
}

export interface PeriodSummary {
  currency: string;
  incomeMinor: bigint;
  expenseMinor: bigint;
  netCashflowMinor: bigint;
  savingsRatePercent: number;
  liquidAssetsMinor: bigint;
  creditCardDebtMinor: bigint;
  netWorthMinor: bigint;
  expectedRemainingIncomeMinor: bigint;
  expectedRemainingExpenseMinor: bigint;
  projectedEndOfPeriodBalanceMinor: bigint;
}

/**
 * Computes authoritative account balances from opening_balance + active transactions + active transfers.
 * Soft-deleted records are strictly excluded.
 */
export function computeAccountBalances(
  accounts: ReadonlyArray<FinancialAccountInput>,
  transactions: ReadonlyArray<FinancialTransactionInput>,
  transfers: ReadonlyArray<FinancialTransferInput>,
): ComputedAccountBalance[] {
  const activeAccounts = accounts.filter((a) => a.deleted_at === null);
  const activeTx = transactions.filter((t) => t.deleted_at === null);
  const activeTr = transfers.filter((tr) => tr.deleted_at === null);

  return activeAccounts.map((acc) => {
    const openingMinor = parseDecimalToMinor(acc.opening_balance);
    let incomeMinor = 0n;
    let expenseMinor = 0n;
    let transferInMinor = 0n;
    let transferOutMinor = 0n;

    for (const tx of activeTx) {
      if (tx.account_id !== acc.id) continue;
      const amt = parseDecimalToMinor(tx.amount);
      if (tx.type === "income") {
        incomeMinor = addMinor(incomeMinor, amt);
      } else {
        expenseMinor = addMinor(expenseMinor, amt);
      }
    }

    for (const tr of activeTr) {
      const amt = parseDecimalToMinor(tr.amount);
      if (tr.to_account_id === acc.id) {
        transferInMinor = addMinor(transferInMinor, amt);
      }
      if (tr.from_account_id === acc.id) {
        transferOutMinor = addMinor(transferOutMinor, amt);
      }
    }

    const currentBalanceMinor =
      openingMinor + incomeMinor - expenseMinor + transferInMinor - transferOutMinor;

    const creditCardDebtMinor =
      acc.account_type === "credit_card" && currentBalanceMinor < 0n
        ? -currentBalanceMinor
        : 0n;

    return {
      accountId: acc.id,
      name: acc.name,
      accountType: acc.account_type,
      currency: acc.currency,
      openingBalanceMinor: openingMinor,
      incomeMinor,
      expenseMinor,
      transferInMinor,
      transferOutMinor,
      currentBalanceMinor,
      creditCardDebtMinor,
    };
  });
}

/**
 * Computes period income, expense, net cashflow, savings rate, assets, debt, and end-of-period projection
 * strictly for a single currency (never mixing currencies).
 * Transfers and opening balances are NEVER counted as period income or expense.
 */
export function computePeriodSummary(params: {
  currency: string;
  period: FiscalPeriod;
  accountBalances: ReadonlyArray<ComputedAccountBalance>;
  transactions: ReadonlyArray<FinancialTransactionInput>;
  recurringRules: ReadonlyArray<FinancialRecurringInput>;
  todayDateStr: string;
}): PeriodSummary {
  const {
    currency,
    period,
    accountBalances,
    transactions,
    recurringRules,
    todayDateStr,
  } = params;

  const startMs = period.startUtc.getTime();
  const endMs = period.endExclusiveUtc.getTime();

  let incomeMinor = 0n;
  let expenseMinor = 0n;

  for (const tx of transactions) {
    if (tx.deleted_at !== null || tx.currency !== currency) continue;
    const txMs = new Date(tx.transaction_date).getTime();
    if (txMs < startMs || txMs >= endMs) continue;

    const amt = parseDecimalToMinor(tx.amount);
    if (tx.type === "income") {
      incomeMinor = addMinor(incomeMinor, amt);
    } else {
      expenseMinor = addMinor(expenseMinor, amt);
    }
  }

  const netCashflowMinor = subMinor(incomeMinor, expenseMinor);
  const savingsRatePercent =
    incomeMinor > 0n ? calculatePercent(netCashflowMinor, incomeMinor) : 0;

  let liquidAssetsMinor = 0n;
  let creditCardDebtMinor = 0n;

  for (const acc of accountBalances) {
    if (acc.currency !== currency) continue;
    if (acc.accountType === "credit_card") {
      creditCardDebtMinor = addMinor(creditCardDebtMinor, acc.creditCardDebtMinor);
      if (acc.currentBalanceMinor > 0n) {
        liquidAssetsMinor = addMinor(liquidAssetsMinor, acc.currentBalanceMinor);
      }
    } else {
      liquidAssetsMinor = addMinor(liquidAssetsMinor, acc.currentBalanceMinor);
    }
  }

  const netWorthMinor = subMinor(liquidAssetsMinor, creditCardDebtMinor);

  let expectedRemainingIncomeMinor = 0n;
  let expectedRemainingExpenseMinor = 0n;

  const projectionStart =
    todayDateStr > period.startDateStr ? todayDateStr : period.startDateStr;

  if (projectionStart <= period.endDateStr) {
    for (const rule of recurringRules) {
      if (
        rule.deleted_at !== null ||
        !rule.is_active ||
        rule.currency !== currency
      ) {
        continue;
      }
      const occurrences = listOccurrencesInRange({
        nextRunDateStr: rule.next_run_date,
        frequency: rule.frequency,
        endDateStr: rule.end_date,
        rangeStartStr: projectionStart,
        rangeEndStr: period.endDateStr,
      });

      if (occurrences.length === 0) continue;
      const singleAmt = parseDecimalToMinor(rule.amount);
      const totalAmt = singleAmt * BigInt(occurrences.length);

      if (rule.type === "income") {
        expectedRemainingIncomeMinor = addMinor(
          expectedRemainingIncomeMinor,
          totalAmt,
        );
      } else {
        expectedRemainingExpenseMinor = addMinor(
          expectedRemainingExpenseMinor,
          totalAmt,
        );
      }
    }
  }

  const projectedEndOfPeriodBalanceMinor =
    liquidAssetsMinor +
    expectedRemainingIncomeMinor -
    expectedRemainingExpenseMinor;

  return {
    currency,
    incomeMinor,
    expenseMinor,
    netCashflowMinor,
    savingsRatePercent,
    liquidAssetsMinor,
    creditCardDebtMinor,
    netWorthMinor,
    expectedRemainingIncomeMinor,
    expectedRemainingExpenseMinor,
    projectedEndOfPeriodBalanceMinor,
  };
}

/**
 * Computes budget usage and alert status for each active budget within a fiscal period.
 */
export function computeBudgetStatuses(params: {
  budgets: ReadonlyArray<FinancialBudgetInput>;
  transactions: ReadonlyArray<FinancialTransactionInput>;
  period: FiscalPeriod;
}): ComputedBudgetStatus[] {
  const { budgets, transactions, period } = params;
  const startMs = period.startUtc.getTime();
  const endMs = period.endExclusiveUtc.getTime();

  return budgets
    .filter((b) => b.deleted_at === null && b.is_active)
    .map((budget) => {
      const limitMinor = parseDecimalToMinor(budget.limit_amount);
      let spentMinor = 0n;

      for (const tx of transactions) {
        if (
          tx.deleted_at !== null ||
          tx.type !== "expense" ||
          tx.category_id !== budget.category_id ||
          tx.currency !== budget.currency
        ) {
          continue;
        }
        const txMs = new Date(tx.transaction_date).getTime();
        if (txMs >= startMs && txMs < endMs) {
          spentMinor = addMinor(spentMinor, parseDecimalToMinor(tx.amount));
        }
      }

      const remainingMinor = subMinor(limitMinor, spentMinor);
      const usagePercent = calculatePercent(spentMinor, limitMinor);

      let level: BudgetStatusLevel = "normal";
      if (spentMinor > limitMinor) {
        level = "exceeded";
      } else if (usagePercent >= budget.alert_threshold_percent) {
        level = "warning";
      }

      return {
        budgetId: budget.id,
        categoryId: budget.category_id,
        categoryName: budget.category_name ?? "Kategori",
        categoryColor: budget.category_color ?? "#64748b",
        currency: budget.currency,
        limitMinor,
        spentMinor,
        remainingMinor,
        usagePercent,
        level,
      };
    })
    .sort((a, b) => b.usagePercent - a.usagePercent);
}
