"use client";

import * as React from "react";
import { Download, FileSpreadsheet, FileText, FileJson } from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { formatMoneyTR } from "@/lib/financial/money";

export interface ReportsPayload {
  currency: string;
  currentMonthLabel: string;
  previousMonthLabel: string;
  monthlyIncomeMinor: string;
  monthlyExpenseMinor: string;
  monthlyNetMinor: string;
  monthlySavingsRate: number;
  prevMonthlyIncomeMinor: string;
  prevMonthlyExpenseMinor: string;
  prevMonthlyNetMinor: string;
  yearlyIncomeMinor: string;
  yearlyExpenseMinor: string;
  yearlyNetMinor: string;
  yearlySavingsRate: number;
  monthlyTrend: Array<{
    label: string;
    income: number;
    expense: number;
    net: number;
  }>;
  categoryBreakdown: Array<{
    name: string;
    color: string;
    type: "income" | "expense";
    totalMinor: string;
    count: number;
  }>;
  recipientExpenseBreakdown: Array<{
    name: string;
    totalMinor: string;
    count: number;
  }>;
  recipientIncomeBreakdown: Array<{
    name: string;
    totalMinor: string;
    count: number;
  }>;
}

export function ReportsView({ data }: { data: ReportsPayload }) {
  const cur = data.currency;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Raporlar</h1>
          <p className="text-sm text-[var(--muted-foreground)]">
            Aylık, yıllık, kategori, alıcı ve nakit akışı analizleri ({cur})
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <Button asChild variant="outline" size="sm">
            <a href="/api/exports?format=csv">
              <FileText className="size-4" />
              CSV İndir
            </a>
          </Button>
          <Button asChild variant="outline" size="sm">
            <a href="/api/exports?format=xlsx">
              <FileSpreadsheet className="size-4" />
              Excel (.xlsx)
            </a>
          </Button>
          <Button asChild variant="outline" size="sm">
            <a href="/api/exports?format=json">
              <FileJson className="size-4" />
              JSON
            </a>
          </Button>
        </div>
      </div>

      {/* Özet Karşılaştırma Kartları */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Aylık Özet ({data.currentMonthLabel})</CardTitle>
            <CardDescription>
              Önceki dönem: {data.previousMonthLabel}
            </CardDescription>
          </CardHeader>
          <CardContent className="grid grid-cols-2 gap-3 text-sm">
            <div className="rounded-xl bg-[var(--secondary)]/50 p-3">
              <span className="text-xs text-[var(--muted-foreground)]">
                Gelir
              </span>
              <p className="tabular-nums text-lg font-bold text-emerald-600">
                {formatMoneyTR(BigInt(data.monthlyIncomeMinor), cur)}
              </p>
            </div>
            <div className="rounded-xl bg-[var(--secondary)]/50 p-3">
              <span className="text-xs text-[var(--muted-foreground)]">
                Gider
              </span>
              <p className="tabular-nums text-lg font-bold text-rose-600">
                {formatMoneyTR(BigInt(data.monthlyExpenseMinor), cur)}
              </p>
            </div>
            <div className="rounded-xl bg-[var(--secondary)]/50 p-3">
              <span className="text-xs text-[var(--muted-foreground)]">
                Net Durum
              </span>
              <p className="tabular-nums text-lg font-bold">
                {formatMoneyTR(BigInt(data.monthlyNetMinor), cur)}
              </p>
            </div>
            <div className="rounded-xl bg-[var(--secondary)]/50 p-3">
              <span className="text-xs text-[var(--muted-foreground)]">
                Tasarruf Oranı
              </span>
              <p className="tabular-nums text-lg font-bold">
                %{data.monthlySavingsRate.toFixed(1)}
              </p>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Yıllık Özet (Son 12 Mali Dönem)</CardTitle>
            <CardDescription>
              Transferler ve açılış bakiyeleri hariç gerçek akış
            </CardDescription>
          </CardHeader>
          <CardContent className="grid grid-cols-2 gap-3 text-sm">
            <div className="rounded-xl bg-[var(--secondary)]/50 p-3">
              <span className="text-xs text-[var(--muted-foreground)]">
                Yıllık Gelir
              </span>
              <p className="tabular-nums text-lg font-bold text-emerald-600">
                {formatMoneyTR(BigInt(data.yearlyIncomeMinor), cur)}
              </p>
            </div>
            <div className="rounded-xl bg-[var(--secondary)]/50 p-3">
              <span className="text-xs text-[var(--muted-foreground)]">
                Yıllık Gider
              </span>
              <p className="tabular-nums text-lg font-bold text-rose-600">
                {formatMoneyTR(BigInt(data.yearlyExpenseMinor), cur)}
              </p>
            </div>
            <div className="rounded-xl bg-[var(--secondary)]/50 p-3">
              <span className="text-xs text-[var(--muted-foreground)]">
                Yıllık Net
              </span>
              <p className="tabular-nums text-lg font-bold">
                {formatMoneyTR(BigInt(data.yearlyNetMinor), cur)}
              </p>
            </div>
            <div className="rounded-xl bg-[var(--secondary)]/50 p-3">
              <span className="text-xs text-[var(--muted-foreground)]">
                Yıllık Tasarruf
              </span>
              <p className="tabular-nums text-lg font-bold">
                %{data.yearlySavingsRate.toFixed(1)}
              </p>
            </div>
          </CardContent>
        </Card>
      </div>

      <Tabs defaultValue="cashflow">
        <TabsList className="w-full sm:w-auto">
          <TabsTrigger value="cashflow">Gelir-Gider & Nakit Akışı</TabsTrigger>
          <TabsTrigger value="categories">Kategori Analizi</TabsTrigger>
          <TabsTrigger value="recipients">Alıcı / Kaynak Analizi</TabsTrigger>
        </TabsList>

        <TabsContent value="cashflow">
          <Card>
            <CardHeader>
              <CardTitle>Son 12 Dönem Nakit Akış Karşılaştırması</CardTitle>
              <CardDescription>
                Dönemsel gelir ve gider dağılımı
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="h-72 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.monthlyTrend}>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                    <XAxis dataKey="label" tick={{ fontSize: 11 }} />
                    <YAxis tick={{ fontSize: 11 }} width={60} />
                    <Tooltip
                      formatter={(v) => formatMoneyTR(Number(v ?? 0), cur)}
                    />
                    <Bar dataKey="income" name="Gelir" fill="#10b981" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="expense" name="Gider" fill="#f43f5e" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="categories">
          <Card>
            <CardHeader>
              <CardTitle>Kategori Bazlı Dağılım (Son 12 Dönem)</CardTitle>
              <CardDescription>
                En yüksek harcama ve gelir kalemleriniz
              </CardDescription>
            </CardHeader>
            <CardContent>
              {data.categoryBreakdown.length === 0 ? (
                <p className="py-10 text-center text-sm text-[var(--muted-foreground)]">
                  Henüz kategori analizi için veri bulunmuyor.
                </p>
              ) : (
                <div className="divide-y divide-[var(--border)]">
                  {data.categoryBreakdown.map((item, idx) => (
                    <div
                      key={`${item.type}-${item.name}-${idx}`}
                      className="flex items-center justify-between py-3"
                    >
                      <div className="flex items-center gap-3">
                        <span
                          className="size-3 rounded-full"
                          style={{ backgroundColor: item.color }}
                        />
                        <div>
                          <p className="text-sm font-medium">{item.name}</p>
                          <p className="text-xs text-[var(--muted-foreground)]">
                            {item.count} işlem
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <Badge
                          variant={
                            item.type === "income" ? "success" : "secondary"
                          }
                        >
                          {item.type === "income" ? "Gelir" : "Gider"}
                        </Badge>
                        <span className="tabular-nums text-sm font-bold">
                          {formatMoneyTR(BigInt(item.totalMinor), cur)}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="recipients">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle>En Çok Ödeme Yapılan Yerler / Kişiler</CardTitle>
                <CardDescription>
                  Hangi alıcıya toplam ne kadar ödeme yaptınız?
                </CardDescription>
              </CardHeader>
              <CardContent>
                {data.recipientExpenseBreakdown.length === 0 ? (
                  <p className="py-8 text-center text-sm text-[var(--muted-foreground)]">
                    Alıcı bilgili gider kaydı bulunmuyor.
                  </p>
                ) : (
                  <div className="divide-y divide-[var(--border)]">
                    {data.recipientExpenseBreakdown.map((r) => (
                      <div
                        key={r.name}
                        className="flex items-center justify-between py-2.5 text-sm"
                      >
                        <div>
                          <p className="font-medium">{r.name}</p>
                          <p className="text-xs text-[var(--muted-foreground)]">
                            {r.count} işlem
                          </p>
                        </div>
                        <span className="tabular-nums font-bold text-rose-600">
                          {formatMoneyTR(BigInt(r.totalMinor), cur)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Gelir Kaynakları</CardTitle>
                <CardDescription>
                  Kimden toplam ne kadar gelir elde ettiniz?
                </CardDescription>
              </CardHeader>
              <CardContent>
                {data.recipientIncomeBreakdown.length === 0 ? (
                  <p className="py-8 text-center text-sm text-[var(--muted-foreground)]">
                    Kaynak bilgili gelir kaydı bulunmuyor.
                  </p>
                ) : (
                  <div className="divide-y divide-[var(--border)]">
                    {data.recipientIncomeBreakdown.map((r) => (
                      <div
                        key={r.name}
                        className="flex items-center justify-between py-2.5 text-sm"
                      >
                        <div>
                          <p className="font-medium">{r.name}</p>
                          <p className="text-xs text-[var(--muted-foreground)]">
                            {r.count} işlem
                          </p>
                        </div>
                        <span className="tabular-nums font-bold text-emerald-600">
                          {formatMoneyTR(BigInt(r.totalMinor), cur)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        </TabsContent>
      </Tabs>

      <Card>
        <CardContent className="flex flex-col items-start justify-between gap-3 p-5 sm:flex-row sm:items-center">
          <div>
            <p className="text-sm font-semibold">Güvenli Veri Dışa Aktarma</p>
            <p className="text-xs text-[var(--muted-foreground)]">
              CSV çıktıları formül enjeksiyonuna karşı korumalıdır; Excel (.xlsx)
              dosyaları işlemler ve transferler için ayrı sayfa içerir.
            </p>
          </div>
          <Button asChild variant="secondary">
            <a href="/api/exports?format=xlsx">
              <Download className="size-4" />
              Tüm Veriyi İndir (.xlsx)
            </a>
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
