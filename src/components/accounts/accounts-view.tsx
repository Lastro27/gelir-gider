"use client";

import * as React from "react";
import {
  ArrowLeftRight,
  Banknote,
  CreditCard,
  Landmark,
  Loader2,
  Pencil,
  Plus,
  Trash2,
  Wallet,
} from "lucide-react";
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
  createAccountAction,
  executeTransferAction,
  softDeleteAccountAction,
  toggleAccountActiveAction,
  updateAccountAction,
} from "@/features/accounts/actions";
import { formatMoneyTR, parseDecimalToMinor } from "@/lib/financial/money";
import { formatDateTR } from "@/lib/financial/periods";
import type { AccountSummaryRow } from "@/services/finance-data";
import { cn } from "@/lib/utils/cn";

const ACCOUNT_TYPE_LABELS: Record<AccountSummaryRow["account_type"], string> = {
  cash: "Nakit",
  bank_account: "Banka Hesabı",
  debit_card: "Banka Kartı",
  credit_card: "Kredi Kartı",
  other: "Diğer",
};

const ACCOUNT_COLORS = [
  "#2563eb",
  "#059669",
  "#0891b2",
  "#d97706",
  "#dc2626",
  "#475569",
];

export interface AccountRecentMovement {
  id: string;
  accountId: string;
  title: string;
  type: "income" | "expense" | "transfer_in" | "transfer_out";
  amount: number;
  currency: string;
  date: string;
}

export function AccountsView({
  accounts,
  movements,
  defaultCurrency,
  timezone,
}: {
  accounts: AccountSummaryRow[];
  movements: AccountRecentMovement[];
  defaultCurrency: string;
  timezone: string;
}) {
  const [dialogOpen, setDialogOpen] = React.useState(false);
  const [editing, setEditing] = React.useState<AccountSummaryRow | null>(null);
  const [deleteTarget, setDeleteTarget] =
    React.useState<AccountSummaryRow | null>(null);
  const [transferOpen, setTransferOpen] = React.useState(false);

  // Account Form state
  const [name, setName] = React.useState("");
  const [accountType, setAccountType] =
    React.useState<AccountSummaryRow["account_type"]>("bank_account");
  const [bankName, setBankName] = React.useState("");
  const [currency, setCurrency] = React.useState(defaultCurrency || "TRY");
  const [openingBalance, setOpeningBalance] = React.useState("0");
  const [openingDate, setOpeningDate] = React.useState(
    new Date().toISOString().slice(0, 10),
  );
  const [color, setColor] = React.useState("#2563eb");
  const [saving, setSaving] = React.useState(false);

  // Transfer Form state
  const [fromId, setFromId] = React.useState("");
  const [toId, setToId] = React.useState("");
  const [transferAmount, setTransferAmount] = React.useState("");
  const [transferDesc, setTransferDesc] = React.useState("");
  const [transferSaving, setTransferSaving] = React.useState(false);

  function openCreate() {
    setEditing(null);
    setName("");
    setAccountType("bank_account");
    setBankName("");
    setCurrency(defaultCurrency || "TRY");
    setOpeningBalance("0");
    setOpeningDate(new Date().toISOString().slice(0, 10));
    setColor("#2563eb");
    setDialogOpen(true);
  }

  function openEdit(acc: AccountSummaryRow) {
    setEditing(acc);
    setName(acc.name);
    setAccountType(acc.account_type);
    setBankName(acc.bank_name ?? "");
    setCurrency(acc.currency);
    const displayOpening =
      acc.account_type === "credit_card" && acc.opening_balance < 0
        ? String(-acc.opening_balance)
        : String(acc.opening_balance);
    setOpeningBalance(displayOpening.replace(".", ","));
    setOpeningDate(acc.opening_balance_date);
    setColor(acc.color);
    setDialogOpen(true);
  }

  function openTransfer(preselectToId?: string) {
    const active = accounts.filter((a) => a.is_active);
    if (active.length < 2) {
      toast.error("Transfer için en az 2 aktif hesap gereklidir.");
      return;
    }
    if (preselectToId) {
      setToId(preselectToId);
      const source = active.find((a) => a.id !== preselectToId);
      setFromId(source?.id ?? active[0]!.id);
    } else {
      setFromId(active[0]!.id);
      setToId(active[1]!.id);
    }
    setTransferAmount("");
    setTransferDesc("");
    setTransferOpen(true);
  }

  async function handleSaveAccount(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = {
        name,
        account_type: accountType,
        bank_name: bankName || null,
        currency,
        opening_balance: openingBalance || "0",
        opening_balance_date: openingDate,
        color,
        icon: accountType === "credit_card" ? "credit-card" : "wallet",
      };

      const res = editing
        ? await updateAccountAction(editing.id, payload)
        : await createAccountAction(payload);

      if (!res.ok) {
        toast.error(res.error ?? "Hesap kaydedilemedi.");
        return;
      }

      toast.success(editing ? "Hesap güncellendi." : "Hesap oluşturuldu.");
      setDialogOpen(false);
    } finally {
      setSaving(false);
    }
  }

  async function handleDeleteAccount() {
    if (!deleteTarget) return;
    const res = await softDeleteAccountAction(deleteTarget.id);
    if (!res.ok) {
      toast.error(res.error ?? "Hesap silinemedi.");
    } else {
      toast.success("Hesap arşivlendi ve silindi.");
    }
    setDeleteTarget(null);
  }

  async function handleTransferSubmit(e: React.FormEvent) {
    e.preventDefault();
    setTransferSaving(true);
    try {
      const res = await executeTransferAction({
        from_account_id: fromId,
        to_account_id: toId,
        amount: transferAmount,
        transfer_date: new Date().toISOString(),
        description: transferDesc || "Hesaplar arası transfer",
        idempotency_key: crypto.randomUUID(),
      });
      if (!res.ok) {
        toast.error(res.error ?? "Transfer gerçekleştirilemedi.");
        return;
      }
      toast.success("Transfer başarıyla tamamlandı.");
      setTransferOpen(false);
    } finally {
      setTransferSaving(false);
    }
  }

  function renderIcon(type: AccountSummaryRow["account_type"]) {
    switch (type) {
      case "cash":
        return <Banknote className="size-5" />;
      case "credit_card":
      case "debit_card":
        return <CreditCard className="size-5" />;
      case "bank_account":
        return <Landmark className="size-5" />;
      default:
        return <Wallet className="size-5" />;
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Hesaplar</h1>
          <p className="text-sm text-[var(--muted-foreground)]">
            Banka, nakit, banka kartı ve kredi kartı bakiyelerinizi tek merkezden
            yönetin.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            variant="outline"
            onClick={() => openTransfer()}
          >
            <ArrowLeftRight className="size-4" />
            Para Aktar / Kart Öde
          </Button>
          <Button
            type="button"
            data-testid="new-account-btn"
            onClick={openCreate}
          >
            <Plus className="size-4" />
            Yeni Hesap
          </Button>
        </div>
      </div>

      {accounts.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center justify-center gap-3 py-14 text-center">
            <Wallet className="size-10 text-[var(--muted-foreground)]" />
            <div>
              <p className="font-semibold">Henüz hesabınız yok</p>
              <p className="text-sm text-[var(--muted-foreground)]">
                Nakit cüzdan veya banka hesabınızı ekleyerek başlayın.
              </p>
            </div>
            <Button type="button" onClick={openCreate}>
              <Plus className="size-4" />
              İlk Hesabı Ekle
            </Button>
          </CardContent>
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {accounts.map((acc) => {
            const accMovements = movements
              .filter((m) => m.accountId === acc.id)
              .slice(0, 4);

            return (
              <Card key={acc.id} className={cn(!acc.is_active && "opacity-70")}>
                <CardHeader className="pb-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <div
                        className="flex size-11 items-center justify-center rounded-xl text-white"
                        style={{ backgroundColor: acc.color }}
                      >
                        {renderIcon(acc.account_type)}
                      </div>
                      <div>
                        <CardTitle className="flex items-center gap-2">
                          <span>{acc.name}</span>
                          <Badge variant="secondary">{acc.currency}</Badge>
                        </CardTitle>
                        <CardDescription>
                          {ACCOUNT_TYPE_LABELS[acc.account_type]}
                          {acc.bank_name ? ` • ${acc.bank_name}` : ""}
                        </CardDescription>
                      </div>
                    </div>

                    <div className="flex items-center gap-1">
                      <Switch
                        aria-label={`${acc.name} aktif durumu`}
                        checked={acc.is_active}
                        onCheckedChange={async (checked) => {
                          const res = await toggleAccountActiveAction(
                            acc.id,
                            checked,
                          );
                          if (!res.ok) toast.error(res.error);
                        }}
                      />
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        aria-label={`${acc.name} düzenle`}
                        onClick={() => openEdit(acc)}
                      >
                        <Pencil className="size-4" />
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        aria-label={`${acc.name} sil`}
                        onClick={() => setDeleteTarget(acc)}
                      >
                        <Trash2 className="size-4 text-rose-600" />
                      </Button>
                    </div>
                  </div>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="flex flex-wrap items-end justify-between gap-2 rounded-xl bg-[var(--secondary)]/50 p-3.5">
                    <div>
                      <p className="text-xs text-[var(--muted-foreground)]">
                        {acc.account_type === "credit_card"
                          ? "Güncel Kart Borcu"
                          : "Güncel Bakiye"}
                      </p>
                      <p
                        className={cn(
                          "tabular-nums text-2xl font-bold",
                          acc.account_type === "credit_card" &&
                            acc.credit_card_debt > 0
                            ? "text-rose-600 dark:text-rose-400"
                            : "",
                        )}
                      >
                        {acc.account_type === "credit_card" &&
                        acc.credit_card_debt > 0
                          ? `-${formatMoneyTR(
                              parseDecimalToMinor(acc.credit_card_debt),
                              acc.currency,
                            )}`
                          : formatMoneyTR(
                              parseDecimalToMinor(acc.current_balance),
                              acc.currency,
                            )}
                      </p>
                    </div>

                    {acc.account_type === "credit_card" && (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => openTransfer(acc.id)}
                      >
                        Borç Öde
                      </Button>
                    )}
                  </div>

                  <div className="grid grid-cols-3 gap-2 text-xs">
                    <div className="rounded-lg border border-[var(--border)] p-2">
                      <span className="text-[var(--muted-foreground)]">
                        Açılış
                      </span>
                      <p className="tabular-nums font-semibold">
                        {formatMoneyTR(
                          parseDecimalToMinor(acc.opening_balance),
                          acc.currency,
                        )}
                      </p>
                    </div>
                    <div className="rounded-lg border border-[var(--border)] p-2">
                      <span className="text-[var(--muted-foreground)]">
                        Gelir Toplam
                      </span>
                      <p className="tabular-nums font-semibold text-emerald-600">
                        +{formatMoneyTR(
                          parseDecimalToMinor(acc.income_total),
                          acc.currency,
                        )}
                      </p>
                    </div>
                    <div className="rounded-lg border border-[var(--border)] p-2">
                      <span className="text-[var(--muted-foreground)]">
                        Gider Toplam
                      </span>
                      <p className="tabular-nums font-semibold text-rose-600">
                        -{formatMoneyTR(
                          parseDecimalToMinor(acc.expense_total),
                          acc.currency,
                        )}
                      </p>
                    </div>
                  </div>

                  {accMovements.length > 0 && (
                    <div className="space-y-1.5 border-t border-[var(--border)] pt-3">
                      <p className="text-xs font-medium text-[var(--muted-foreground)]">
                        Son Hareketler
                      </p>
                      {accMovements.map((m) => (
                        <div
                          key={`${m.type}-${m.id}`}
                          className="flex items-center justify-between text-xs"
                        >
                          <span className="truncate text-[var(--foreground)]">
                            {m.title} • {formatDateTR(m.date, timezone)}
                          </span>
                          <span
                            className={cn(
                              "tabular-nums shrink-0 font-semibold",
                              m.type === "income" || m.type === "transfer_in"
                                ? "text-emerald-600"
                                : "text-rose-600",
                            )}
                          >
                            {m.type === "income" || m.type === "transfer_in"
                              ? "+"
                              : "-"}
                            {formatMoneyTR(
                              parseDecimalToMinor(m.amount),
                              m.currency,
                            )}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      {/* Hesap Oluştur / Düzenle Diyaloğu */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {editing ? "Hesabı Düzenle" : "Yeni Hesap Oluştur"}
            </DialogTitle>
            <DialogDescription>
              Açılış bakiyesi gelir olarak sayılmaz; başlangıç noktasını belirler.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSaveAccount} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="acc-name">Hesap Adı</Label>
              <Input
                id="acc-name"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Örn. Garanti Vadesiz, Nakit Cüzdan"
              />
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>Hesap Türü</Label>
                <Select
                  value={accountType}
                  onValueChange={(v) =>
                    setAccountType(v as AccountSummaryRow["account_type"])
                  }
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {Object.entries(ACCOUNT_TYPE_LABELS).map(([k, lbl]) => (
                      <SelectItem key={k} value={k}>
                        {lbl}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label>Para Birimi</Label>
                <Select
                  value={currency}
                  onValueChange={setCurrency}
                  disabled={Boolean(editing)}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="TRY">TRY (₺)</SelectItem>
                    <SelectItem value="USD">USD ($)</SelectItem>
                    <SelectItem value="EUR">EUR (€)</SelectItem>
                    <SelectItem value="GBP">GBP (£)</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="acc-bank">Banka / Kurum (İsteğe bağlı)</Label>
                <Input
                  id="acc-bank"
                  value={bankName}
                  onChange={(e) => setBankName(e.target.value)}
                  placeholder="Örn. İş Bankası"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="acc-opening">
                  {accountType === "credit_card"
                    ? "Mevcut Açılış Borcu"
                    : "Açılış Bakiyesi"}
                </Label>
                <Input
                  id="acc-opening"
                  inputMode="decimal"
                  value={openingBalance}
                  onChange={(e) => setOpeningBalance(e.target.value)}
                  placeholder="0,00"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="acc-date">Açılış Tarihi</Label>
                <Input
                  id="acc-date"
                  type="date"
                  value={openingDate}
                  onChange={(e) => setOpeningDate(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label>Renk</Label>
                <div className="flex h-11 items-center gap-2">
                  {ACCOUNT_COLORS.map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setColor(c)}
                      aria-label={`Renk ${c}`}
                      className={cn(
                        "size-7 rounded-full border-2 transition-transform",
                        color === c
                          ? "scale-110 border-[var(--foreground)]"
                          : "border-transparent",
                      )}
                      style={{ backgroundColor: c }}
                    />
                  ))}
                </div>
              </div>
            </div>

            <Button type="submit" className="w-full" disabled={saving}>
              {saving && <Loader2 className="size-4 animate-spin" />}
              {editing ? "Değişiklikleri Kaydet" : "Hesabı Oluştur"}
            </Button>
          </form>
        </DialogContent>
      </Dialog>

      {/* Atomik Transfer Diyaloğu */}
      <Dialog open={transferOpen} onOpenChange={setTransferOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Hesaplar Arası Transfer / Kart Ödemesi</DialogTitle>
            <DialogDescription>
              Transfer işlemleri gelir veya gider toplamını değiştirmez.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleTransferSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <Label>Kaynak Hesap</Label>
              <Select value={fromId} onValueChange={setFromId}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {accounts
                    .filter((a) => a.is_active)
                    .map((acc) => (
                      <SelectItem key={acc.id} value={acc.id}>
                        {acc.name} ({acc.currency})
                      </SelectItem>
                    ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>Hedef Hesap</Label>
              <Select value={toId} onValueChange={setToId}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {accounts
                    .filter((a) => a.is_active && a.id !== fromId)
                    .map((acc) => (
                      <SelectItem key={acc.id} value={acc.id}>
                        {acc.name} ({acc.currency})
                      </SelectItem>
                    ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="tr-amount">Tutar</Label>
              <Input
                id="tr-amount"
                inputMode="decimal"
                required
                value={transferAmount}
                onChange={(e) => setTransferAmount(e.target.value)}
                placeholder="0,00"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="tr-desc">Açıklama</Label>
              <Input
                id="tr-desc"
                value={transferDesc}
                onChange={(e) => setTransferDesc(e.target.value)}
                placeholder="Örn. Kredi kartı borç ödemesi"
              />
            </div>
            <Button type="submit" className="w-full" disabled={transferSaving}>
              {transferSaving && <Loader2 className="size-4 animate-spin" />}
              Transferi Onayla
            </Button>
          </form>
        </DialogContent>
      </Dialog>

      {/* Silme Onayı */}
      <AlertDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Hesabı silmek istiyor musunuz?</AlertDialogTitle>
            <AlertDialogDescription>
              &ldquo;{deleteTarget?.name}&rdquo; hesabı pasife alınıp
              arşivlenecektir.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Vazgeç</AlertDialogCancel>
            <AlertDialogAction onClick={handleDeleteAccount}>
              Evet, Sil
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
