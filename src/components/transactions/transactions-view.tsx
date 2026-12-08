"use client";

import * as React from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  ArrowDownRight,
  ArrowLeftRight,
  ArrowUpRight,
  Copy,
  Eye,
  Filter,
  Loader2,
  Paperclip,
  Pencil,
  Search,
  Trash2,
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
import { Card, CardContent } from "@/components/ui/card";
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
import { Textarea } from "@/components/ui/textarea";
import {
  duplicateTransactionAction,
  getReceiptSignedUrlAction,
  softDeleteTransactionAction,
  updateTransactionAction,
} from "@/features/transactions/actions";
import { softDeleteTransferAction } from "@/features/accounts/actions";
import { formatMoneyTR, parseDecimalToMinor } from "@/lib/financial/money";
import { formatDateTimeTR } from "@/lib/financial/periods";
import type {
  AccountSummaryRow,
  CategoryRow,
  TagRow,
} from "@/services/finance-data";
import { cn } from "@/lib/utils/cn";

export interface LedgerEntryItem {
  id: string;
  kind: "transaction" | "transfer";
  type: "income" | "expense" | "transfer";
  amount: number;
  currency: string;
  date: string;
  dateGroupKey: string;
  dateGroupLabel: string;
  accountId: string;
  accountName: string;
  toAccountId?: string;
  toAccountName?: string;
  categoryId?: string;
  categoryName?: string;
  categoryColor?: string;
  recipientName?: string | null;
  paymentMethod?: string | null;
  description?: string | null;
  notes?: string | null;
  receiptPath?: string | null;
  createdByName?: string | null;
  tagIds: string[];
  tagNames: string[];
}

export function TransactionsView({
  items,
  totalCount,
  page,
  pageSize,
  accounts,
  categories,
  tags,
  timezone,
}: {
  items: LedgerEntryItem[];
  totalCount: number;
  page: number;
  pageSize: number;
  accounts: AccountSummaryRow[];
  categories: CategoryRow[];
  tags: TagRow[];
  timezone: string;
}) {
  const router = useRouter();
  const searchParams = useSearchParams();

  const [searchInput, setSearchInput] = React.useState(
    searchParams.get("q") ?? "",
  );
  const [filterOpen, setFilterOpen] = React.useState(false);

  // Filter values from URL
  const currentType = searchParams.get("type") ?? "all";
  const currentAccountId = searchParams.get("accountId") ?? "all";
  const currentCategoryId = searchParams.get("categoryId") ?? "all";
  const currentTagId = searchParams.get("tagId") ?? "all";
  const currentFrom = searchParams.get("from") ?? "";
  const currentTo = searchParams.get("to") ?? "";
  const currentMin = searchParams.get("min") ?? "";
  const currentMax = searchParams.get("max") ?? "";

  // Detail, Edit, Delete states
  const [detailItem, setDetailItem] = React.useState<LedgerEntryItem | null>(
    null,
  );
  const [receiptUrl, setReceiptUrl] = React.useState<string | null>(null);
  const [editItem, setEditItem] = React.useState<LedgerEntryItem | null>(null);
  const [deleteItem, setDeleteItem] = React.useState<LedgerEntryItem | null>(
    null,
  );

  // Edit form states
  const [editAmount, setEditAmount] = React.useState("");
  const [editType, setEditType] = React.useState<"income" | "expense">("expense");
  const [editAccountId, setEditAccountId] = React.useState("");
  const [editCategoryId, setEditCategoryId] = React.useState("");
  const [editRecipient, setEditRecipient] = React.useState("");
  const [editDesc, setEditDesc] = React.useState("");
  const [editNotes, setEditNotes] = React.useState("");
  const [editDateLocal, setEditDateLocal] = React.useState("");
  const [editTagIds, setEditTagIds] = React.useState<string[]>([]);
  const [editSaving, setEditSaving] = React.useState(false);

  function applyQuery(updates: Record<string, string | null>) {
    const params = new URLSearchParams(searchParams.toString());
    Object.entries(updates).forEach(([k, v]) => {
      if (!v || v === "all") {
        params.delete(k);
      } else {
        params.set(k, v);
      }
    });
    if (!("page" in updates)) {
      params.delete("page");
    }
    const qs = params.toString();
    router.push(qs ? `/islemler?${qs}` : "/islemler");
  }

  function handleSearchSubmit(e: React.FormEvent) {
    e.preventDefault();
    applyQuery({ q: searchInput.trim() || null });
  }

  async function openDetail(item: LedgerEntryItem) {
    setDetailItem(item);
    setReceiptUrl(null);
    if (item.receiptPath) {
      const res = await getReceiptSignedUrlAction(item.receiptPath);
      if (res.ok && res.data?.url) {
        setReceiptUrl(res.data.url);
      }
    }
  }

  function openEdit(item: LedgerEntryItem) {
    if (item.kind === "transfer") {
      toast.info("Transfer kayıtları silinip yeniden oluşturulabilir.");
      return;
    }
    setEditItem(item);
    setEditType(item.type === "income" ? "income" : "expense");
    setEditAmount(String(item.amount).replace(".", ","));
    setEditAccountId(item.accountId);
    setEditCategoryId(item.categoryId ?? "");
    setEditRecipient(item.recipientName ?? "");
    setEditDesc(item.description ?? "");
    setEditNotes(item.notes ?? "");
    setEditTagIds(item.tagIds);
    const d = new Date(item.date);
    const pad = (n: number) => String(n).padStart(2, "0");
    setEditDateLocal(
      `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`,
    );
  }

  async function handleSaveEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!editItem) return;
    setEditSaving(true);
    try {
      const res = await updateTransactionAction(editItem.id, {
        type: editType,
        amount: editAmount,
        account_id: editAccountId,
        category_id: editCategoryId,
        transaction_date: editDateLocal
          ? new Date(editDateLocal).toISOString()
          : editItem.date,
        recipient_name: editRecipient || null,
        payment_method: editItem.paymentMethod || null,
        description: editDesc || null,
        notes: editNotes || null,
        receipt_path: editItem.receiptPath || null,
        tag_ids: editTagIds,
      });
      if (!res.ok) {
        toast.error(res.error ?? "İşlem güncellenemedi.");
        return;
      }
      toast.success("İşlem güncellendi.");
      setEditItem(null);
    } finally {
      setEditSaving(false);
    }
  }

  async function handleDuplicate(item: LedgerEntryItem) {
    if (item.kind !== "transaction") return;
    const res = await duplicateTransactionAction(item.id);
    if (!res.ok) {
      toast.error(res.error ?? "İşlem kopyalanamadı.");
    } else {
      toast.success("İşlem kopyalandı.");
    }
  }

  async function handleConfirmDelete() {
    if (!deleteItem) return;
    const res =
      deleteItem.kind === "transfer"
        ? await softDeleteTransferAction(deleteItem.id)
        : await softDeleteTransactionAction(deleteItem.id);
    if (!res.ok) {
      toast.error(res.error ?? "Kayıt silinemedi.");
    } else {
      toast.success("Kayıt silindi.");
    }
    setDeleteItem(null);
  }

  // Tarihe göre gruplama
  const grouped = React.useMemo(() => {
    const map = new Map<string, { label: string; rows: LedgerEntryItem[] }>();
    for (const item of items) {
      const group = map.get(item.dateGroupKey) ?? {
        label: item.dateGroupLabel,
        rows: [],
      };
      group.rows.push(item);
      map.set(item.dateGroupKey, group);
    }
    return Array.from(map.entries());
  }, [items]);

  const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">İşlemler</h1>
          <p className="text-sm text-[var(--muted-foreground)]">
            Toplam {totalCount} kayıt listeleniyor.
          </p>
        </div>

        <form onSubmit={handleSearchSubmit} className="flex gap-2">
          <div className="relative flex-1 sm:w-64">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-[var(--muted-foreground)]" />
            <Input
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Alıcı, açıklama veya not ara..."
              className="pl-9"
            />
          </div>
          <Button type="submit" variant="secondary">
            Ara
          </Button>
          <Button
            type="button"
            variant={filterOpen ? "default" : "outline"}
            onClick={() => setFilterOpen((p) => !p)}
            aria-label="Filtreleri göster"
          >
            <Filter className="size-4" />
          </Button>
        </form>
      </div>

      {/* Gelişmiş Filtre Paneli */}
      {filterOpen && (
        <Card>
          <CardContent className="grid grid-cols-1 gap-3 p-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="space-y-1">
              <Label className="text-xs">Tür</Label>
              <Select
                value={currentType}
                onValueChange={(v) => applyQuery({ type: v })}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Tümü</SelectItem>
                  <SelectItem value="expense">Gider</SelectItem>
                  <SelectItem value="income">Gelir</SelectItem>
                  <SelectItem value="transfer">Transfer</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1">
              <Label className="text-xs">Hesap</Label>
              <Select
                value={currentAccountId}
                onValueChange={(v) => applyQuery({ accountId: v })}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Tüm Hesaplar</SelectItem>
                  {accounts.map((a) => (
                    <SelectItem key={a.id} value={a.id}>
                      {a.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1">
              <Label className="text-xs">Kategori</Label>
              <Select
                value={currentCategoryId}
                onValueChange={(v) => applyQuery({ categoryId: v })}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Tüm Kategoriler</SelectItem>
                  {categories.map((c) => (
                    <SelectItem key={c.id} value={c.id}>
                      {c.name} ({c.type === "income" ? "Gelir" : "Gider"})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1">
              <Label className="text-xs">Etiket</Label>
              <Select
                value={currentTagId}
                onValueChange={(v) => applyQuery({ tagId: v })}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Tüm Etiketler</SelectItem>
                  {tags.map((t) => (
                    <SelectItem key={t.id} value={t.id}>
                      #{t.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1">
              <Label className="text-xs">Başlangıç Tarihi</Label>
              <Input
                type="date"
                value={currentFrom}
                onChange={(e) => applyQuery({ from: e.target.value || null })}
              />
            </div>

            <div className="space-y-1">
              <Label className="text-xs">Bitiş Tarihi</Label>
              <Input
                type="date"
                value={currentTo}
                onChange={(e) => applyQuery({ to: e.target.value || null })}
              />
            </div>

            <div className="space-y-1">
              <Label className="text-xs">Min Tutar</Label>
              <Input
                inputMode="decimal"
                placeholder="0"
                defaultValue={currentMin}
                onBlur={(e) => applyQuery({ min: e.target.value || null })}
              />
            </div>

            <div className="space-y-1">
              <Label className="text-xs">Maks Tutar</Label>
              <Input
                inputMode="decimal"
                placeholder="10000"
                defaultValue={currentMax}
                onBlur={(e) => applyQuery({ max: e.target.value || null })}
              />
            </div>

            <div className="sm:col-span-2 lg:col-span-4 flex justify-end">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => {
                  setSearchInput("");
                  router.push("/islemler");
                }}
              >
                Filtreleri Temizle
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Tarihe Göre Gruplanmış İşlem Listesi */}
      {grouped.length === 0 ? (
        <Card>
          <CardContent className="py-14 text-center text-sm text-[var(--muted-foreground)]">
            Seçilen kriterlere uygun işlem bulunamadı.
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-5">
          {grouped.map(([groupKey, group]) => (
            <section key={groupKey} className="space-y-2">
              <h2 className="px-1 text-xs font-semibold uppercase tracking-wider text-[var(--muted-foreground)]">
                {group.label}
              </h2>
              <Card>
                <div className="divide-y divide-[var(--border)]">
                  {group.rows.map((item) => (
                    <div
                      key={`${item.kind}-${item.id}`}
                      data-testid="transaction-row"
                      className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="flex items-start gap-3 min-w-0">
                        <div
                          className={cn(
                            "flex size-10 shrink-0 items-center justify-center rounded-xl",
                            item.type === "income"
                              ? "bg-emerald-500/10 text-emerald-600"
                              : item.type === "expense"
                                ? "bg-rose-500/10 text-rose-600"
                                : "bg-blue-500/10 text-blue-600",
                          )}
                        >
                          {item.type === "income" ? (
                            <ArrowUpRight className="size-5" />
                          ) : item.type === "expense" ? (
                            <ArrowDownRight className="size-5" />
                          ) : (
                            <ArrowLeftRight className="size-5" />
                          )}
                        </div>
                        <div className="min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="truncate text-sm font-semibold">
                              {item.recipientName ||
                                item.description ||
                                item.categoryName ||
                                "Transfer"}
                            </p>
                            {item.categoryName && (
                              <Badge variant="secondary">
                                {item.categoryName}
                              </Badge>
                            )}
                            {item.receiptPath && (
                              <Badge variant="outline">
                                <Paperclip className="mr-1 size-3" />
                                Fiş
                              </Badge>
                            )}
                          </div>
                          <p className="text-xs text-[var(--muted-foreground)]">
                            {item.kind === "transfer"
                              ? `${item.accountName} → ${item.toAccountName}`
                              : item.accountName}
                            {item.paymentMethod ? ` • ${item.paymentMethod}` : ""}
                            {item.createdByName ? ` • Ekleyen: ${item.createdByName}` : ""}
                            {" • "}
                            {formatDateTimeTR(item.date, timezone)}
                          </p>
                          {item.tagNames.length > 0 && (
                            <div className="flex flex-wrap gap-1 pt-0.5">
                              {item.tagNames.map((tn) => (
                                <span
                                  key={tn}
                                  className="rounded-md bg-[var(--secondary)] px-1.5 py-0.5 text-[10px] font-medium"
                                >
                                  #{tn}
                                </span>
                              ))}
                            </div>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center justify-between gap-3 sm:justify-end">
                        <span
                          className={cn(
                            "tabular-nums text-base font-bold",
                            item.type === "income"
                              ? "text-emerald-600 dark:text-emerald-400"
                              : item.type === "expense"
                                ? "text-rose-600 dark:text-rose-400"
                                : "text-[var(--primary)]",
                          )}
                        >
                          {item.type === "income"
                            ? "+"
                            : item.type === "expense"
                              ? "-"
                              : ""}
                          {formatMoneyTR(
                            parseDecimalToMinor(item.amount),
                            item.currency,
                          )}
                        </span>

                        <div className="flex items-center gap-1">
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            aria-label="Detay"
                            onClick={() => openDetail(item)}
                          >
                            <Eye className="size-4" />
                          </Button>
                          {item.kind === "transaction" && (
                            <>
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon"
                                aria-label="Düzenle"
                                onClick={() => openEdit(item)}
                              >
                                <Pencil className="size-4" />
                              </Button>
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon"
                                aria-label="Kopyala"
                                onClick={() => handleDuplicate(item)}
                              >
                                <Copy className="size-4" />
                              </Button>
                            </>
                          )}
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            aria-label="Sil"
                            onClick={() => setDeleteItem(item)}
                          >
                            <Trash2 className="size-4 text-rose-600" />
                          </Button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </Card>
            </section>
          ))}
        </div>
      )}

      {/* Sayfalama */}
      {totalPages > 1 && (
        <div className="flex items-center justify-between pt-2">
          <Button
            type="button"
            variant="outline"
            disabled={page <= 1}
            onClick={() => applyQuery({ page: String(page - 1) })}
          >
            Önceki
          </Button>
          <span className="text-xs text-[var(--muted-foreground)]">
            Sayfa {page} / {totalPages}
          </span>
          <Button
            type="button"
            variant="outline"
            disabled={page >= totalPages}
            onClick={() => applyQuery({ page: String(page + 1) })}
          >
            Sonraki
          </Button>
        </div>
      )}

      {/* Detay ve Fiş Görüntüleme Diyaloğu */}
      <Dialog
        open={Boolean(detailItem)}
        onOpenChange={(open) => !open && setDetailItem(null)}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>İşlem Detayı</DialogTitle>
            <DialogDescription>
              {detailItem
                ? formatDateTimeTR(detailItem.date, timezone)
                : ""}
            </DialogDescription>
          </DialogHeader>
          {detailItem && (
            <div className="space-y-3 text-sm">
              <div className="flex justify-between border-b border-[var(--border)] pb-2">
                <span className="text-[var(--muted-foreground)]">Tutar</span>
                <span className="tabular-nums font-bold">
                  {formatMoneyTR(
                    parseDecimalToMinor(detailItem.amount),
                    detailItem.currency,
                  )}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[var(--muted-foreground)]">Hesap</span>
                <span>
                  {detailItem.kind === "transfer"
                    ? `${detailItem.accountName} → ${detailItem.toAccountName}`
                    : detailItem.accountName}
                </span>
              </div>
              {detailItem.categoryName && (
                <div className="flex justify-between">
                  <span className="text-[var(--muted-foreground)]">
                    Kategori
                  </span>
                  <span>{detailItem.categoryName}</span>
                </div>
              )}
              {detailItem.recipientName && (
                <div className="flex justify-between">
                  <span className="text-[var(--muted-foreground)]">
                    Alıcı / Kaynak
                  </span>
                  <span>{detailItem.recipientName}</span>
                </div>
              )}
              {detailItem.description && (
                <div>
                  <span className="text-[var(--muted-foreground)]">
                    Açıklama:
                  </span>
                  <p className="mt-0.5">{detailItem.description}</p>
                </div>
              )}
              {detailItem.notes && (
                <div>
                  <span className="text-[var(--muted-foreground)]">Not:</span>
                  <p className="mt-0.5">{detailItem.notes}</p>
                </div>
              )}
              {detailItem.receiptPath && (
                <div className="rounded-xl border border-[var(--border)] p-3">
                  <p className="mb-2 text-xs font-medium text-[var(--muted-foreground)]">
                    Ekli Fiş / Fatura
                  </p>
                  {receiptUrl ? (
                    <a
                      href={receiptUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="text-xs font-medium text-[var(--primary)] underline"
                    >
                      Güvenli Bağlantı ile Fişi Aç (5 dk geçerli)
                    </a>
                  ) : (
                    <span className="text-xs text-[var(--muted-foreground)]">
                      Bağlantı hazırlanıyor...
                    </span>
                  )}
                </div>
              )}
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Düzenleme Diyaloğu */}
      <Dialog
        open={Boolean(editItem)}
        onOpenChange={(open) => !open && setEditItem(null)}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>İşlemi Düzenle</DialogTitle>
            <DialogDescription>
              Değişiklikler denetim kaydına (activity log) işlenir.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSaveEdit} className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Tür</Label>
                <Select
                  value={editType}
                  onValueChange={(v) => {
                    const nextType = v as "income" | "expense";
                    setEditType(nextType);
                    const firstCat = categories.find(
                      (c) => c.type === nextType,
                    );
                    if (firstCat) setEditCategoryId(firstCat.id);
                  }}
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
                <Label htmlFor="edit-amt">Tutar</Label>
                <Input
                  id="edit-amt"
                  inputMode="decimal"
                  required
                  value={editAmount}
                  onChange={(e) => setEditAmount(e.target.value)}
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Hesap</Label>
                <Select value={editAccountId} onValueChange={setEditAccountId}>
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
                <Select
                  value={editCategoryId}
                  onValueChange={setEditCategoryId}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {categories
                      .filter((c) => c.type === editType)
                      .map((c) => (
                        <SelectItem key={c.id} value={c.id}>
                          {c.name}
                        </SelectItem>
                      ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="edit-rec">Alıcı / Kaynak</Label>
                <Input
                  id="edit-rec"
                  value={editRecipient}
                  onChange={(e) => setEditRecipient(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="edit-date">Tarih ve Saat</Label>
                <Input
                  id="edit-date"
                  type="datetime-local"
                  value={editDateLocal}
                  onChange={(e) => setEditDateLocal(e.target.value)}
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="edit-desc">Açıklama</Label>
              <Input
                id="edit-desc"
                value={editDesc}
                onChange={(e) => setEditDesc(e.target.value)}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="edit-notes">Not</Label>
              <Textarea
                id="edit-notes"
                value={editNotes}
                onChange={(e) => setEditNotes(e.target.value)}
              />
            </div>

            <Button type="submit" className="w-full" disabled={editSaving}>
              {editSaving && <Loader2 className="size-4 animate-spin" />}
              Güncelle
            </Button>
          </form>
        </DialogContent>
      </Dialog>

      {/* Silme Onay Diyaloğu */}
      <AlertDialog
        open={Boolean(deleteItem)}
        onOpenChange={(open) => !open && setDeleteItem(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Kaydı silmek istiyor musunuz?</AlertDialogTitle>
            <AlertDialogDescription>
              Bu işlem hesap bakiyenizi otomatik olarak yeniden hesaplayacaktır.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Vazgeç</AlertDialogCancel>
            <AlertDialogAction onClick={handleConfirmDelete}>
              Evet, Sil
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
