import {
  ReportsView,
  type ReportsPayload,
} from "@/components/reports/reports-view";
import {
  addMinor,
  calculatePercent,
  formatMinorToDecimal,
  parseDecimalToMinor,
  subMinor,
} from "@/lib/financial/money";
import {
  getFiscalPeriod,
  getLastNFiscalPeriods,
  getPreviousFiscalPeriod,
} from "@/lib/financial/periods";
import { getAuthenticatedContext } from "@/services/finance-data";

export const dynamic = "force-dynamic";

export default async function ReportsPage() {
  const { supabase, vaultOwnerId, profile } = await getAuthenticatedContext();
  const tz = profile.timezone || "Europe/Istanbul";
  const monthStartDay = profile.month_start_day || 1;
  const currency = profile.currency || "TRY";

  const currentPeriod = getFiscalPeriod(new Date(), monthStartDay, tz);
  const previousPeriod = getPreviousFiscalPeriod(
    currentPeriod,
    monthStartDay,
    tz,
  );
  const lastTwelve = getLastNFiscalPeriods(new Date(), 12, monthStartDay, tz);
  const earliestUtc = lastTwelve[0]?.startUtc ?? previousPeriod.startUtc;

  const [txRes, catRes] = await Promise.all([
    supabase
      .from("transactions")
      .select("*")
      .eq("user_id", vaultOwnerId)
      .eq("currency", currency)
      .is("deleted_at", null)
      .gte("transaction_date", earliestUtc.toISOString()),
    supabase
      .from("categories")
      .select("*")
      .or(`is_system.eq.true,user_id.eq.${vaultOwnerId}`),
  ]);

  const transactions = txRes.data ?? [];
  const catMap = new Map((catRes.data ?? []).map((c) => [c.id, c]));

  function sumRange(startMs: number, endMs: number) {
    let inc = 0n;
    let exp = 0n;
    for (const tx of transactions) {
      const ms = new Date(tx.transaction_date).getTime();
      if (ms < startMs || ms >= endMs) continue;
      const amt = parseDecimalToMinor(tx.amount);
      if (tx.type === "income") inc = addMinor(inc, amt);
      else exp = addMinor(exp, amt);
    }
    const net = subMinor(inc, exp);
    return {
      inc,
      exp,
      net,
      savings: inc > 0n ? calculatePercent(net, inc) : 0,
    };
  }

  const currStats = sumRange(
    currentPeriod.startUtc.getTime(),
    currentPeriod.endExclusiveUtc.getTime(),
  );
  const prevStats = sumRange(
    previousPeriod.startUtc.getTime(),
    previousPeriod.endExclusiveUtc.getTime(),
  );
  const yearStats = sumRange(
    earliestUtc.getTime(),
    currentPeriod.endExclusiveUtc.getTime(),
  );

  const monthlyTrend = lastTwelve.map((p) => {
    const stats = sumRange(p.startUtc.getTime(), p.endExclusiveUtc.getTime());
    return {
      label: p.shortLabel,
      income: Number(formatMinorToDecimal(stats.inc)),
      expense: Number(formatMinorToDecimal(stats.exp)),
      net: Number(formatMinorToDecimal(stats.net)),
    };
  });

  const catTotals = new Map<
    string,
    { name: string; color: string; type: "income" | "expense"; minor: bigint; count: number }
  >();
  const expRecipients = new Map<string, { minor: bigint; count: number }>();
  const incRecipients = new Map<string, { minor: bigint; count: number }>();

  for (const tx of transactions) {
    const amt = parseDecimalToMinor(tx.amount);
    const cat = catMap.get(tx.category_id);
    const catKey = `${tx.type}:${tx.category_id}`;
    const existingCat = catTotals.get(catKey) ?? {
      name: cat?.name ?? "Diğer",
      color: cat?.color ?? "#64748b",
      type: tx.type,
      minor: 0n,
      count: 0,
    };
    existingCat.minor += amt;
    existingCat.count += 1;
    catTotals.set(catKey, existingCat);

    const who = tx.recipient_name?.trim() || tx.description?.trim() || "Belirtilmemiş";
    const map = tx.type === "expense" ? expRecipients : incRecipients;
    const prevRec = map.get(who) ?? { minor: 0n, count: 0 };
    prevRec.minor += amt;
    prevRec.count += 1;
    map.set(who, prevRec);
  }

  const payload: ReportsPayload = {
    currency,
    currentMonthLabel: currentPeriod.label,
    previousMonthLabel: previousPeriod.label,
    monthlyIncomeMinor: currStats.inc.toString(),
    monthlyExpenseMinor: currStats.exp.toString(),
    monthlyNetMinor: currStats.net.toString(),
    monthlySavingsRate: currStats.savings,
    prevMonthlyIncomeMinor: prevStats.inc.toString(),
    prevMonthlyExpenseMinor: prevStats.exp.toString(),
    prevMonthlyNetMinor: prevStats.net.toString(),
    yearlyIncomeMinor: yearStats.inc.toString(),
    yearlyExpenseMinor: yearStats.exp.toString(),
    yearlyNetMinor: yearStats.net.toString(),
    yearlySavingsRate: yearStats.savings,
    monthlyTrend,
    categoryBreakdown: Array.from(catTotals.values())
      .sort((a, b) => Number(b.minor - a.minor))
      .map((c) => ({
        name: c.name,
        color: c.color,
        type: c.type,
        totalMinor: c.minor.toString(),
        count: c.count,
      })),
    recipientExpenseBreakdown: Array.from(expRecipients.entries())
      .sort((a, b) => Number(b[1].minor - a[1].minor))
      .slice(0, 12)
      .map(([name, val]) => ({
        name,
        totalMinor: val.minor.toString(),
        count: val.count,
      })),
    recipientIncomeBreakdown: Array.from(incRecipients.entries())
      .sort((a, b) => Number(b[1].minor - a[1].minor))
      .slice(0, 12)
      .map(([name, val]) => ({
        name,
        totalMinor: val.minor.toString(),
        count: val.count,
      })),
  };

  return <ReportsView data={payload} />;
}
