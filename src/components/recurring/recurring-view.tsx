"use client";

import * as React from "react";
import { CalendarClock, Loader2, Play, Plus, Trash2 } from "lucide-react";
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import {
  createRecurringRuleAction,
  runDueRecurringNowAction,
  softDeleteRecurringRuleAction,
  toggleRecurringRuleAction,
} from "@/features/recurring/actions";
import { formatMoneyTR, parseDecimalToMinor } from "@/lib/financial/money";
import type {
  AccountSummaryRow,
  CategoryRow,
  RecurringRuleRow,
} from "@/services/finance-data";
import { cn } from "@/lib/utils/cn";

const FREQUENCY_LABELS: Record<RecurringRuleRow["frequency"], string> = {
  daily: "Günlük",
  weekly: "Haftalık",
  monthly: "Aylık",
  yearly: "Yıllık",
};

export function RecurringView({
  rules,
  accounts,
  categories,
}: {
  rules: RecurringRuleRow[];
  accounts: AccountSummaryRow[];
  categories: CategoryRow[];
}) {
  const [dialogOpen, setDialogOpen] = React.useState(false);
  const [type, setType] = React.useState<"expense" | "income">("expense");
  const [amount, setAmount] = React.useState("");
  const [accountId, setAccountId] = React.useState(accounts[0]?.id ?? "");
  const [categoryId, setCategoryId] = React.useState("");
  const [frequency, setFrequency] =
    React.useState<RecurringRuleRow["frequency"]>("monthly");
  const [startDate, setStartDate] = React.useState(
    new Date().toISOString().slice(0, 10),
  );
  const [endDate, setEndDate] = React.useState("");
  const [recipient, setRecipient] = React.useState("");
  const [description, setDescription] = React.useState("");
  const [saving, setSaving] = React.useState(false);
  const [runningNow, setRunningNow] = React.useState(false);
  const [deleteId, setDeleteId] = React.useState<string | null>(null);

  const filteredCategories = React.useMemo(
    () => categories.filter((c) => c.type === type),
    [categories, type],
  );

  const effectiveCategoryId = filteredCategories.some(
    (c) => c.id === categoryId,
  )
    ? categoryId
    : (filteredCategories[0]?.id ?? "");

  const accountMap = new Map(accounts.map((a) => [a.id, a]));
  const categoryMap = new Map(categories.map((c) => [c.id, c]));

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await createRecurringRuleAction({
        type,
        amount,
        account_id: accountId,
        category_id: effectiveCategoryId,
        frequency,
        start_date: startDate,
        end_date: endDate || null,
        recipient_name: recipient || null,
        description: description || null,
      });
      if (!res.ok) {
        toast.error(res.error ?? "Kural oluşturulamadı.");
        return;
      }
      toast.success("Tekrarlayan işlem kuralı oluşturuldu.");
      setDialogOpen(false);
      setAmount("");
      setRecipient("");
      setDescription("");
    } finally {
      setSaving(false);
    }
  }

  async function handleRunNow() {
    setRunningNow(true);
    try {
      const res = await runDueRecurringNowAction();
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      const count = res.data?.createdCount ?? 0;
      toast.success(
        count > 0
          ? `${count} adet vadesi gelmiş işlem oluşturuldu.`
          : "Şu an vadesi gelmiş bekleyen kural bulunmuyor.",
      );
    } finally {
      setRunningNow(false);
    }
  }

  async function handleDelete() {
    if (!deleteId) return;
    const res = await softDeleteRecurringRuleAction(deleteId);
    if (!res.ok) toast.error(res.error);
    else toast.success("Kural silindi.");
    setDeleteId(null);
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">
            Tekrarlayan İşlemler
          </h1>
          <p className="text-sm text-[var(--muted-foreground)]">
            Kira, maaş, fatura ve abonelik kurallarınız otomatik ve mükerrerliksiz
            işlenir.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            variant="outline"
            disabled={runningNow}
            onClick={handleRunNow}
          >
            {runningNow ? (
              <Loader2 className="size-4 animate-spin" />
            ) : (
              <Play className="size-4" />
            )}
            Vadesi Gelenleri Çalıştır
          </Button>
          <Button
            type="button"
            onClick={() => setDialogOpen(true)}
            disabled={accounts.length === 0}
          >
            <Plus className="size-4" />
            Yeni Kural
          </Button>
        </div>
      </div>

      {rules.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center justify-center gap-3 py-14 text-center">
            <CalendarClock className="size-10 text-[var(--muted-foreground)]" />
            <div>
              <p className="font-semibold">Henüz tekrarlayan kuralınız yok</p>
              <p className="text-sm text-[var(--muted-foreground)]">
                Düzenli maaş, kira veya faturalarınızı tanımlayarak ay sonu
                bakiyenizi önceden görün.
              </p>
            </div>
          </CardContent>
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {rules.map((rule) => {
            const acc = accountMap.get(rule.account_id);
            const cat = categoryMap.get(rule.category_id);
            return (
              <Card
                key={rule.id}
                className={cn(!rule.is_active && "opacity-70")}
              >
                <CardHeader className="flex flex-row items-start justify-between pb-3">
                  <div>
                    <CardTitle className="flex items-center gap-2">
                      <span>
                        {rule.description ||
                          rule.recipient_name ||
                          cat?.name ||
                          "Kural"}
                      </span>
                      <Badge variant="secondary">
                        {FREQUENCY_LABELS[rule.frequency]}
                      </Badge>
                    </CardTitle>
                    <CardDescription>
                      {acc?.name ?? "Hesap"} • {cat?.name ?? "Kategori"}
                    </CardDescription>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <Switch
                      aria-label="Kural aktif durumu"
                      checked={rule.is_active}
                      onCheckedChange={async (checked) => {
                        const res = await toggleRecurringRuleAction(
                          rule.id,
                          checked,
                        );
                        if (!res.ok) toast.error(res.error);
                      }}
                    />
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      aria-label="Kuralı sil"
                      onClick={() => setDeleteId(rule.id)}
                    >
                      <Trash2 className="size-4 text-rose-600" />
                    </Button>
                  </div>
                </CardHeader>
                <CardContent className="flex items-center justify-between">
                  <div>
                    <p className="text-xs text-[var(--muted-foreground)]">
                      Sonraki Ödeme / İşlem Tarihi
                    </p>
                    <p className="text-sm font-medium">
                      {rule.next_run_date.split("-").reverse().join(".")}
                    </p>
                  </div>
                  <span
                    className={cn(
                      "tabular-nums text-lg font-bold",
                      rule.type === "income"
                        ? "text-emerald-600"
                        : "text-rose-600",
                    )}
                  >
                    {rule.type === "income" ? "+" : "-"}
                    {formatMoneyTR(
                      parseDecimalToMinor(rule.amount),
                      rule.currency,
                    )}
                  </span>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Yeni Tekrarlayan İşlem Kuralı</DialogTitle>
            <DialogDescription>
              Her tekrar dönemi benzersiz anahtarla üretilir; asla çift kayıt
              oluşmaz.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleCreate} className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Tür</Label>
                <Select
                  value={type}
                  onValueChange={(v) => setType(v as "income" | "expense")}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="expense">Gider</SelectItem>
                    <SelectItem value="income">Gelir</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="rec-amt">Tutar</Label>
                <Input
                  id="rec-amt"
                  inputMode="decimal"
                  required
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  placeholder="0,00"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Hesap</Label>
                <Select value={accountId} onValueChange={setAccountId}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {accounts.map((a) => (
                      <SelectItem key={a.id} value={a.id}>
                        {a.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label>Kategori</Label>
                <Select value={effectiveCategoryId} onValueChange={setCategoryId}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {filteredCategories.map((c) => (
                      <SelectItem key={c.id} value={c.id}>
                        {c.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2">
              <div className="space-y-1.5">
                <Label>Sıklık</Label>
                <Select
                  value={frequency}
                  onValueChange={(v) =>
                    setFrequency(v as RecurringRuleRow["frequency"])
                  }
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="daily">Günlük</SelectItem>
                    <SelectItem value="weekly">Haftalık</SelectItem>
                    <SelectItem value="monthly">Aylık</SelectItem>
                    <SelectItem value="yearly">Yıllık</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="rec-start">Başlangıç</Label>
                <Input
                  id="rec-start"
                  type="date"
                  required
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="rec-end">Bitiş (Ops.)</Label>
                <Input
                  id="rec-end"
                  type="date"
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="rec-who">Alıcı / Kaynak</Label>
                <Input
                  id="rec-who"
                  value={recipient}
                  onChange={(e) => setRecipient(e.target.value)}
                  placeholder="Örn. Ev Sahibi, İşveren"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="rec-desc">Açıklama</Label>
                <Input
                  id="rec-desc"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Örn. Aylık kira"
                />
              </div>
            </div>

            <Button type="submit" className="w-full" disabled={saving}>
              {saving && <Loader2 className="size-4 animate-spin" />}
              Kuralı Kaydet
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
            <AlertDialogTitle>Kuralı silmek istiyor musunuz?</AlertDialogTitle>
            <AlertDialogDescription>
              Daha önce oluşturulmuş geçmiş işlemleriniz silinmez; yalnızca
              gelecek tekrarlar durdurulur.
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
