import { redirect } from "next/navigation";
import { format } from "date-fns";
import { toZonedTime } from "date-fns-tz";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";
import type { Database } from "@/types/database.types";
import {
  computeAccountBalances,
  computeBudgetStatuses,
  computePeriodSummary,
  type ComputedAccountBalance,
  type ComputedBudgetStatus,
  type PeriodSummary,
} from "@/lib/financial/calculations";
import {
  addMinor,
  formatMinorToDecimal,
  parseDecimalToMinor,
} from "@/lib/financial/money";
import {
  getFiscalPeriod,
  getLastNFiscalPeriods,
  getPreviousFiscalPeriod,
  type FiscalPeriod,
} from "@/lib/financial/periods";
import { listOccurrencesInRange } from "@/lib/financial/recurring";

export type ProfileRow = Database["public"]["Tables"]["profiles"]["Row"];
export type AccountSummaryRow =
  Database["public"]["Functions"]["get_account_summaries"]["Returns"][number];
export type CategoryRow = Database["public"]["Tables"]["categories"]["Row"];
export type TagRow = Database["public"]["Tables"]["tags"]["Row"];
export type TransactionRow = Database["public"]["Tables"]["transactions"]["Row"];
export type TransferRow = Database["public"]["Tables"]["transfers"]["Row"];
export type BudgetRow = Database["public"]["Tables"]["budgets"]["Row"];
export type RecurringRuleRow =
  Database["public"]["Tables"]["recurring_rules"]["Row"];
export type NotificationRow =
  Database["public"]["Tables"]["notifications"]["Row"];
export type SharedVaultRow =
  Database["public"]["Functions"]["get_my_shared_vaults"]["Returns"][number];
export type VaultMemberRow =
  Database["public"]["Functions"]["get_my_vault_members"]["Returns"][number];
export type HouseholdInviteRow =
  Database["public"]["Tables"]["household_invites"]["Row"];

export interface VaultContext {
  vaultOwnerId: string;
  isSharedVault: boolean;
  actorName: string;
}

export interface AppBootstrapData {
  userId: string;
  vaultOwnerId: string;
  isSharedVault: boolean;
  activeVaultName: string;
  email: string;
  profile: ProfileRow;
  accounts: AccountSummaryRow[];
  categories: CategoryRow[];
  tags: TagRow[];
  unreadNotifications: NotificationRow[];
  sharedVaults: SharedVaultRow[];
  myVaultMembers: VaultMemberRow[];
  myPendingInvites: HouseholdInviteRow[];
}

export async function resolveVaultContext(
  supabase: SupabaseClient<Database>,
  user: {
    id: string;
    email?: string | null;
    user_metadata?: Record<string, unknown>;
  },
  existingProfile?: ProfileRow | null,
): Promise<VaultContext> {
  const [{ data: activeVaultData }, profileRow] = await Promise.all([
    supabase.rpc("get_active_vault_owner_id"),
    existingProfile
      ? Promise.resolve(existingProfile)
      : supabase
          .from("profiles")
          .select("*")
          .eq("id", user.id)
          .maybeSingle()
          .then((res) => res.data),
  ]);

  const vaultOwnerId = activeVaultData ?? user.id;
  const fallbackName =
    typeof user.user_metadata?.full_name === "string"
      ? user.user_metadata.full_name.trim()
      : "";
  const emailPrefix =
    (user.email ?? profileRow?.email ?? "").split("@")[0]?.trim() || "";
  const actorName =
    profileRow?.full_name?.trim() ||
    fallbackName ||
    emailPrefix ||
    "Kullanıcı";

  return {
    vaultOwnerId,
    isSharedVault: vaultOwnerId !== user.id,
    actorName,
  };
}

export async function getAuthenticatedContext() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/giris");
  }

  let { data: profile } = await supabase
    .from("profiles")
    .select("*")
    .eq("id", user.id)
    .maybeSingle();

  if (!profile) {
    const { data: inserted } = await supabase
      .from("profiles")
      .upsert(
        {
          id: user.id,
          email: user.email ?? null,
          full_name:
            typeof user.user_metadata?.full_name === "string"
              ? user.user_metadata.full_name
              : null,
        },
        { onConflict: "id" },
      )
      .select("*")
      .single();
    profile = inserted;
  }

  if (!profile) {
    redirect("/giris");
  }

  const vaultCtx = await resolveVaultContext(supabase, user, profile);

  return { supabase, user, profile, ...vaultCtx };
}

export async function getAppBootstrapData(): Promise<AppBootstrapData> {
  const { supabase, user, profile, vaultOwnerId, isSharedVault } =
    await getAuthenticatedContext();

  const todayInTz = format(
    toZonedTime(new Date(), profile.timezone || "Europe/Istanbul"),
    "yyyy-MM-dd",
  );
  // Bekleyen tekrarlayan kuralları oturum açılışında sessizce ve mükerrerliksiz çalıştır.
  await supabase.rpc("process_user_due_recurring", { p_as_of_date: todayInTz });

  const nowIso = new Date().toISOString();
  const [
    accountsRes,
    categoriesRes,
    tagsRes,
    notificationsRes,
    sharedVaultsRes,
    myVaultMembersRes,
    pendingInvitesRes,
  ] = await Promise.all([
    supabase.rpc("get_account_summaries"),
    supabase
      .from("categories")
      .select("*")
      .or(`is_system.eq.true,user_id.eq.${vaultOwnerId}`)
      .order("is_system", { ascending: false })
      .order("name", { ascending: true }),
    supabase
      .from("tags")
      .select("*")
      .eq("user_id", vaultOwnerId)
      .order("name", { ascending: true }),
    supabase
      .from("notifications")
      .select("*")
      .eq("user_id", vaultOwnerId)
      .eq("is_read", false)
      .order("created_at", { ascending: false })
      .limit(20),
    supabase.rpc("get_my_shared_vaults"),
    supabase.rpc("get_my_vault_members"),
    supabase
      .from("household_invites")
      .select("*")
      .eq("owner_id", user.id)
      .eq("status", "pending")
      .gt("expires_at", nowIso)
      .order("created_at", { ascending: false }),
  ]);

  const sharedVaults = sharedVaultsRes.data ?? [];
  const activeSharedVault = sharedVaults.find(
    (v) => v.owner_id === vaultOwnerId,
  );
  const activeVaultName = isSharedVault
    ? `${activeSharedVault?.owner_name ?? "Ortak"} Kasası`
    : "Kişisel Kasam";

  return {
    userId: user.id,
    vaultOwnerId,
    isSharedVault,
    activeVaultName,
    email: user.email ?? profile.email ?? "",
    profile,
    accounts: accountsRes.data ?? [],
    categories: categoriesRes.data ?? [],
    tags: tagsRes.data ?? [],
    unreadNotifications: notificationsRes.data ?? [],
    sharedVaults,
    myVaultMembers: myVaultMembersRes.data ?? [],
    myPendingInvites: pendingInvitesRes.data ?? [],
  };
}

export interface DashboardPayload {
  profile: ProfileRow;
  activeCurrency: string;
  availableCurrencies: string[];
  period: FiscalPeriod;
  previousPeriod: FiscalPeriod;
  summary: PeriodSummary;
  previousSummary: PeriodSummary;
  accountBalances: ComputedAccountBalance[];
  budgetStatuses: ComputedBudgetStatus[];
  categoryExpenses: Array<{
    categoryId: string;
    name: string;
    color: string;
    amountMinor: string;
    amountNumber: number;
  }>;
  sixMonthTrend: Array<{
    label: string;
    income: number;
    expense: number;
  }>;
  dailyCashflow: Array<{
    date: string;
    netCumulative: number;
    income: number;
    expense: number;
  }>;
  recentItems: Array<{
    id: string;
    kind: "transaction" | "transfer";
    type: "income" | "expense" | "transfer";
    title: string;
    subtitle: string;
    amountMinor: string;
    currency: string;
    date: string;
    categoryColor?: string;
    createdByName?: string | null;
  }>;
  upcomingPayments: Array<{
    ruleId: string;
    title: string;
    type: "income" | "expense";
    amountMinor: string;
    currency: string;
    dueDate: string;
    accountName: string;
    categoryName: string;
  }>;
}

export async function getDashboardData(options?: {
  periodOffset?: number;
  currency?: string;
}): Promise<DashboardPayload> {
  const { supabase, profile, vaultOwnerId } = await getAuthenticatedContext();
  const tz = profile.timezone || "Europe/Istanbul";
  const monthStartDay = profile.month_start_day || 1;
  const now = new Date();
  const todayDateStr = format(toZonedTime(now, tz), "yyyy-MM-dd");

  // Kullanıcı dönemi açtığında vadesi gelmiş kuralları üret
  await supabase.rpc("process_user_due_recurring", { p_as_of_date: todayDateStr });

  let period = getFiscalPeriod(now, monthStartDay, tz);
  const offset = Math.max(0, Math.min(11, options?.periodOffset ?? 0));
  for (let i = 0; i < offset; i++) {
    period = getPreviousFiscalPeriod(period, monthStartDay, tz);
  }
  const previousPeriod = getPreviousFiscalPeriod(period, monthStartDay, tz);
  const lastSixPeriods = getLastNFiscalPeriods(
    new Date(period.endExclusiveUtc.getTime() - 1000),
    6,
    monthStartDay,
    tz,
  );

  const earliestUtc = lastSixPeriods[0]?.startUtc ?? previousPeriod.startUtc;

  const [accountsRes, categoriesRes, txRes, trRes, budgetsRes, recurringRes] =
    await Promise.all([
      supabase
        .from("accounts")
        .select("*")
        .eq("user_id", vaultOwnerId)
        .is("deleted_at", null)
        .order("created_at", { ascending: true }),
      supabase
        .from("categories")
        .select("*")
        .or(`is_system.eq.true,user_id.eq.${vaultOwnerId}`),
      supabase
        .from("transactions")
        .select("*")
        .eq("user_id", vaultOwnerId)
        .is("deleted_at", null)
        .order("transaction_date", { ascending: false }),
      supabase
        .from("transfers")
        .select("*")
        .eq("user_id", vaultOwnerId)
        .is("deleted_at", null)
        .order("transfer_date", { ascending: false }),
      supabase
        .from("budgets")
        .select("*")
        .eq("user_id", vaultOwnerId)
        .is("deleted_at", null)
        .eq("is_active", true),
      supabase
        .from("recurring_rules")
        .select("*")
        .eq("user_id", vaultOwnerId)
        .is("deleted_at", null)
        .eq("is_active", true),
    ]);

  const accounts = accountsRes.data ?? [];
  const categories = categoriesRes.data ?? [];
  const transactions = txRes.data ?? [];
  const transfers = trRes.data ?? [];
  const budgets = budgetsRes.data ?? [];
  const recurringRules = recurringRes.data ?? [];

  const categoryMap = new Map(categories.map((c) => [c.id, c]));
  const accountMap = new Map(accounts.map((a) => [a.id, a]));

  const availableCurrencies = Array.from(
    new Set([profile.currency, ...accounts.map((a) => a.currency)]),
  );
  const activeCurrency =
    options?.currency && availableCurrencies.includes(options.currency)
      ? options.currency
      : profile.currency;

  const accountBalances = computeAccountBalances(
    accounts,
    transactions,
    transfers,
  );

  const summary = computePeriodSummary({
    currency: activeCurrency,
    period,
    accountBalances,
    transactions,
    recurringRules,
    todayDateStr,
  });

  const previousSummary = computePeriodSummary({
    currency: activeCurrency,
    period: previousPeriod,
    accountBalances,
    transactions,
    recurringRules,
    todayDateStr,
  });

  const budgetInputs = budgets
    .filter((b) => b.currency === activeCurrency)
    .map((b) => {
      const cat = categoryMap.get(b.category_id);
      return {
        ...b,
        category_name: cat?.name ?? "Kategori",
        category_color: cat?.color ?? "#64748b",
      };
    });

  const budgetStatuses = computeBudgetStatuses({
    budgets: budgetInputs,
    transactions,
    period,
  });

  // Bütçe %80 ve %100 eşikleri için tekil bildirim oluştur
  if (
    offset === 0 &&
    (profile.notification_preferences as { budget_alerts?: boolean } | null)
      ?.budget_alerts !== false
  ) {
    const alertsToInsert = budgetStatuses
      .filter((b) => b.level !== "normal")
      .map((b) => ({
        user_id: vaultOwnerId,
        type: (b.level === "exceeded"
          ? "budget_exceeded"
          : "budget_warning") as Database["public"]["Enums"]["notification_type"],
        title:
          b.level === "exceeded"
            ? `Bütçe Aşıldı: ${b.categoryName}`
            : `Bütçe Uyarısı: ${b.categoryName}`,
        body:
          b.level === "exceeded"
            ? `${b.categoryName} kategorisinde bütçe limitini %${b.usagePercent.toFixed(0)} seviyesine çıkardınız.`
            : `${b.categoryName} bütçenizin %${b.usagePercent.toFixed(0)} kadarı kullanıldı.`,
        dedupe_key: `${b.level}_${b.budgetId}_${period.key}`,
        metadata: {
          budget_id: b.budgetId,
          category_id: b.categoryId,
          usage_percent: b.usagePercent,
        },
      }));

    if (alertsToInsert.length > 0) {
      await supabase
        .from("notifications")
        .upsert(alertsToInsert, { onConflict: "user_id,dedupe_key", ignoreDuplicates: true });
    }
  }

  // Kategori bazlı harcamalar (Donut)
  const startMs = period.startUtc.getTime();
  const endMs = period.endExclusiveUtc.getTime();
  const expenseByCategory = new Map<string, bigint>();

  for (const tx of transactions) {
    if (tx.currency !== activeCurrency || tx.type !== "expense") continue;
    const ms = new Date(tx.transaction_date).getTime();
    if (ms < startMs || ms >= endMs) continue;
    expenseByCategory.set(
      tx.category_id,
      addMinor(
        expenseByCategory.get(tx.category_id) ?? 0n,
        parseDecimalToMinor(tx.amount),
      ),
    );
  }

  const categoryExpenses = Array.from(expenseByCategory.entries())
    .map(([categoryId, minor]) => {
      const cat = categoryMap.get(categoryId);
      return {
        categoryId,
        name: cat?.name ?? "Diğer",
        color: cat?.color ?? "#64748b",
        amountMinor: minor.toString(),
        amountNumber: Number(formatMinorToDecimal(minor)),
      };
    })
    .sort((a, b) => Number(BigInt(b.amountMinor) - BigInt(a.amountMinor)));

  // Son 6 dönem gelir-gider (Bar)
  const earliestMs = earliestUtc.getTime();
  const recentTxForCharts = transactions.filter(
    (t) =>
      t.currency === activeCurrency &&
      new Date(t.transaction_date).getTime() >= earliestMs,
  );

  const sixMonthTrend = lastSixPeriods.map((p) => {
    const pStart = p.startUtc.getTime();
    const pEnd = p.endExclusiveUtc.getTime();
    let inc = 0n;
    let exp = 0n;
    for (const tx of recentTxForCharts) {
      const ms = new Date(tx.transaction_date).getTime();
      if (ms < pStart || ms >= pEnd) continue;
      const amt = parseDecimalToMinor(tx.amount);
      if (tx.type === "income") inc += amt;
      else exp += amt;
    }
    return {
      label: p.shortLabel,
      income: Number(formatMinorToDecimal(inc)),
      expense: Number(formatMinorToDecimal(exp)),
    };
  });

  // Günlük nakit akışı (Area)
  const dailyMap = new Map<string, { inc: bigint; exp: bigint }>();
  for (const tx of transactions) {
    if (tx.currency !== activeCurrency) continue;
    const d = new Date(tx.transaction_date);
    const ms = d.getTime();
    if (ms < startMs || ms >= endMs) continue;
    const key = format(toZonedTime(d, tz), "dd.MM");
    const entry = dailyMap.get(key) ?? { inc: 0n, exp: 0n };
    const amt = parseDecimalToMinor(tx.amount);
    if (tx.type === "income") entry.inc += amt;
    else entry.exp += amt;
    dailyMap.set(key, entry);
  }

  let runningNet = 0n;
  const dailyCashflow = Array.from(dailyMap.entries())
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([date, val]) => {
      runningNet += val.inc - val.exp;
      return {
        date,
        income: Number(formatMinorToDecimal(val.inc)),
        expense: Number(formatMinorToDecimal(val.exp)),
        netCumulative: Number(formatMinorToDecimal(runningNet)),
      };
    });

  // Son işlemler + transferler
  const combinedRecent = [
    ...transactions
      .filter((t) => t.currency === activeCurrency)
      .slice(0, 10)
      .map((t) => {
        const cat = categoryMap.get(t.category_id);
        const acc = accountMap.get(t.account_id);
        return {
          id: t.id,
          kind: "transaction" as const,
          type: t.type,
          title:
            t.recipient_name ||
            t.description ||
            cat?.name ||
            (t.type === "income" ? "Gelir" : "Gider"),
          subtitle: `${cat?.name ?? "Kategori"} • ${acc?.name ?? "Hesap"}`,
          amountMinor: parseDecimalToMinor(t.amount).toString(),
          currency: t.currency,
          date: t.transaction_date,
          categoryColor: cat?.color ?? "#64748b",
          createdByName: t.created_by_name ?? null,
        };
      }),
    ...transfers
      .filter((tr) => tr.currency === activeCurrency)
      .slice(0, 6)
      .map((tr) => {
        const fromAcc = accountMap.get(tr.from_account_id);
        const toAcc = accountMap.get(tr.to_account_id);
        return {
          id: tr.id,
          kind: "transfer" as const,
          type: "transfer" as const,
          title: tr.description || "Hesaplar Arası Transfer",
          subtitle: `${fromAcc?.name ?? "Kaynak"} → ${toAcc?.name ?? "Hedef"}`,
          amountMinor: parseDecimalToMinor(tr.amount).toString(),
          currency: tr.currency,
          date: tr.transfer_date,
          createdByName: tr.created_by_name ?? null,
        };
      }),
  ]
    .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
    .slice(0, 8);

  // Önümüzdeki 30 gün yaklaşan ödemeler
  const horizonDate = new Date(now.getTime() + 30 * 86400_000);
  const horizonStr = format(toZonedTime(horizonDate, tz), "yyyy-MM-dd");

  const upcomingPayments: DashboardPayload["upcomingPayments"] = [];
  for (const rule of recurringRules) {
    if (rule.currency !== activeCurrency) continue;
    const occs = listOccurrencesInRange({
      nextRunDateStr: rule.next_run_date,
      frequency: rule.frequency,
      endDateStr: rule.end_date,
      rangeStartStr: todayDateStr,
      rangeEndStr: horizonStr,
      maxOccurrences: 4,
    });
    const acc = accountMap.get(rule.account_id);
    const cat = categoryMap.get(rule.category_id);
    for (const dueDate of occs) {
      upcomingPayments.push({
        ruleId: rule.id,
        title: rule.description || rule.recipient_name || cat?.name || "Planlı İşlem",
        type: rule.type,
        amountMinor: parseDecimalToMinor(rule.amount).toString(),
        currency: rule.currency,
        dueDate,
        accountName: acc?.name ?? "Hesap",
        categoryName: cat?.name ?? "Kategori",
      });
    }
  }
  upcomingPayments.sort((a, b) => a.dueDate.localeCompare(b.dueDate));

  return {
    profile,
    activeCurrency,
    availableCurrencies,
    period,
    previousPeriod,
    summary,
    previousSummary,
    accountBalances,
    budgetStatuses,
    categoryExpenses,
    sixMonthTrend,
    dailyCashflow,
    recentItems: combinedRecent,
    upcomingPayments: upcomingPayments.slice(0, 8),
  };
}
