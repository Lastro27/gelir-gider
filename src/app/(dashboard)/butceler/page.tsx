import { BudgetsView } from "@/components/budgets/budgets-view";
import { computeBudgetStatuses } from "@/lib/financial/calculations";
import { getFiscalPeriod } from "@/lib/financial/periods";
import {
  getAppBootstrapData,
  getAuthenticatedContext,
} from "@/services/finance-data";

export const dynamic = "force-dynamic";

export default async function BudgetsPage() {
  const [{ supabase, vaultOwnerId, profile }, bootstrap] = await Promise.all([
    getAuthenticatedContext(),
    getAppBootstrapData(),
  ]);

  const period = getFiscalPeriod(
    new Date(),
    profile.month_start_day || 1,
    profile.timezone || "Europe/Istanbul",
  );

  const [budgetsRes, txRes] = await Promise.all([
    supabase
      .from("budgets")
      .select("*")
      .eq("user_id", vaultOwnerId)
      .is("deleted_at", null)
      .eq("is_active", true),
    supabase
      .from("transactions")
      .select("*")
      .eq("user_id", vaultOwnerId)
      .is("deleted_at", null)
      .eq("type", "expense")
      .gte("transaction_date", period.startUtc.toISOString())
      .lt("transaction_date", period.endExclusiveUtc.toISOString()),
  ]);

  const expenseCategories = bootstrap.categories.filter(
    (c) => c.type === "expense",
  );
  const catMap = new Map(bootstrap.categories.map((c) => [c.id, c]));

  const computed = computeBudgetStatuses({
    budgets: (budgetsRes.data ?? []).map((b) => ({
      ...b,
      category_name: catMap.get(b.category_id)?.name ?? "Kategori",
      category_color: catMap.get(b.category_id)?.color ?? "#64748b",
    })),
    transactions: txRes.data ?? [],
    period,
  });

  return (
    <BudgetsView
      budgets={computed}
      expenseCategories={expenseCategories}
      defaultCurrency={profile.currency}
      periodLabel={period.label}
    />
  );
}
