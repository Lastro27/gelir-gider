import { describe, expect, it } from "vitest";
import {
  computeAccountBalances,
  computeBudgetStatuses,
  computePeriodSummary,
  type FinancialAccountInput,
  type FinancialBudgetInput,
  type FinancialRecurringInput,
  type FinancialTransactionInput,
  type FinancialTransferInput,
} from "@/lib/financial/calculations";
import { getFiscalPeriod } from "@/lib/financial/periods";

describe("Merkezi finansal hesaplama kuralları", () => {
  const period = getFiscalPeriod(
    new Date("2026-12-10T12:00:00+03:00"),
    1,
    "Europe/Istanbul",
  );

  const accounts: FinancialAccountInput[] = [
    {
      id: "bank-1",
      name: "Vadesiz Banka",
      account_type: "bank_account",
      currency: "TRY",
      opening_balance: "10000.00",
      is_active: true,
      deleted_at: null,
    },
    {
      id: "cc-1",
      name: "Bonus Kart",
      account_type: "credit_card",
      currency: "TRY",
      opening_balance: "-1000.00",
      is_active: true,
      deleted_at: null,
    },
    {
      id: "usd-1",
      name: "Dolar Hesabı",
      account_type: "bank_account",
      currency: "USD",
      opening_balance: "500.00",
      is_active: true,
      deleted_at: null,
    },
  ];

  const transactions: FinancialTransactionInput[] = [
    {
      id: "tx-income",
      account_id: "bank-1",
      category_id: "cat-salary",
      type: "income",
      amount: "25000.00",
      currency: "TRY",
      transaction_date: "2026-12-02T09:00:00+03:00",
      deleted_at: null,
    },
    {
      id: "tx-cc-spend",
      account_id: "cc-1",
      category_id: "cat-market",
      type: "expense",
      amount: "3000.00",
      currency: "TRY",
      transaction_date: "2026-12-03T15:00:00+03:00",
      deleted_at: null,
    },
    {
      id: "tx-soft-deleted",
      account_id: "bank-1",
      category_id: "cat-market",
      type: "expense",
      amount: "9999.00",
      currency: "TRY",
      transaction_date: "2026-12-04T10:00:00+03:00",
      deleted_at: "2026-12-04T11:00:00Z",
    },
    {
      id: "tx-usd-income",
      account_id: "usd-1",
      category_id: "cat-salary",
      type: "income",
      amount: "100.00",
      currency: "USD",
      transaction_date: "2026-12-04T10:00:00+03:00",
      deleted_at: null,
    },
  ];

  const transfers: FinancialTransferInput[] = [
    // Bankadan kredi kartına 2.500 TL borç ödemesi (gider olarak çift sayılmamalı!)
    {
      id: "tr-cc-pay",
      from_account_id: "bank-1",
      to_account_id: "cc-1",
      amount: "2500.00",
      currency: "TRY",
      transfer_date: "2026-12-05T14:00:00+03:00",
      deleted_at: null,
    },
  ];

  it("kredi kartı harcamasını ve borç ödemesini çift gider yazmadan hesaplar", () => {
    const balances = computeAccountBalances(accounts, transactions, transfers);
    const bank = balances.find((b) => b.accountId === "bank-1")!;
    const cc = balances.find((b) => b.accountId === "cc-1")!;

    // Banka: 10000 + 25000 - 2500 (transfer) = 32500.00
    expect(bank.currentBalanceMinor).toBe(3250000n);
    // Kredi kartı: -1000 - 3000 + 2500 (borç ödemesi) = -1500.00 -> borç 1500.00
    expect(cc.currentBalanceMinor).toBe(-150000n);
    expect(cc.creditCardDebtMinor).toBe(150000n);

    const summary = computePeriodSummary({
      currency: "TRY",
      period,
      accountBalances: balances,
      transactions,
      recurringRules: [],
      todayDateStr: "2026-12-10",
    });

    // Açılış bakiyesi gelir sayılmaz; dönem geliri yalnız 25000.00
    expect(summary.incomeMinor).toBe(2500000n);
    // Transfer gider sayılmaz, silinen işlem sayılmaz; dönem gideri yalnız 3000.00
    expect(summary.expenseMinor).toBe(300000n);
    expect(summary.netCashflowMinor).toBe(2200000n);
    // USD hesabı TRY varlığına karıştırılmaz
    expect(summary.liquidAssetsMinor).toBe(3250000n);
    expect(summary.creditCardDebtMinor).toBe(150000n);
    expect(summary.netWorthMinor).toBe(3100000n);
  });

  it("ay sonu tahmini bakiyeyi beklenen tekrarlayan kurallarla hesaplar", () => {
    const balances = computeAccountBalances(accounts, transactions, transfers);
    const rules: FinancialRecurringInput[] = [
      {
        id: "r-1",
        account_id: "bank-1",
        category_id: "cat-rent",
        type: "expense",
        amount: "12000.00",
        currency: "TRY",
        frequency: "monthly",
        next_run_date: "2026-12-15",
        end_date: null,
        description: "Kira",
        is_active: true,
        deleted_at: null,
      },
      {
        id: "r-2",
        account_id: "bank-1",
        category_id: "cat-bonus",
        type: "income",
        amount: "2000.00",
        currency: "TRY",
        frequency: "monthly",
        next_run_date: "2026-12-20",
        end_date: null,
        description: "Prim",
        is_active: true,
        deleted_at: null,
      },
    ];

    const summary = computePeriodSummary({
      currency: "TRY",
      period,
      accountBalances: balances,
      transactions,
      recurringRules: rules,
      todayDateStr: "2026-12-10",
    });

    // 32500 + 2000 - 12000 = 22500.00
    expect(summary.projectedEndOfPeriodBalanceMinor).toBe(2250000n);
  });

  it("bütçe %80 uyarı ve %100+ aşım seviyelerini doğru sınıflandırır", () => {
    const budgets: FinancialBudgetInput[] = [
      {
        id: "b-warn",
        category_id: "cat-market",
        category_name: "Market",
        currency: "TRY",
        limit_amount: "3500.00", // 3000 / 3500 = %85.7 -> warning
        alert_threshold_percent: 80,
        is_active: true,
        deleted_at: null,
      },
      {
        id: "b-over",
        category_id: "cat-market",
        category_name: "Market Aşım",
        currency: "TRY",
        limit_amount: "2500.00", // 3000 / 2500 = %120 -> exceeded
        alert_threshold_percent: 80,
        is_active: true,
        deleted_at: null,
      },
    ];

    const statuses = computeBudgetStatuses({
      budgets,
      transactions,
      period,
    });

    expect(statuses[0]?.level).toBe("exceeded");
    expect(statuses[0]?.remainingMinor).toBe(-50000n);
    expect(statuses[1]?.level).toBe("warning");
    expect(statuses[1]?.remainingMinor).toBe(50000n);
  });
});
