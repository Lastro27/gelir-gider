"use client";

import * as React from "react";
import { AlertTriangle, Loader2, PieChart, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  softDeleteBudgetAction,
  upsertBudgetAction,
} from "@/features/budgets/actions";
import type { ComputedBudgetStatus } from "@/lib/financial/calculations";
import { formatMoneyTR } from "@/lib/financial/money";
import type { CategoryRow } from "@/services/finance-data";
import { cn } from "@/lib/utils/cn";

export function BudgetsView({
  budgets,
  expenseCategories,
  defaultCurrency,
  periodLabel,
}: {
  budgets: ComputedBudgetStatus[];
  expenseCategories: CategoryRow[];
  defaultCurrency: string;
  periodLabel: string;
}) {
  const [dialogOpen, setDialogOpen] = React.useState(false);
  const [categoryId, setCategoryId] = React.useState(
    expenseCategories[0]?.id ?? "",
  );
  const [currency, setCurrency] = React.useState(defaultCurrency || "TRY");
  const [limitAmount, setLimitAmount] = React.useState("");
  const [threshold, setThreshold] = React.useState("80");
  const [saving, setSaving] = React.useState(false);
  const [deleteId, setDeleteId] = React.useState<string | null>(null);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await upsertBudgetAction({
        category_id: categoryId,
        currency,
        limit_amount: limitAmount,
        alert_threshold_percent: Number(threshold) || 80,
      });
      if (!res.ok) {
        toast.error(res.error ?? "Bütçe kaydedilemedi.");
        return;
      }
      toast.success("Kategori bütçesi kaydedildi.");
      setDialogOpen(false);
      setLimitAmount("");
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete() {
    if (!deleteId) return;
    const res = await softDeleteBudgetAction(deleteId);
    if (!res.ok) {
      toast.error(res.error ?? "Bütçe silinemedi.");
    } else {
      toast.success("Bütçe kaldırıldı.");
    }
    setDeleteId(null);
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Bütçeler</h1>
          <p className="text-sm text-[var(--muted-foreground)]">
            Aktif mali dönem: {periodLabel} • %80 uyarı ve %100 aşım takibi
          </p>
        </div>
        <Button type="button" onClick={() => setDialogOpen(true)}>
          <Plus className="size-4" />
          Bütçe Tanımla
        </Button>
      </div>

      {budgets.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center justify-center gap-3 py-14 text-center">
            <PieChart className="size-10 text-[var(--muted-foreground)]" />
            <div>
              <p className="font-semibold">Henüz kategori bütçesi yok</p>
              <p className="text-sm text-[var(--muted-foreground)]">
                Market, Fatura veya Yemek gibi kategorilere aylık harcama limiti
                koyarak uyarılar alın.
              </p>
            </div>
            <Button type="button" onClick={() => setDialogOpen(true)}>
              <Plus className="size-4" />
              İlk Bütçeyi Oluştur
            </Button>
          </CardContent>
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {budgets.map((b) => (
            <Card key={b.budgetId}>
              <CardHeader className="flex flex-row items-start justify-between pb-3">
                <div>
                  <CardTitle className="flex items-center gap-2">
                    <span
                      className="size-3 rounded-full"
                      style={{ backgroundColor: b.categoryColor }}
                    />
                    <span>{b.categoryName}</span>
                    {b.level === "warning" && (
                      <Badge variant="warning">
                        <AlertTriangle className="mr-1 size-3" />
                        %80 Uyarı
                      </Badge>
                    )}
                    {b.level === "exceeded" && (
                      <Badge variant="destructive">Bütçe Aşımı</Badge>
                    )}
                  </CardTitle>
                  <CardDescription>
                    Kullanım oranı: %{b.usagePercent.toFixed(1)}
                  </CardDescription>
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label="Bütçeyi sil"
                  onClick={() => setDeleteId(b.budgetId)}
                >
                  <Trash2 className="size-4 text-rose-600" />
                </Button>
              </CardHeader>
              <CardContent className="space-y-3">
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
                <div className="grid grid-cols-3 gap-2 text-xs">
                  <div>
                    <span className="text-[var(--muted-foreground)]">Limit</span>
                    <p className="tabular-nums font-semibold">
                      {formatMoneyTR(b.limitMinor, b.currency)}
                    </p>
                  </div>
                  <div>
                    <span className="text-[var(--muted-foreground)]">
                      Harcanan
                    </span>
                    <p className="tabular-nums font-semibold">
                      {formatMoneyTR(b.spentMinor, b.currency)}
                    </p>
                  </div>
                  <div>
                    <span className="text-[var(--muted-foreground)]">Kalan</span>
                    <p
                      className={cn(
                        "tabular-nums font-semibold",
                        b.remainingMinor < 0n
                          ? "text-rose-600"
                          : "text-emerald-600",
                      )}
                    >
                      {formatMoneyTR(b.remainingMinor, b.currency)}
                    </p>
                  </div>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Kategori Bütçesi Tanımla</DialogTitle>
            <DialogDescription>
              Aynı kategori için mevcut bütçe varsa limiti güncellenir.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSave} className="space-y-4">
            <div className="space-y-1.5">
              <Label>Gider Kategorisi</Label>
              <Select value={categoryId} onValueChange={setCategoryId}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {expenseCategories.map((c) => (
                    <SelectItem key={c.id} value={c.id}>
                      {c.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="budget-limit">Aylık Limit</Label>
                <Input
                  id="budget-limit"
                  inputMode="decimal"
                  required
                  value={limitAmount}
                  onChange={(e) => setLimitAmount(e.target.value)}
                  placeholder="5000"
                />
              </div>
              <div className="space-y-1.5">
                <Label>Para Birimi</Label>
                <Select value={currency} onValueChange={setCurrency}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="TRY">TRY</SelectItem>
                    <SelectItem value="USD">USD</SelectItem>
                    <SelectItem value="EUR">EUR</SelectItem>
                    <SelectItem value="GBP">GBP</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="budget-thresh">Uyarı Eşiği (%)</Label>
              <Input
                id="budget-thresh"
                type="number"
                min={1}
                max={100}
                value={threshold}
                onChange={(e) => setThreshold(e.target.value)}
              />
            </div>
            <Button type="submit" className="w-full" disabled={saving}>
              {saving && <Loader2 className="size-4 animate-spin" />}
              Bütçeyi Kaydet
            </Button>
          </form>
        </DialogContent>
      </Dialog>

      <AlertDialog
        open={Boolean(deleteId)}
        onOpenChange={(open) => !open && setDeleteId(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Bütçeyi silmek istiyor musunuz?</AlertDialogTitle>
            <AlertDialogDescription>
              Bu kategori için aylık limit takibi durdurulacaktır.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Vazgeç</AlertDialogCancel>
            <AlertDialogAction onClick={handleDelete}>Sil</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
