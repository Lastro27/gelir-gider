import { formatMoneyTR } from "@/lib/financial/money";
import { getDashboardData } from "@/services/finance-data";

export async function buildAiFinancialContext() {
  const data = await getDashboardData({ periodOffset: 0 });
  const cur = data.activeCurrency;

  return {
    currency: cur,
    activePeriod: data.period.label,
    previousPeriod: data.previousPeriod.label,
    currentPeriodSummary: {
      income: formatMoneyTR(data.summary.incomeMinor, cur),
      expense: formatMoneyTR(data.summary.expenseMinor, cur),
      netCashflow: formatMoneyTR(data.summary.netCashflowMinor, cur),
      savingsRatePercent: Number(data.summary.savingsRatePercent.toFixed(1)),
      liquidAssets: formatMoneyTR(data.summary.liquidAssetsMinor, cur),
      creditCardDebt: formatMoneyTR(data.summary.creditCardDebtMinor, cur),
      netWorth: formatMoneyTR(data.summary.netWorthMinor, cur),
      projectedEndOfPeriodBalance: formatMoneyTR(
        data.summary.projectedEndOfPeriodBalanceMinor,
        cur,
      ),
    },
    previousPeriodSummary: {
      income: formatMoneyTR(data.previousSummary.incomeMinor, cur),
      expense: formatMoneyTR(data.previousSummary.expenseMinor, cur),
      netCashflow: formatMoneyTR(data.previousSummary.netCashflowMinor, cur),
      savingsRatePercent: Number(
        data.previousSummary.savingsRatePercent.toFixed(1),
      ),
    },
    accounts: data.accountBalances.map((a) => ({
      name: a.name,
      type: a.accountType,
      currency: a.currency,
      balance: formatMoneyTR(a.currentBalanceMinor, a.currency),
      creditCardDebt:
        a.creditCardDebtMinor > 0n
          ? formatMoneyTR(a.creditCardDebtMinor, a.currency)
          : null,
    })),
    topExpenseCategories: data.categoryExpenses.slice(0, 8).map((c) => ({
      category: c.name,
      spent: formatMoneyTR(BigInt(c.amountMinor), cur),
    })),
    budgets: data.budgetStatuses.map((b) => ({
      category: b.categoryName,
      limit: formatMoneyTR(b.limitMinor, b.currency),
      spent: formatMoneyTR(b.spentMinor, b.currency),
      remaining: formatMoneyTR(b.remainingMinor, b.currency),
      usagePercent: Number(b.usagePercent.toFixed(1)),
      status: b.level,
    })),
    recentTransactions: data.recentItems.slice(0, 8).map((r) => ({
      type: r.type,
      title: r.title,
      subtitle: r.subtitle,
      amount: formatMoneyTR(BigInt(r.amountMinor), r.currency),
    })),
    upcomingRecurring30Days: data.upcomingPayments.map((u) => ({
      title: u.title,
      type: u.type,
      amount: formatMoneyTR(BigInt(u.amountMinor), u.currency),
      dueDate: u.dueDate,
      category: u.categoryName,
    })),
  };
}
