"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowDownRight,
  ArrowLeftRight,
  ArrowUpRight,
  CalendarClock,
  CreditCard,
  PiggyBank,
  TrendingDown,
  TrendingUp,
  Wallet,
  AlertTriangle,
} from "lucide-react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { QuickTransactionSheet } from "@/components/transactions/quick-transaction-sheet";
import { formatMoneyTR } from "@/lib/financial/money";
import { formatDateTR } from "@/lib/financial/periods";
import type {
  AccountSummaryRow,
  CategoryRow,
  DashboardPayload,
  TagRow,
} from "@/services/finance-data";
import { cn } from "@/lib/utils/cn";

export function DashboardView({
  data,
  accounts,
  categories,
  tags,
  periodOffset,
}: {
  data: DashboardPayload;
  accounts: AccountSummaryRow[];
  categories: CategoryRow[];
  tags: TagRow[];
  periodOffset: number;
}) {
  const router = useRouter();
  const [payDebtAccountId, setPayDebtAccountId] = React.useState<string | undefined>(
    undefined,
  );
  const [transferOpen, setTransferOpen] = React.useState(false);

  const cur = data.activeCurrency;
  const tz = data.profile.timezone || "Europe/Istanbul";

  const prevNet = BigInt(data.previousSummary.netCashflowMinor);
  const currNet = BigInt(data.summary.netCashflowMinor);
  const savingsDeltaMinor = currNet - prevNet;

  function updateQuery(nextOffset: number, nextCurrency: string) {
    const params = new URLSearchParams();
    if (nextOffset > 0) params.set("offset", String(nextOffset));
    if (nextCurrency !== data.profile.currency) {
      params.set("currency", nextCurrency);
    }
    const qs = params.toString();
    router.push(qs ? `/?${qs}` : "/");
  }

  const hasAccounts = accounts.length > 0;

  return (
    <div className="space-y-6">
      {/* Üst Başlık ve Dönem/Para Birimi Seçici */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Finansal Özet</h1>
          <p className="text-sm text-[var(--muted-foreground)]">
            Aktif dönem: {data.period.label}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Select
            value={String(periodOffset)}
            onValueChange={(val) => updateQuery(Number(val), cur)}
          >
            <SelectTrigger className="w-48">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="0">Bu Mali Dönem</SelectItem>
              <SelectItem value="1">Geçen Mali Dönem</SelectItem>
              <SelectItem value="2">2 Dönem Önce</SelectItem>
              <SelectItem value="3">3 Dönem Önce</SelectItem>
            </SelectContent>
          </Select>

          {data.availableCurrencies.length > 1 && (
            <Select
              value={cur}
              onValueChange={(val) => updateQuery(periodOffset, val)}
            >
              <SelectTrigger className="w-24">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {data.availableCurrencies.map((c) => (
                  <SelectItem key={c} value={c}>
                    {c}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
        </div>
      </div>

      {!hasAccounts && (
        <Card className="border-blue-500/30 bg-blue-500/5">
          <CardContent className="flex flex-col items-start justify-between gap-4 p-5 sm:flex-row sm:items-center">
            <div>
              <p className="font-semibold">
                Başlamak için ilk hesabınızı ekleyin
              </p>
              <p className="text-sm text-[var(--muted-foreground)]">
                Nakit cüzdanınızı, banka hesabınızı veya kredi kartınızı
                tanımlayarak bakiyenizi anında takip etmeye başlayın.
              </p>
            </div>
            <Button asChild>
              <Link href="/hesaplar">Hesap Oluştur</Link>
            </Button>
          </CardContent>
        </Card>
      )}

      {/* 6 Ana KPI Kartı */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardDescription>Toplam Likit Varlık ({cur})</CardDescription>
            <Wallet className="size-4 text-[var(--primary)]" />
          </CardHeader>
          <CardContent>
            <p
              data-testid="kpi-liquid-assets"
              className="tabular-nums text-2xl font-bold"
            >
              {formatMoneyTR(data.summary.liquidAssetsMinor, cur)}
            </p>
            <p className="mt-1 text-xs text-[var(--muted-foreground)]">
              Net varlık (borç düşülmüş):{" "}
              <span className="tabular-nums font-medium text-[var(--foreground)]">
                {formatMoneyTR(data.summary.netWorthMinor, cur)}
              </span>
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardDescription>Dönem Geliri</CardDescription>
            <TrendingUp className="size-4 text-emerald-600" />
          </CardHeader>
          <CardContent>
            <p
              data-testid="kpi-income"
              className="tabular-nums text-2xl font-bold text-emerald-600 dark:text-emerald-400"
            >
              {formatMoneyTR(data.summary.incomeMinor, cur)}
            </p>
            <p className="mt-1 text-xs text-[var(--muted-foreground)]">
              Önceki dönem:{" "}
              <span className="tabular-nums">
                {formatMoneyTR(data.previousSummary.incomeMinor, cur)}
              </span>
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardDescription>Dönem Gideri</CardDescription>
            <TrendingDown className="size-4 text-rose-600" />
          </CardHeader>
          <CardContent>
            <p
              data-testid="kpi-expense"
              className="tabular-nums text-2xl font-bold text-rose-600 dark:text-rose-400"
            >
              {formatMoneyTR(data.summary.expenseMinor, cur)}
            </p>
            <p className="mt-1 text-xs text-[var(--muted-foreground)]">
              Önceki dönem:{" "}
              <span className="tabular-nums">
                {formatMoneyTR(data.previousSummary.expenseMinor, cur)}
              </span>
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardDescription>Net Durum & Tasarruf Oranı</CardDescription>
            <PiggyBank className="size-4 text-[var(--primary)]" />
          </CardHeader>
          <CardContent>
            <div className="flex items-baseline justify-between gap-2">
              <p
                data-testid="kpi-net-cashflow"
                className={cn(
                  "tabular-nums text-2xl font-bold",
                  data.summary.netCashflowMinor >= 0n
                    ? "text-emerald-600 dark:text-emerald-400"
                    : "text-rose-600 dark:text-rose-400",
                )}
              >
                {formatMoneyTR(data.summary.netCashflowMinor, cur)}
              </p>
              <Badge
                variant={
                  data.summary.savingsRatePercent >= 20
                    ? "success"
                    : data.summary.savingsRatePercent >= 0
                      ? "default"
                      : "destructive"
                }
              >
                %{data.summary.savingsRatePercent.toFixed(1)}
              </Badge>
            </div>
            <p className="mt-1 text-xs text-[var(--muted-foreground)]">
              Geçen aya kıyasla tasarruf farkı:{" "}
              <span className="tabular-nums font-medium">
                {savingsDeltaMinor >= 0n ? "+" : ""}
                {formatMoneyTR(savingsDeltaMinor, cur)}
              </span>
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardDescription>Toplam Kredi Kartı Borcu</CardDescription>
            <CreditCard className="size-4 text-amber-600" />
          </CardHeader>
          <CardContent>
            <div className="flex items-center justify-between gap-2">
              <p
                data-testid="kpi-cc-debt"
                className="tabular-nums text-2xl font-bold text-amber-600 dark:text-amber-400"
              >
                {formatMoneyTR(data.summary.creditCardDebtMinor, cur)}
              </p>
              {data.summary.creditCardDebtMinor > 0n && (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    const firstCc = data.accountBalances.find(
                      (a) =>
                        a.currency === cur &&
                        a.accountType === "credit_card" &&
                        a.creditCardDebtMinor > 0n,
                    );
                    setPayDebtAccountId(firstCc?.accountId);
                    setTransferOpen(true);
                  }}
                >
                  Borç Öde
                </Button>
              )}
            </div>
            <p className="mt-1 text-xs text-[var(--muted-foreground)]">
              Kart borcu ödemeleri transfer olarak işlenir, çift gider yazılmaz.
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardDescription>Ay Sonu Tahmini Bakiye</CardDescription>
            <CalendarClock className="size-4 text-[var(--primary)]" />
          </CardHeader>
          <CardContent>
            <p
              data-testid="kpi-projected-balance"
              className="tabular-nums text-2xl font-bold"
            >
              {formatMoneyTR(data.summary.projectedEndOfPeriodBalanceMinor, cur)}
            </p>
            <p className="mt-1 text-xs text-[var(--muted-foreground)]">
              Beklenen:{" "}
              <span className="tabular-nums text-emerald-600">
                +{formatMoneyTR(data.summary.expectedRemainingIncomeMinor, cur)}
              </span>{" "}
              /{" "}
              <span className="tabular-nums text-rose-600">
                -{formatMoneyTR(data.summary.expectedRemainingExpenseMinor, cur)}
              </span>
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Hesap Bakiyeleri Şeridi */}
      {data.accountBalances.length > 0 && (
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-3">
            <div>
              <CardTitle>Hesap Bakiyeleri</CardTitle>
              <CardDescription>
                Hangi hesabınızda ne kadar bakiye veya borç olduğunu görün.
              </CardDescription>
            </div>
            <Button asChild variant="ghost" size="sm">
              <Link href="/hesaplar">Tümünü Yönet</Link>
            </Button>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {data.accountBalances.map((acc) => (
                <div
                  key={acc.accountId}
                  className="rounded-xl border border-[var(--border)] bg-[var(--secondary)]/30 p-3.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate text-sm font-semibold">
                      {acc.name}
                    </span>
                    <Badge variant="secondary">{acc.currency}</Badge>
                  </div>
                  <p
                    className={cn(
                      "tabular-nums mt-2 text-lg font-bold",
                      acc.accountType === "credit_card" && acc.creditCardDebtMinor > 0n
                        ? "text-rose-600 dark:text-rose-400"
                        : "",
                    )}
                  >
                    {acc.accountType === "credit_card" && acc.creditCardDebtMinor > 0n
                      ? `-${formatMoneyTR(acc.creditCardDebtMinor, acc.currency)}`
                      : formatMoneyTR(acc.currentBalanceMinor, acc.currency)}
                  </p>
                  <p className="mt-0.5 text-[11px] text-[var(--muted-foreground)]">
                    {acc.accountType === "credit_card"
                      ? "Güncel Kart Borcu"
                      : "Kullanılabilir Bakiye"}
                  </p>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Grafikler: Donut & 6 Aylık Gelir-Gider */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Kategori Bazlı Harcamalar</CardTitle>
            <CardDescription>
              Bu dönem en çok hangi kategorilerde harcama yaptınız?
            </CardDescription>
          </CardHeader>
          <CardContent>
            {data.categoryExpenses.length === 0 ? (
              <p className="py-16 text-center text-sm text-[var(--muted-foreground)]">
                Bu dönemde henüz gider kaydı bulunmuyor.
              </p>
            ) : (
              <div className="grid grid-cols-1 items-center gap-4 sm:grid-cols-2">
                <div className="h-56 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={data.categoryExpenses}
                        dataKey="amountNumber"
                        nameKey="name"
                        innerRadius={52}
                        outerRadius={82}
                        paddingAngle={2}
                      >
                        {data.categoryExpenses.map((entry) => (
                          <Cell key={entry.categoryId} fill={entry.color} />
                        ))}
                      </Pie>
                      <Tooltip
                        formatter={(value) =>
                          formatMoneyTR(Number(value ?? 0), cur)
                        }
                      />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
                <div className="space-y-2">
                  {data.categoryExpenses.slice(0, 6).map((cat) => (
                    <div
                      key={cat.categoryId}
                      className="flex items-center justify-between text-xs"
                    >
                      <div className="flex items-center gap-2 truncate">
                        <span
                          className="size-2.5 shrink-0 rounded-full"
                          style={{ backgroundColor: cat.color }}
                        />
                        <span className="truncate font-medium">{cat.name}</span>
                      </div>
                      <span className="tabular-nums font-semibold">
                        {formatMoneyTR(BigInt(cat.amountMinor), cur)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Son 6 Dönem Gelir - Gider</CardTitle>
            <CardDescription>
              Dönemsel gelir ve harcama dengenizi karşılaştırın.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="h-56 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data.sixMonthTrend}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                  <XAxis dataKey="label" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} width={56} />
                  <Tooltip
                    formatter={(value) => formatMoneyTR(Number(value ?? 0), cur)}
                  />
                  <Bar
                    dataKey="income"
                    name="Gelir"
                    fill="#10b981"
                    radius={[6, 6, 0, 0]}
                  />
                  <Bar
                    dataKey="expense"
                    name="Gider"
                    fill="#f43f5e"
                    radius={[6, 6, 0, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Aylık Nakit Akışı & Bütçe Kullanım Oranları */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Aylık Kümülatif Nakit Akışı</CardTitle>
            <CardDescription>
              Dönem içi net nakit birikim seyri ({cur})
            </CardDescription>
          </CardHeader>
          <CardContent>
            {data.dailyCashflow.length === 0 ? (
              <p className="py-14 text-center text-sm text-[var(--muted-foreground)]">
                Nakit akışı grafiği için işlem bekleniyor.
              </p>
            ) : (
              <div className="h-52 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={data.dailyCashflow}>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                    <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                    <YAxis tick={{ fontSize: 11 }} width={56} />
                    <Tooltip
                      formatter={(value) => formatMoneyTR(Number(value ?? 0), cur)}
                    />
                    <Area
                      type="monotone"
                      dataKey="netCumulative"
                      name="Net Akış"
                      stroke="#2563eb"
                      fill="#3b82f6"
                      fillOpacity={0.18}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-3">
            <div>
              <CardTitle>Bütçe Kullanım Oranları</CardTitle>
              <CardDescription>
                %80 üzeri uyarı, %100 üzeri bütçe aşımı gösterir.
              </CardDescription>
            </div>
            <Button asChild variant="ghost" size="sm">
              <Link href="/butceler">Bütçeler</Link>
            </Button>
          </CardHeader>
          <CardContent>
            {data.budgetStatuses.length === 0 ? (
              <p className="py-10 text-center text-sm text-[var(--muted-foreground)]">
                Henüz tanımlı bütçe bulunmuyor.
              </p>
            ) : (
              <div className="space-y-3.5">
                {data.budgetStatuses.slice(0, 5).map((b) => (
                  <div key={b.budgetId} className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <div className="flex items-center gap-2">
                        <span className="font-semibold">{b.categoryName}</span>
                        {b.level === "warning" && (
                          <Badge variant="warning">
                            <AlertTriangle className="mr-1 size-3" />
                            %80 Uyarı
                          </Badge>
                        )}
                        {b.level === "exceeded" && (
                          <Badge variant="destructive">Bütçe Aşımı</Badge>
                        )}
                      </div>
                      <span className="tabular-nums text-[var(--muted-foreground)]">
                        {formatMoneyTR(b.spentMinor, b.currency)} /{" "}
                        {formatMoneyTR(b.limitMinor, b.currency)}
                      </span>
                    </div>
                    <Progress
                      value={Math.min(100, b.usagePercent)}
                      indicatorClassName={
                        b.level === "exceeded"
                          ? "bg-rose-600"
                          : b.level === "warning"
                            ? "bg-amber-500"
                            : "bg-emerald-600"
                      }
                    />
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Son İşlemler ve Yaklaşan Ödemeler */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-3">
            <div>
              <CardTitle>Son İşlemler</CardTitle>
              <CardDescription>En son gelir, gider ve transferler</CardDescription>
            </div>
            <Button asChild variant="ghost" size="sm">
              <Link href="/islemler">Tüm İşlemler</Link>
            </Button>
          </CardHeader>
          <CardContent>
            {data.recentItems.length === 0 ? (
              <p className="py-8 text-center text-sm text-[var(--muted-foreground)]">
                Henüz işlem kaydı yok. Sağ alttaki + butonuyla ilk işleminizi
                ekleyin.
              </p>
            ) : (
              <div className="divide-y divide-[var(--border)]">
                {data.recentItems.map((item) => (
                  <div
                    key={`${item.kind}-${item.id}`}
                    className="flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        className={cn(
                          "flex size-9 shrink-0 items-center justify-center rounded-xl",
                          item.type === "income"
                            ? "bg-emerald-500/10 text-emerald-600"
                            : item.type === "expense"
                              ? "bg-rose-500/10 text-rose-600"
                              : "bg-blue-500/10 text-blue-600",
                        )}
                      >
                        {item.type === "income" ? (
                          <ArrowUpRight className="size-4" />
                        ) : item.type === "expense" ? (
                          <ArrowDownRight className="size-4" />
                        ) : (
                          <ArrowLeftRight className="size-4" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium">
                          {item.title}
                        </p>
                        <p className="truncate text-xs text-[var(--muted-foreground)]">
                          {item.subtitle}
                          {item.createdByName ? ` • ${item.createdByName}` : ""}
                          {" • "}
                          {formatDateTR(item.date, tz)}
                        </p>
                      </div>
                    </div>
                    <p
                      className={cn(
                        "tabular-nums shrink-0 text-sm font-semibold",
                        item.type === "income"
                          ? "text-emerald-600 dark:text-emerald-400"
                          : item.type === "expense"
                            ? "text-rose-600 dark:text-rose-400"
                            : "text-[var(--foreground)]",
                      )}
                    >
                      {item.type === "income"
                        ? "+"
                        : item.type === "expense"
                          ? "-"
                          : ""}
                      {formatMoneyTR(BigInt(item.amountMinor), item.currency)}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-3">
            <div>
              <CardTitle>Yaklaşan Ödemeler ve Gelirler</CardTitle>
              <CardDescription>
                Önümüzdeki 30 gün içinde planlanan tekrarlar
              </CardDescription>
            </div>
            <Button asChild variant="ghost" size="sm">
              <Link href="/tekrarlayan">Kurallar</Link>
            </Button>
          </CardHeader>
          <CardContent>
            {data.upcomingPayments.length === 0 ? (
              <p className="py-8 text-center text-sm text-[var(--muted-foreground)]">
                Yaklaşan planlı ödeme veya gelir kaydı bulunmuyor.
              </p>
            ) : (
              <div className="divide-y divide-[var(--border)]">
                {data.upcomingPayments.map((u, idx) => (
                  <div
                    key={`${u.ruleId}-${u.dueDate}-${idx}`}
                    className="flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium">{u.title}</p>
                      <p className="truncate text-xs text-[var(--muted-foreground)]">
                        {u.dueDate.split("-").reverse().join(".")} •{" "}
                        {u.accountName} • {u.categoryName}
                      </p>
                    </div>
                    <Badge
                      variant={u.type === "income" ? "success" : "warning"}
                      className="tabular-nums shrink-0"
                    >
                      {u.type === "income" ? "+" : "-"}
                      {formatMoneyTR(BigInt(u.amountMinor), u.currency)}
                    </Badge>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      <QuickTransactionSheet
        open={transferOpen}
        onOpenChange={setTransferOpen}
        userId={data.profile.id}
        accounts={accounts}
        categories={categories}
        tags={tags}
        defaultMode="transfer"
        defaultToAccountId={payDebtAccountId}
      />
    </div>
  );
}
