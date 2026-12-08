"use client";

import * as React from "react";
import Link from "next/link";
import {
  ArrowLeftRight,
  Camera,
  ChevronDown,
  ChevronUp,
  Loader2,
  Mic,
  MicOff,
  Paperclip,
  Plus,
  Sparkles,
  TrendingDown,
  TrendingUp,
} from "lucide-react";
import { toast } from "sonner";
import { scanReceiptImage } from "@/lib/ocr/scan-receipt";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerHeader,
  DrawerTitle,
} from "@/components/ui/drawer";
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
import { createClient } from "@/lib/supabase/client";
import { saveOfflineDraft } from "@/lib/pwa/offline-drafts";
import { createTransactionAction } from "@/features/transactions/actions";
import { executeTransferAction } from "@/features/accounts/actions";
import type {
  AccountSummaryRow,
  CategoryRow,
  TagRow,
} from "@/services/finance-data";
import { cn } from "@/lib/utils/cn";

type EntryMode = "expense" | "income" | "transfer";

const PAYMENT_METHODS = [
  "Kredi Kartı",
  "Banka Kartı",
  "Nakit",
  "Havale / EFT",
  "Otomatik Ödeme",
] as const;

interface QuickPrefs {
  accountId?: string;
  expenseCategoryId?: string;
  incomeCategoryId?: string;
  paymentMethod?: string;
}

function readPrefs(prefsKey: string): QuickPrefs {
  if (typeof window === "undefined") return {};
  try {
    const raw = localStorage.getItem(prefsKey);
    return raw ? (JSON.parse(raw) as QuickPrefs) : {};
  } catch {
    return {};
  }
}

function getDefaultDateTimeLocal(): string {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}T${pad(now.getHours())}:${pad(now.getMinutes())}`;
}

function useMediaQuery(query: string) {
  return React.useSyncExternalStore(
    (onStoreChange) => {
      const mq = window.matchMedia(query);
      mq.addEventListener("change", onStoreChange);
      return () => mq.removeEventListener("change", onStoreChange);
    },
    () => window.matchMedia(query).matches,
    () => false,
  );
}

export interface QuickTransactionSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  userId: string;
  vaultOwnerId?: string;
  accounts: AccountSummaryRow[];
  categories: CategoryRow[];
  tags: TagRow[];
  defaultMode?: EntryMode;
  defaultToAccountId?: string;
}

function QuickTransactionForm({
  onClose,
  userId,
  vaultOwnerId,
  activeAccounts,
  categories,
  tags,
  defaultMode,
  defaultToAccountId,
}: {
  onClose: () => void;
  userId: string;
  vaultOwnerId: string;
  activeAccounts: AccountSummaryRow[];
  categories: CategoryRow[];
  tags: TagRow[];
  defaultMode: EntryMode;
  defaultToAccountId?: string;
}) {
  const prefsKey = `kasa:last-prefs:${vaultOwnerId || userId}`;
  const initialPrefs = React.useMemo(() => readPrefs(prefsKey), [prefsKey]);

  const initialAccountId = React.useMemo(() => {
    if (defaultToAccountId) {
      const other = activeAccounts.find((a) => a.id !== defaultToAccountId);
      if (other) return other.id;
    }
    if (
      initialPrefs.accountId &&
      activeAccounts.some((a) => a.id === initialPrefs.accountId)
    ) {
      return initialPrefs.accountId;
    }
    return activeAccounts[0]?.id ?? "";
  }, [activeAccounts, defaultToAccountId, initialPrefs.accountId]);

  const initialToAccountId = React.useMemo(() => {
    if (
      defaultToAccountId &&
      activeAccounts.some((a) => a.id === defaultToAccountId)
    ) {
      return defaultToAccountId;
    }
    return (
      activeAccounts.find((a) => a.id !== initialAccountId)?.id ?? ""
    );
  }, [activeAccounts, defaultToAccountId, initialAccountId]);

  const [mode, setMode] = React.useState<EntryMode>(defaultMode);
  const [amount, setAmount] = React.useState("");
  const [accountId, setAccountId] = React.useState(initialAccountId);
  const [toAccountId, setToAccountId] = React.useState(initialToAccountId);
  const [categoryOverride, setCategoryOverride] = React.useState<string>("");
  const [paymentMethod, setPaymentMethod] = React.useState<string>(
    initialPrefs.paymentMethod || "Banka Kartı",
  );
  const [showDetails, setShowDetails] = React.useState(false);
  const [recipientName, setRecipientName] = React.useState("");
  const [description, setDescription] = React.useState("");
  const [notes, setNotes] = React.useState("");
  const [dateTimeLocal, setDateTimeLocal] = React.useState(
    getDefaultDateTimeLocal,
  );
  const [selectedTagIds, setSelectedTagIds] = React.useState<string[]>([]);
  const [receiptFile, setReceiptFile] = React.useState<File | null>(null);
  const [ocrScanning, setOcrScanning] = React.useState(false);
  const [ocrProgress, setOcrProgress] = React.useState(0);
  const [nlText, setNlText] = React.useState("");
  const [nlParsing, setNlParsing] = React.useState(false);
  const [isListening, setIsListening] = React.useState(false);
  const [submitting, setSubmitting] = React.useState(false);

  const filteredCategories = React.useMemo(
    () =>
      categories.filter((c) =>
        mode === "income" ? c.type === "income" : c.type === "expense",
      ),
    [categories, mode],
  );

  const preferredCategoryId =
    mode === "income"
      ? initialPrefs.incomeCategoryId
      : initialPrefs.expenseCategoryId;

  const categoryId = filteredCategories.some((c) => c.id === categoryOverride)
    ? categoryOverride
    : preferredCategoryId &&
        filteredCategories.some((c) => c.id === preferredCategoryId)
      ? preferredCategoryId
      : (filteredCategories[0]?.id ?? "");

  function persistPrefs() {
    try {
      const prev = readPrefs(prefsKey);
      const next: QuickPrefs = {
        ...prev,
        accountId: accountId || prev.accountId,
        paymentMethod,
      };
      if (mode === "expense" && categoryId) next.expenseCategoryId = categoryId;
      if (mode === "income" && categoryId) next.incomeCategoryId = categoryId;
      localStorage.setItem(prefsKey, JSON.stringify(next));
    } catch {
      // ignore storage errors
    }
  }

  function toggleTag(tagId: string) {
    setSelectedTagIds((prev) =>
      prev.includes(tagId)
        ? prev.filter((id) => id !== tagId)
        : [...prev, tagId],
    );
  }

  async function handleNaturalLanguageParse(textToParse?: string) {
    const query = (textToParse ?? nlText).trim();
    if (query.length < 2) {
      toast.error("Lütfen bir işlem cümlesi yazın veya söyleyin.");
      return;
    }

    setNlParsing(true);
    try {
      const response = await fetch("/api/ai/parse-entry", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          text: query,
          accounts: activeAccounts.map((a) => ({
            id: a.id,
            name: a.name,
            account_type: a.account_type,
            currency: a.currency,
          })),
          categories: categories.map((c) => ({
            id: c.id,
            name: c.name,
            type: c.type,
          })),
        }),
      });

      const json = (await response.json()) as {
        ok: boolean;
        error?: string;
        data?: {
          mode: EntryMode;
          amountText: string | null;
          accountId: string | null;
          toAccountId: string | null;
          categoryId: string | null;
          recipientName: string | null;
          description: string | null;
          dateTimeLocal: string;
        };
      };

      if (!response.ok || !json.ok || !json.data) {
        toast.error(json.error ?? "Cümle ayrıştırılamadı.");
        return;
      }

      const d = json.data;
      setMode(d.mode);
      if (d.amountText) setAmount(d.amountText);
      if (d.accountId) setAccountId(d.accountId);
      if (d.toAccountId) setToAccountId(d.toAccountId);
      if (d.categoryId) setCategoryOverride(d.categoryId);
      if (d.recipientName) setRecipientName(d.recipientName);
      if (d.description) setDescription(d.description);
      if (d.dateTimeLocal) setDateTimeLocal(d.dateTimeLocal);
      if (d.recipientName || d.description) setShowDetails(true);

      toast.success("İşlem bilgileri yapay zekâ ile dolduruldu.");
    } catch {
      toast.error("Bağlantı hatası nedeniyle cümle çözümlenemedi.");
    } finally {
      setNlParsing(false);
    }
  }

  function handleVoiceInput() {
    type SpeechRecognitionCtor = new () => {
      lang: string;
      interimResults: boolean;
      maxAlternatives: number;
      onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
      onerror: (() => void) | null;
      onend: (() => void) | null;
      start: () => void;
    };

    const win = window as unknown as {
      SpeechRecognition?: SpeechRecognitionCtor;
      webkitSpeechRecognition?: SpeechRecognitionCtor;
    };

    const Recognition = win.SpeechRecognition ?? win.webkitSpeechRecognition;
    if (!Recognition) {
      toast.error("Tarayıcınız sesle yazmayı desteklemiyor. Metin yazarak deneyebilirsiniz.");
      return;
    }

    const recognition = new Recognition();
    recognition.lang = "tr-TR";
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;

    setIsListening(true);
    recognition.onresult = (event) => {
      const transcript = event.results[0]?.[0]?.transcript ?? "";
      if (transcript) {
        setNlText(transcript);
        void handleNaturalLanguageParse(transcript);
      }
    };
    recognition.onerror = () => {
      setIsListening(false);
      toast.error("Ses algılanamadı. Mikrofon iznini kontrol edin.");
    };
    recognition.onend = () => {
      setIsListening(false);
    };
    recognition.start();
  }

  async function handleReceiptScan(file: File | null) {
    if (!file) return;
    const allowedFiles = [
      "image/jpeg",
      "image/png",
      "image/webp",
      "application/pdf",
    ];
    if (!allowedFiles.includes(file.type)) {
      toast.error("Yalnızca JPG, PNG, WEBP veya PDF dosyaları taranabilir.");
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      toast.error("Fiş dosyası en fazla 5 MB olabilir.");
      return;
    }

    setReceiptFile(file);
    setOcrScanning(true);
    setOcrProgress(0);

    try {
      const expenseCats = categories.filter((c) => c.type === "expense");
      const parsed = await scanReceiptImage(file, expenseCats, setOcrProgress);

      if (parsed.amountText) {
        setAmount(parsed.amountText);
      }
      if (parsed.suggestedCategoryId) {
        setCategoryOverride(parsed.suggestedCategoryId);
      }
      if (parsed.recipientName && !recipientName) {
        setRecipientName(parsed.recipientName);
      }
      if (parsed.description && !description) {
        setDescription(parsed.description);
      }
      if (parsed.dateTimeLocal) {
        setDateTimeLocal(parsed.dateTimeLocal);
      }
      if (parsed.recipientName || parsed.dateTimeLocal || parsed.description) {
        setShowDetails(true);
      }

      if (parsed.amountText) {
        const parts = [`₺${parsed.amountText}`];
        if (parsed.recipientName) parts.push(parsed.recipientName);
        const engineLabel = parsed.engine === "gemini" ? "Gemini AI" : "OCR";
        toast.success(`Fiş okundu (${engineLabel}): ${parts.join(" • ")}`);
      } else {
        toast.info(
          "Fiş eklendi ancak tutar net okunamadı; tutarı elle girebilirsiniz.",
        );
      }
    } catch {
      toast.error(
        "Fiş taranırken bir sorun oluştu; dosya eklendi, tutarı elle girebilirsiniz.",
      );
    } finally {
      setOcrScanning(false);
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (activeAccounts.length === 0) {
      toast.error("Önce en az bir hesap oluşturmalısınız.");
      return;
    }

    setSubmitting(true);
    const idempotencyKey = crypto.randomUUID();
    const isoDate = dateTimeLocal
      ? new Date(dateTimeLocal).toISOString()
      : new Date().toISOString();

    try {
      if (typeof navigator !== "undefined" && !navigator.onLine) {
        await saveOfflineDraft({
          id: idempotencyKey,
          userId,
          idempotencyKey,
          mode,
          createdAt: new Date().toISOString(),
          payload:
            mode === "transfer"
              ? {
                  from_account_id: accountId,
                  to_account_id: toAccountId,
                  amount,
                  transfer_date: isoDate,
                  description,
                  notes,
                }
              : {
                  type: mode,
                  amount,
                  account_id: accountId,
                  category_id: categoryId,
                  transaction_date: isoDate,
                  recipient_name: recipientName,
                  payment_method: paymentMethod,
                  description,
                  notes,
                  tag_ids: selectedTagIds,
                },
        });
        persistPrefs();
        toast.info(
          "Çevrimdışısınız. İşlem taslağı kaydedildi, bağlantı gelince otomatik gönderilecek.",
        );
        onClose();
        return;
      }

      if (mode === "transfer") {
        const res = await executeTransferAction({
          from_account_id: accountId,
          to_account_id: toAccountId,
          amount,
          transfer_date: isoDate,
          description: description || "Hesaplar arası transfer",
          notes,
          idempotency_key: idempotencyKey,
        });
        if (!res.ok) {
          toast.error(res.error ?? "Transfer kaydedilemedi.");
          return;
        }
        persistPrefs();
        toast.success("Transfer başarıyla gerçekleştirildi.");
        onClose();
        return;
      }

      let receiptPath: string | null = null;
      if (receiptFile) {
        const allowed = [
          "image/jpeg",
          "image/png",
          "image/webp",
          "application/pdf",
        ];
        if (!allowed.includes(receiptFile.type)) {
          toast.error("Yalnızca JPG, PNG, WEBP veya PDF dosyaları yüklenebilir.");
          return;
        }
        if (receiptFile.size > 5 * 1024 * 1024) {
          toast.error("Fiş dosyası en fazla 5 MB olabilir.");
          return;
        }
        const ext = receiptFile.name.split(".").pop()?.toLowerCase() || "jpg";
        const targetVaultId = vaultOwnerId || userId;
        const path = `${targetVaultId}/${crypto.randomUUID()}.${ext}`;
        const supabase = createClient();
        const { error: uploadError } = await supabase.storage
          .from("receipts")
          .upload(path, receiptFile, {
            contentType: receiptFile.type,
            upsert: false,
          });
        if (uploadError) {
          toast.error("Fiş yüklenemedi. Lütfen tekrar deneyin.");
          return;
        }
        receiptPath = path;
      }

      const res = await createTransactionAction({
        type: mode,
        amount,
        account_id: accountId,
        category_id: categoryId,
        transaction_date: isoDate,
        recipient_name: recipientName || null,
        payment_method: paymentMethod || null,
        description: description || null,
        notes: notes || null,
        receipt_path: receiptPath,
        tag_ids: selectedTagIds,
        idempotency_key: idempotencyKey,
      });

      if (!res.ok) {
        toast.error(res.error ?? "İşlem kaydedilemedi.");
        return;
      }

      persistPrefs();
      toast.success(
        mode === "income" ? "Gelir kaydedildi." : "Gider kaydedildi.",
      );
      onClose();
    } finally {
      setSubmitting(false);
    }
  }

  if (activeAccounts.length === 0) {
    return (
      <div className="space-y-4 py-4 text-center">
        <p className="text-sm text-[var(--muted-foreground)]">
          İşlem ekleyebilmek için önce bir Nakit, Banka veya Kredi Kartı hesabı
          oluşturmalısınız.
        </p>
        <Button asChild onClick={onClose} className="w-full">
          <Link href="/hesaplar">
            <Plus className="size-4" />
            İlk Hesabı Oluştur
          </Link>
        </Button>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {/* Doğal Dille / Sesle Hızlı Giriş */}
      <div className="flex items-center gap-1.5 rounded-xl border border-blue-500/20 bg-blue-500/5 p-1.5">
        <input
          type="text"
          value={nlText}
          onChange={(e) => setNlText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              void handleNaturalLanguageParse();
            }
          }}
          placeholder="Yaz veya söyle: Bugün Shell'den 1450 TL benzin..."
          className="min-w-0 flex-1 bg-transparent px-2 text-xs outline-none placeholder:text-[var(--muted-foreground)]"
        />
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="size-8 shrink-0"
          aria-label={isListening ? "Dinleniyor" : "Sesle söyle"}
          onClick={handleVoiceInput}
          disabled={nlParsing || isListening}
        >
          {isListening ? (
            <MicOff className="size-4 text-rose-600 animate-pulse" />
          ) : (
            <Mic className="size-4 text-[var(--primary)]" />
          )}
        </Button>
        <Button
          type="button"
          size="sm"
          variant="secondary"
          className="h-8 shrink-0 px-2.5 text-xs"
          disabled={nlParsing}
          onClick={() => void handleNaturalLanguageParse()}
        >
          {nlParsing ? (
            <Loader2 className="size-3.5 animate-spin" />
          ) : (
            <Sparkles className="size-3.5 text-[var(--primary)]" />
          )}
          Doldur
        </Button>
      </div>

      <div className="grid grid-cols-3 gap-1.5 rounded-xl bg-[var(--secondary)] p-1">
        <button
          type="button"
          onClick={() => setMode("expense")}
          className={cn(
            "flex min-h-10 items-center justify-center gap-1.5 rounded-lg text-sm font-medium transition-all",
            mode === "expense"
              ? "bg-[var(--card)] text-rose-600 shadow-xs dark:text-rose-400"
              : "text-[var(--muted-foreground)]",
          )}
        >
          <TrendingDown className="size-4" />
          Gider
        </button>
        <button
          type="button"
          onClick={() => setMode("income")}
          className={cn(
            "flex min-h-10 items-center justify-center gap-1.5 rounded-lg text-sm font-medium transition-all",
            mode === "income"
              ? "bg-[var(--card)] text-emerald-600 shadow-xs dark:text-emerald-400"
              : "text-[var(--muted-foreground)]",
          )}
        >
          <TrendingUp className="size-4" />
          Gelir
        </button>
        <button
          type="button"
          onClick={() => setMode("transfer")}
          className={cn(
            "flex min-h-10 items-center justify-center gap-1.5 rounded-lg text-sm font-medium transition-all",
            mode === "transfer"
              ? "bg-[var(--card)] text-[var(--primary)] shadow-xs"
              : "text-[var(--muted-foreground)]",
          )}
        >
          <ArrowLeftRight className="size-4" />
          Transfer
        </button>
      </div>

      <div className="rounded-2xl border border-[var(--border)] bg-[var(--secondary)]/40 p-4">
        <div className="flex items-center justify-between gap-2">
          <Label
            htmlFor="quick-amount"
            className="text-xs font-medium text-[var(--muted-foreground)]"
          >
            Tutar
          </Label>
          {mode === "expense" && (
            <label
              htmlFor="quick-ocr-scan"
              className={cn(
                "inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--card)] px-2.5 py-1 text-xs font-medium text-[var(--primary)] shadow-2xs transition-colors hover:bg-[var(--secondary)]",
                ocrScanning && "pointer-events-none opacity-60",
              )}
            >
              {ocrScanning ? (
                <>
                  <Loader2 className="size-3.5 animate-spin" />
                  <span>Okunuyor %{ocrProgress}</span>
                </>
              ) : (
                <>
                  <Camera className="size-3.5" />
                  <Sparkles className="size-3" />
                  <span>Fiş Tara</span>
                </>
              )}
              <input
                id="quick-ocr-scan"
                type="file"
                accept="image/jpeg,image/png,image/webp,application/pdf"
                capture="environment"
                className="sr-only"
                disabled={ocrScanning}
                onChange={(e) => {
                  const f = e.target.files?.[0] ?? null;
                  e.target.value = "";
                  void handleReceiptScan(f);
                }}
              />
            </label>
          )}
        </div>
        <div className="mt-1 flex items-baseline gap-2">
          <span className="text-2xl font-bold text-[var(--muted-foreground)]">
            ₺
          </span>
          <input
            id="quick-amount"
            type="text"
            inputMode="decimal"
            autoFocus
            required
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            placeholder="0,00"
            className="tabular-nums w-full bg-transparent text-3xl font-bold tracking-tight outline-none placeholder:text-[var(--muted-foreground)]/40"
          />
        </div>
      </div>

      {mode === "transfer" ? (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label>Kaynak Hesap</Label>
            <Select value={accountId} onValueChange={setAccountId}>
              <SelectTrigger>
                <SelectValue placeholder="Kaynak hesap seçin" />
              </SelectTrigger>
              <SelectContent>
                {activeAccounts.map((acc) => (
                  <SelectItem key={acc.id} value={acc.id}>
                    {acc.name} ({acc.currency})
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label>Hedef Hesap</Label>
            <Select value={toAccountId} onValueChange={setToAccountId}>
              <SelectTrigger>
                <SelectValue placeholder="Hedef hesap seçin" />
              </SelectTrigger>
              <SelectContent>
                {activeAccounts
                  .filter((a) => a.id !== accountId)
                  .map((acc) => (
                    <SelectItem key={acc.id} value={acc.id}>
                      {acc.name} ({acc.currency})
                    </SelectItem>
                  ))}
              </SelectContent>
            </Select>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label>Hesap</Label>
            <Select value={accountId} onValueChange={setAccountId}>
              <SelectTrigger>
                <SelectValue placeholder="Hesap seçin" />
              </SelectTrigger>
              <SelectContent>
                {activeAccounts.map((acc) => (
                  <SelectItem key={acc.id} value={acc.id}>
                    {acc.name} ({acc.currency})
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label>Kategori</Label>
            <Select value={categoryId} onValueChange={setCategoryOverride}>
              <SelectTrigger>
                <SelectValue placeholder="Kategori seçin" />
              </SelectTrigger>
              <SelectContent>
                {filteredCategories.map((cat) => (
                  <SelectItem key={cat.id} value={cat.id}>
                    {cat.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>
      )}

      <button
        type="button"
        onClick={() => setShowDetails((prev) => !prev)}
        className="flex w-full items-center justify-between rounded-xl border border-dashed border-[var(--border)] px-3.5 py-2.5 text-xs font-medium text-[var(--muted-foreground)] hover:bg-[var(--secondary)]"
      >
        <span>
          İsteğe Bağlı Detaylar (Alıcı, Açıklama, Etiket, Tarih, Fiş)
        </span>
        {showDetails ? (
          <ChevronUp className="size-4" />
        ) : (
          <ChevronDown className="size-4" />
        )}
      </button>

      {showDetails && (
        <div className="space-y-3 rounded-2xl border border-[var(--border)] bg-[var(--secondary)]/30 p-3.5">
          {mode !== "transfer" && (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="quick-recipient">
                  {mode === "income" ? "Kimden / Kaynak" : "Kime / İşyeri"}
                </Label>
                <Input
                  id="quick-recipient"
                  value={recipientName}
                  onChange={(e) => setRecipientName(e.target.value)}
                  placeholder={
                    mode === "income" ? "Örn. ABC Yazılım" : "Örn. Migros, BEDAŞ"
                  }
                />
              </div>
              <div className="space-y-1.5">
                <Label>Ödeme Yöntemi</Label>
                <Select
                  value={paymentMethod}
                  onValueChange={setPaymentMethod}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {PAYMENT_METHODS.map((pm) => (
                      <SelectItem key={pm} value={pm}>
                        {pm}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="quick-desc">Açıklama</Label>
              <Input
                id="quick-desc"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Kısa açıklama"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="quick-date">Tarih ve Saat</Label>
              <Input
                id="quick-date"
                type="datetime-local"
                value={dateTimeLocal}
                onChange={(e) => setDateTimeLocal(e.target.value)}
              />
            </div>
          </div>

          {mode !== "transfer" && tags.length > 0 && (
            <div className="space-y-1.5">
              <Label>Etiketler</Label>
              <div className="flex flex-wrap gap-1.5">
                {tags.map((tag) => {
                  const active = selectedTagIds.includes(tag.id);
                  return (
                    <button
                      key={tag.id}
                      type="button"
                      onClick={() => toggleTag(tag.id)}
                      className={cn(
                        "rounded-full border px-3 py-1 text-xs font-medium transition-colors",
                        active
                          ? "border-[var(--primary)] bg-[var(--primary)] text-white"
                          : "border-[var(--border)] bg-[var(--card)] text-[var(--foreground)]",
                      )}
                    >
                      #{tag.name}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <div className="space-y-1.5">
            <Label htmlFor="quick-notes">Not</Label>
            <Textarea
              id="quick-notes"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Eklemek istediğiniz detaylar..."
              className="min-h-[60px]"
            />
          </div>

          {mode !== "transfer" && (
            <div className="space-y-1.5">
              <Label htmlFor="quick-receipt">
                Fiş / Fatura (JPG, PNG, WEBP, PDF — Maks. 5 MB)
              </Label>
              <label
                htmlFor="quick-receipt"
                className="flex min-h-11 cursor-pointer items-center gap-2 rounded-xl border border-dashed border-[var(--input)] bg-[var(--card)] px-3.5 text-sm text-[var(--muted-foreground)] hover:bg-[var(--secondary)]"
              >
                <Paperclip className="size-4 shrink-0" />
                <span className="truncate">
                  {receiptFile
                    ? receiptFile.name
                    : "Dosya seçmek için dokunun"}
                </span>
              </label>
              <input
                id="quick-receipt"
                type="file"
                accept="image/jpeg,image/png,image/webp,application/pdf"
                className="sr-only"
                onChange={(e) => setReceiptFile(e.target.files?.[0] ?? null)}
              />
            </div>
          )}
        </div>
      )}

      <Button type="submit" size="lg" className="w-full" disabled={submitting}>
        {submitting && <Loader2 className="size-4 animate-spin" />}
        {mode === "expense"
          ? "Gideri Kaydet"
          : mode === "income"
            ? "Geliri Kaydet"
            : "Transferi Gerçekleştir"}
      </Button>
    </form>
  );
}

export function QuickTransactionSheet({
  open,
  onOpenChange,
  userId,
  vaultOwnerId,
  accounts,
  categories,
  tags,
  defaultMode = "expense",
  defaultToAccountId,
}: QuickTransactionSheetProps) {
  const effectiveVaultOwnerId = vaultOwnerId || userId;
  const isDesktop = useMediaQuery("(min-width: 768px)");
  const activeAccounts = React.useMemo(
    () => accounts.filter((a) => a.is_active),
    [accounts],
  );

  const formContent = open ? (
    <QuickTransactionForm
      key={`${effectiveVaultOwnerId}-${defaultMode}-${defaultToAccountId ?? "none"}`}
      onClose={() => onOpenChange(false)}
      userId={userId}
      vaultOwnerId={effectiveVaultOwnerId}
      activeAccounts={activeAccounts}
      categories={categories}
      tags={tags}
      defaultMode={defaultMode}
      defaultToAccountId={defaultToAccountId}
    />
  ) : null;

  if (isDesktop) {
    return (
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Hızlı İşlem Ekle</DialogTitle>
            <DialogDescription>
              Gelir, gider veya hesaplar arası transferi saniyeler içinde kaydedin.
            </DialogDescription>
          </DialogHeader>
          {formContent}
        </DialogContent>
      </Dialog>
    );
  }

  return (
    <Drawer open={open} onOpenChange={onOpenChange}>
      <DrawerContent>
        <DrawerHeader>
          <DrawerTitle>Hızlı İşlem Ekle</DrawerTitle>
          <DrawerDescription>
            Tutar, hesap ve kategori ile hemen kaydedin.
          </DrawerDescription>
        </DrawerHeader>
        {formContent}
      </DrawerContent>
    </Drawer>
  );
}
