"use client";

import * as React from "react";
import Link from "next/link";
import { useTheme } from "next-themes";
import {
  Bell,
  Download,
  Loader2,
  Plus,
  ShieldAlert,
  Tag,
  Trash2,
  User,
} from "lucide-react";
import { toast } from "sonner";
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
  createCustomCategoryAction,
  createTagAction,
  deleteCurrentUserAccountAction,
  deleteCustomCategoryAction,
  deleteTagAction,
  updateNotificationPreferencesAction,
  updateProfileAction,
} from "@/features/settings/actions";
import { clearOfflineDraftsForUser } from "@/lib/pwa/offline-drafts";
import type {
  CategoryRow,
  ProfileRow,
  TagRow,
} from "@/services/finance-data";

function urlBase64ToUint8Array(base64String: string) {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

export function SettingsView({
  profile,
  email,
  categories,
  tags,
  vapidPublicKey,
}: {
  profile: ProfileRow;
  email: string;
  categories: CategoryRow[];
  tags: TagRow[];
  vapidPublicKey: string;
}) {
  const { setTheme } = useTheme();

  // Profil form
  const [fullName, setFullName] = React.useState(profile.full_name ?? "");
  const [currency, setCurrency] = React.useState(profile.currency || "TRY");
  const [timezone, setTimezone] = React.useState(
    profile.timezone || "Europe/Istanbul",
  );
  const [monthStartDay, setMonthStartDay] = React.useState(
    String(profile.month_start_day || 1),
  );
  const [themePref, setThemePref] = React.useState<ProfileRow["theme"]>(
    profile.theme || "system",
  );
  const [profileSaving, setProfileSaving] = React.useState(false);

  // Kategori ekleme
  const [catName, setCatName] = React.useState("");
  const [catType, setCatType] = React.useState<"expense" | "income">("expense");
  const [catColor, setCatColor] = React.useState("#2563eb");
  const [catSaving, setCatSaving] = React.useState(false);

  // Etiket ekleme
  const [tagName, setTagName] = React.useState("");
  const [tagColor, setTagColor] = React.useState("#0ea5e9");
  const [tagSaving, setTagSaving] = React.useState(false);

  // Bildirim tercihleri
  const notifPrefs = (profile.notification_preferences ?? {}) as {
    budget_alerts?: boolean;
    upcoming_payments?: boolean;
    push_enabled?: boolean;
  };
  const [budgetAlerts, setBudgetAlerts] = React.useState(
    notifPrefs.budget_alerts !== false,
  );
  const [upcomingAlerts, setUpcomingAlerts] = React.useState(
    notifPrefs.upcoming_payments !== false,
  );
  const [pushEnabled, setPushEnabled] = React.useState(
    notifPrefs.push_enabled === true,
  );

  // Hesap silme
  const [deleteModalOpen, setDeleteModalOpen] = React.useState(false);
  const [deleteConfirmText, setDeleteConfirmText] = React.useState("");
  const [deletingAccount, setDeletingAccount] = React.useState(false);

  async function handleSaveProfile(e: React.FormEvent) {
    e.preventDefault();
    setProfileSaving(true);
    try {
      const res = await updateProfileAction({
        full_name: fullName,
        currency,
        timezone,
        month_start_day: Number(monthStartDay) || 1,
        theme: themePref,
      });
      if (!res.ok) {
        toast.error(res.error ?? "Profil güncellenemedi.");
        return;
      }
      setTheme(themePref);
      toast.success("Profil ve finansal tercihler kaydedildi.");
    } finally {
      setProfileSaving(false);
    }
  }

  async function handleAddCategory(e: React.FormEvent) {
    e.preventDefault();
    if (!catName.trim()) return;
    setCatSaving(true);
    try {
      const res = await createCustomCategoryAction({
        name: catName,
        type: catType,
        color: catColor,
        icon: "tag",
      });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success("Özel kategori eklendi.");
      setCatName("");
    } finally {
      setCatSaving(false);
    }
  }

  async function handleAddTag(e: React.FormEvent) {
    e.preventDefault();
    if (!tagName.trim()) return;
    setTagSaving(true);
    try {
      const res = await createTagAction({ name: tagName, color: tagColor });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success("Etiket eklendi.");
      setTagName("");
    } finally {
      setTagSaving(false);
    }
  }

  async function handleNotificationPrefChange(
    nextBudget: boolean,
    nextUpcoming: boolean,
    nextPush: boolean,
  ) {
    setBudgetAlerts(nextBudget);
    setUpcomingAlerts(nextUpcoming);
    setPushEnabled(nextPush);

    if (nextPush && vapidPublicKey && "serviceWorker" in navigator) {
      try {
        const perm = await Notification.requestPermission();
        if (perm !== "granted") {
          toast.error("Tarayıcı bildirim izni reddedildi.");
          setPushEnabled(false);
          return;
        }
        const reg = await navigator.serviceWorker.ready;
        const sub = await reg.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: urlBase64ToUint8Array(vapidPublicKey),
        });
        await fetch("/api/push/subscribe", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(sub.toJSON()),
        });
      } catch {
        toast.error("Push bildirimi aboneliği etkinleştirilemedi.");
      }
    }

    await updateNotificationPreferencesAction({
      budget_alerts: nextBudget,
      upcoming_payments: nextUpcoming,
      push_enabled: nextPush,
    });
    toast.success("Bildirim tercihleri güncellendi.");
  }

  async function handleDeleteAccount(e: React.FormEvent) {
    e.preventDefault();
    setDeletingAccount(true);
    try {
      await clearOfflineDraftsForUser(profile.id);
      const res = await deleteCurrentUserAccountAction(deleteConfirmText);
      if (res && !res.ok) {
        toast.error(res.error ?? "Hesap silinemedi.");
        setDeletingAccount(false);
      }
    } catch {
      setDeletingAccount(false);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Ayarlar</h1>
        <p className="text-sm text-[var(--muted-foreground)]">
          Profil, tema, mali ay başlangıcı, kategoriler, etiketler ve veri
          güvenliği ayarları.
        </p>
      </div>

      {/* 1. Profil & Mali Tercihler */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <User className="size-4" />
            Profil ve Mali Tercihler
          </CardTitle>
          <CardDescription>E-posta: {email}</CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSaveProfile} className="space-y-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="prof-name">Ad Soyad</Label>
                <Input
                  id="prof-name"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  required
                />
              </div>

              <div className="space-y-1.5">
                <Label>Tema</Label>
                <Select
                  value={themePref}
                  onValueChange={(v) => setThemePref(v as ProfileRow["theme"])}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="system">Sistemi Takip Et</SelectItem>
                    <SelectItem value="light">Açık Tema</SelectItem>
                    <SelectItem value="dark">Koyu Tema</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label>Varsayılan Para Birimi</Label>
                <Select value={currency} onValueChange={setCurrency}>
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

              <div className="space-y-1.5">
                <Label htmlFor="prof-day">Mali Ay Başlangıç Günü (1-31)</Label>
                <Input
                  id="prof-day"
                  type="number"
                  min={1}
                  max={31}
                  value={monthStartDay}
                  onChange={(e) => setMonthStartDay(e.target.value)}
                />
              </div>

              <div className="space-y-1.5 sm:col-span-2">
                <Label>Saat Dilimi</Label>
                <Select value={timezone} onValueChange={setTimezone}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Europe/Istanbul">
                      Europe/Istanbul (UTC+03:00)
                    </SelectItem>
                    <SelectItem value="Europe/London">Europe/London</SelectItem>
                    <SelectItem value="Europe/Berlin">Europe/Berlin</SelectItem>
                    <SelectItem value="America/New_York">
                      America/New_York
                    </SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <Button asChild variant="outline" size="sm">
                <Link href="/hesaplar">Hesap Yönetimine Git</Link>
              </Button>
              <Button type="submit" disabled={profileSaving}>
                {profileSaving && <Loader2 className="size-4 animate-spin" />}
                Tercihleri Kaydet
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      {/* 2. Kategori Yönetimi */}
      <Card>
        <CardHeader>
          <CardTitle>Kategori Yönetimi</CardTitle>
          <CardDescription>
            Sistem kategorileri korunur ve silinemez; dilediğiniz kadar özel
            kategori ekleyebilirsiniz.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <form
            onSubmit={handleAddCategory}
            className="flex flex-col gap-2 sm:flex-row"
          >
            <Input
              value={catName}
              onChange={(e) => setCatName(e.target.value)}
              placeholder="Yeni kategori adı"
              className="flex-1"
            />
            <Select
              value={catType}
              onValueChange={(v) => setCatType(v as "income" | "expense")}
            >
              <SelectTrigger className="w-full sm:w-32">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="expense">Gider</SelectItem>
                <SelectItem value="income">Gelir</SelectItem>
              </SelectContent>
            </Select>
            <Input
              type="color"
              value={catColor}
              onChange={(e) => setCatColor(e.target.value)}
              className="w-16 p-1"
              aria-label="Kategori rengi"
            />
            <Button type="submit" disabled={catSaving}>
              <Plus className="size-4" />
              Ekle
            </Button>
          </form>

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {categories.map((cat) => (
              <div
                key={cat.id}
                className="flex items-center justify-between rounded-xl border border-[var(--border)] px-3 py-2 text-sm"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className="size-3 shrink-0 rounded-full"
                    style={{ backgroundColor: cat.color }}
                  />
                  <span className="truncate font-medium">{cat.name}</span>
                  <Badge variant="secondary" className="text-[10px]">
                    {cat.type === "income" ? "Gelir" : "Gider"}
                  </Badge>
                </div>
                {cat.is_system ? (
                  <Badge variant="outline" className="text-[10px]">
                    Sistem
                  </Badge>
                ) : (
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    aria-label={`${cat.name} kategorisini sil`}
                    onClick={async () => {
                      const res = await deleteCustomCategoryAction(cat.id);
                      if (!res.ok) toast.error(res.error);
                      else toast.success("Kategori silindi.");
                    }}
                  >
                    <Trash2 className="size-4 text-rose-600" />
                  </Button>
                )}
              </div>
            ))}
          </div>
        </CardContent>
      </Card>

      {/* 3. Etiket Yönetimi */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Tag className="size-4" />
            Etiket Yönetimi
          </CardTitle>
          <CardDescription>
            İşlemleri projelere, tatillere veya özel dönemlere göre etiketleyin.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <form
            onSubmit={handleAddTag}
            className="flex flex-col gap-2 sm:flex-row"
          >
            <Input
              value={tagName}
              onChange={(e) => setTagName(e.target.value)}
              placeholder="Yeni etiket (örn. iş-seyahati)"
              className="flex-1"
            />
            <Input
              type="color"
              value={tagColor}
              onChange={(e) => setTagColor(e.target.value)}
              className="w-16 p-1"
              aria-label="Etiket rengi"
            />
            <Button type="submit" disabled={tagSaving}>
              <Plus className="size-4" />
              Etiket Ekle
            </Button>
          </form>

          <div className="flex flex-wrap gap-2">
            {tags.length === 0 ? (
              <p className="text-xs text-[var(--muted-foreground)]">
                Henüz etiket oluşturmadınız.
              </p>
            ) : (
              tags.map((t) => (
                <div
                  key={t.id}
                  className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--secondary)]/50 py-1 pl-3 pr-1.5 text-xs font-medium"
                >
                  <span
                    className="size-2 rounded-full"
                    style={{ backgroundColor: t.color }}
                  />
                  <span>#{t.name}</span>
                  <button
                    type="button"
                    aria-label={`${t.name} etiketini sil`}
                    onClick={async () => {
                      const res = await deleteTagAction(t.id);
                      if (!res.ok) toast.error(res.error);
                      else toast.success("Etiket silindi.");
                    }}
                    className="rounded-full p-1 hover:bg-[var(--secondary)]"
                  >
                    <Trash2 className="size-3 text-rose-600" />
                  </button>
                </div>
              ))
            )}
          </div>
        </CardContent>
      </Card>

      {/* 4. Bildirim Tercihleri & Veri Dışa Aktarma */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Bell className="size-4" />
              Bildirim Tercihleri
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex items-center justify-between gap-4">
              <div>
                <p className="text-sm font-medium">Bütçe Eşik Uyarıları</p>
                <p className="text-xs text-[var(--muted-foreground)]">
                  %80 ve %100 bütçe sınırlarında bildirim oluşturur.
                </p>
              </div>
              <Switch
                checked={budgetAlerts}
                onCheckedChange={(c) =>
                  handleNotificationPrefChange(c, upcomingAlerts, pushEnabled)
                }
              />
            </div>
            <div className="flex items-center justify-between gap-4">
              <div>
                <p className="text-sm font-medium">Yaklaşan Ödeme Hatırlatması</p>
                <p className="text-xs text-[var(--muted-foreground)]">
                  Tekrarlayan kurallar işlendiğinde bilgilendirir.
                </p>
              </div>
              <Switch
                checked={upcomingAlerts}
                onCheckedChange={(c) =>
                  handleNotificationPrefChange(budgetAlerts, c, pushEnabled)
                }
              />
            </div>
            <div className="flex items-center justify-between gap-4">
              <div>
                <p className="text-sm font-medium">Tarayıcı Push Bildirimleri</p>
                <p className="text-xs text-[var(--muted-foreground)]">
                  PWA üzerinden anlık cihaz bildirimi alır.
                </p>
              </div>
              <Switch
                checked={pushEnabled}
                onCheckedChange={(c) =>
                  handleNotificationPrefChange(budgetAlerts, upcomingAlerts, c)
                }
              />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Download className="size-4" />
              Veri Dışa Aktarma
            </CardTitle>
            <CardDescription>
              Tüm finansal kayıtlarınızı istediğiniz formatta yedekleyin.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-2.5">
            <Button asChild variant="outline" className="justify-start">
              <a href="/api/exports?format=xlsx">
                Excel Çalışma Kitabı İndir (.xlsx)
              </a>
            </Button>
            <Button asChild variant="outline" className="justify-start">
              <a href="/api/exports?format=csv">
                CSV Dosyası İndir (Formül Korumalı)
              </a>
            </Button>
            <Button asChild variant="outline" className="justify-start">
              <a href="/api/exports?format=json">Ham JSON Yedeği İndir</a>
            </Button>
          </CardContent>
        </Card>
      </div>

      {/* 5. Güvenli Hesap Silme */}
      <Card className="border-rose-500/30">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-rose-600 dark:text-rose-400">
            <ShieldAlert className="size-4" />
            Hesap Silme (Tehlikeli Alan)
          </CardTitle>
          <CardDescription>
            Hesabınızı sildiğinizde tüm hesaplarınız, işlemleriniz, transferleriniz,
            bütçeleriniz, denetim kayıtlarınız ve Storage üzerindeki tüm fiş/fatura
            dosyalarınız geri döndürülemez biçimde silinir.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Button
            type="button"
            variant="destructive"
            onClick={() => setDeleteModalOpen(true)}
          >
            Hesabımı Kalıcı Olarak Sil
          </Button>
        </CardContent>
      </Card>

      <Dialog open={deleteModalOpen} onOpenChange={setDeleteModalOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Kalıcı Hesap Silme Onayı</DialogTitle>
            <DialogDescription>
              Bu işlem geri alınamaz. Devam etmek için aşağıdaki kutuya{" "}
              <strong>HESABIMI SIL</strong> yazın.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleDeleteAccount} className="space-y-4">
            <Input
              value={deleteConfirmText}
              onChange={(e) => setDeleteConfirmText(e.target.value)}
              placeholder="HESABIMI SIL"
              required
            />
            <Button
              type="submit"
              variant="destructive"
              className="w-full"
              disabled={deletingAccount}
            >
              {deletingAccount && <Loader2 className="size-4 animate-spin" />}
              Tüm Verilerimi ve Hesabımı Sil
            </Button>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
