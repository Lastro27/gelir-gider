"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  ArrowLeftRight,
  BarChart3,
  Bell,
  CalendarClock,
  CreditCard,
  LayoutDashboard,
  LogOut,
  PieChart,
  Plus,
  Settings,
  Sparkles,
  Wallet,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { ThemeToggle } from "./theme-toggle";
import { QuickTransactionSheet } from "@/components/transactions/quick-transaction-sheet";
import { PwaRegistrar } from "@/components/pwa/pwa-registrar";
import { InstallPwaBanner } from "@/components/pwa/install-pwa-banner";
import { clearOfflineDraftsForUser } from "@/lib/pwa/offline-drafts";
import { signOutAction } from "@/features/auth/actions";
import { markNotificationsReadAction } from "@/features/settings/actions";
import type { AppBootstrapData } from "@/services/finance-data";
import { cn } from "@/lib/utils/cn";

const DESKTOP_NAV = [
  { href: "/", label: "Ana Sayfa", icon: LayoutDashboard },
  { href: "/islemler", label: "İşlemler", icon: ArrowLeftRight },
  { href: "/hesaplar", label: "Hesaplar", icon: CreditCard },
  { href: "/butceler", label: "Bütçeler", icon: PieChart },
  { href: "/tekrarlayan", label: "Tekrarlayan", icon: CalendarClock },
  { href: "/raporlar", label: "Raporlar", icon: BarChart3 },
  { href: "/asistan", label: "AI Asistan", icon: Sparkles },
  { href: "/ayarlar", label: "Ayarlar", icon: Settings },
] as const;

const MOBILE_BOTTOM_NAV = [
  { href: "/", label: "Ana Sayfa", icon: LayoutDashboard },
  { href: "/islemler", label: "İşlemler", icon: ArrowLeftRight },
  { href: "/raporlar", label: "Raporlar", icon: BarChart3 },
  { href: "/ayarlar", label: "Ayarlar", icon: Settings },
] as const;

const MOBILE_QUICK_LINKS = [
  { href: "/hesaplar", label: "Hesaplar" },
  { href: "/butceler", label: "Bütçeler" },
  { href: "/tekrarlayan", label: "Tekrarlayan" },
  { href: "/asistan", label: "AI Asistan" },
] as const;

export function AppShell({
  bootstrap,
  children,
}: {
  bootstrap: AppBootstrapData;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const [quickOpen, setQuickOpen] = React.useState(false);
  const [notifOpen, setNotifOpen] = React.useState(false);

  async function handleSignOut() {
    await clearOfflineDraftsForUser(bootstrap.userId);
    await signOutAction();
  }

  async function handleMarkRead() {
    await markNotificationsReadAction();
    setNotifOpen(false);
  }

  return (
    <div className="min-h-dvh bg-[var(--background)] text-[var(--foreground)]">
      <PwaRegistrar userId={bootstrap.userId} />

      {/* Masaüstü Sol Sidebar */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col border-r border-[var(--border)] bg-[var(--card)] lg:flex">
        <div className="flex h-16 items-center gap-3 border-b border-[var(--border)] px-5">
          <div className="flex size-9 items-center justify-center rounded-xl bg-[var(--primary)] text-white">
            <Wallet className="size-5" />
          </div>
          <div className="min-w-0">
            <p className="truncate text-sm font-bold tracking-tight">
              Kasa Finans
            </p>
            <p className="truncate text-[11px] text-[var(--muted-foreground)]">
              {bootstrap.profile.full_name || bootstrap.email}
            </p>
          </div>
        </div>

        <nav className="flex-1 space-y-1 p-3">
          {DESKTOP_NAV.map((item) => {
            const active =
              item.href === "/"
                ? pathname === "/"
                : pathname.startsWith(item.href);
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  "flex min-h-11 items-center gap-3 rounded-xl px-3.5 text-sm font-medium transition-colors",
                  active
                    ? "bg-[var(--primary)]/10 text-[var(--primary)]"
                    : "text-[var(--muted-foreground)] hover:bg-[var(--secondary)] hover:text-[var(--foreground)]",
                )}
              >
                <Icon className="size-4 shrink-0" />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="space-y-2 border-t border-[var(--border)] p-3">
          <Button
            type="button"
            className="w-full"
            onClick={() => setQuickOpen(true)}
          >
            <Plus className="size-4" />
            Hızlı İşlem
          </Button>
          <Button
            type="button"
            variant="ghost"
            className="w-full justify-start text-[var(--muted-foreground)] hover:text-rose-600"
            onClick={handleSignOut}
          >
            <LogOut className="size-4" />
            Güvenli Çıkış
          </Button>
        </div>
      </aside>

      {/* Ana İçerik Kolonu */}
      <div className="lg:pl-64">
        <header className="sticky top-0 z-20 flex h-14 items-center justify-between border-b border-[var(--border)] bg-[var(--card)]/90 px-4 backdrop-blur-md lg:h-16 lg:px-8">
          <div className="flex items-center gap-2.5 lg:hidden">
            <div className="flex size-8 items-center justify-center rounded-xl bg-[var(--primary)] text-white">
              <Wallet className="size-4" />
            </div>
            <span className="text-sm font-bold tracking-tight">Kasa Finans</span>
          </div>

          <div className="hidden items-center gap-2 lg:flex">
            <span className="text-xs font-medium text-[var(--muted-foreground)]">
              Para Birimi: {bootstrap.profile.currency} • Mali Ay Başlangıcı:{" "}
              {bootstrap.profile.month_start_day}. gün
            </span>
          </div>

          <div className="relative flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="icon"
              aria-label="Bildirimler"
              onClick={() => setNotifOpen((prev) => !prev)}
              className="relative"
            >
              <Bell className="size-4" />
              {bootstrap.unreadNotifications.length > 0 && (
                <span className="absolute -right-1 -top-1 flex size-4 items-center justify-center rounded-full bg-rose-600 text-[10px] font-bold text-white">
                  {bootstrap.unreadNotifications.length}
                </span>
              )}
            </Button>
            <ThemeToggle />

            {notifOpen && (
              <div className="absolute right-0 top-13 z-50 w-80 rounded-2xl border border-[var(--border)] bg-[var(--card)] p-4 shadow-xl">
                <div className="mb-3 flex items-center justify-between">
                  <span className="text-sm font-semibold">Bildirimler</span>
                  {bootstrap.unreadNotifications.length > 0 && (
                    <button
                      type="button"
                      onClick={handleMarkRead}
                      className="text-xs font-medium text-[var(--primary)] hover:underline"
                    >
                      Tümünü okundu yap
                    </button>
                  )}
                </div>
                {bootstrap.unreadNotifications.length === 0 ? (
                  <p className="py-4 text-center text-xs text-[var(--muted-foreground)]">
                    Yeni bildiriminiz bulunmuyor.
                  </p>
                ) : (
                  <div className="max-h-64 space-y-2.5 overflow-y-auto">
                    {bootstrap.unreadNotifications.map((n) => (
                      <div
                        key={n.id}
                        className="rounded-xl border border-[var(--border)] p-2.5 text-xs"
                      >
                        <div className="mb-0.5 flex items-center justify-between gap-2">
                          <span className="font-semibold">{n.title}</span>
                          <Badge
                            variant={
                              n.type === "budget_exceeded"
                                ? "destructive"
                                : n.type === "budget_warning"
                                  ? "warning"
                                  : "default"
                            }
                          >
                            Yeni
                          </Badge>
                        </div>
                        <p className="text-[var(--muted-foreground)]">
                          {n.body}
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </header>

        {/* Mobilde hızlı alt bölüm bağlantıları */}
        <div className="flex items-center gap-2 overflow-x-auto border-b border-[var(--border)] bg-[var(--card)]/60 px-4 py-2 lg:hidden">
          {MOBILE_QUICK_LINKS.map((item) => {
            const active = pathname.startsWith(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  "shrink-0 rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors",
                  active
                    ? "bg-[var(--primary)] text-white"
                    : "bg-[var(--secondary)] text-[var(--muted-foreground)]",
                )}
              >
                {item.label}
              </Link>
            );
          })}
        </div>

        <main className="mx-auto max-w-6xl px-4 pb-28 pt-5 lg:px-8 lg:pb-10 lg:pt-6">
          <InstallPwaBanner />
          {children}
        </main>
      </div>

      {/* Sağ Altta Sabit "+" Hızlı İşlem Butonu */}
      <button
        type="button"
        aria-label="Hızlı işlem ekle"
        data-testid="quick-add-fab"
        onClick={() => setQuickOpen(true)}
        className="fixed bottom-[calc(4.75rem+env(safe-area-inset-bottom))] right-4 z-40 flex size-14 items-center justify-center rounded-full bg-[var(--primary)] text-white shadow-lg shadow-blue-600/30 transition-transform hover:scale-105 active:scale-95 lg:bottom-8 lg:right-8"
      >
        <Plus className="size-6" />
      </button>

      {/* Mobil Alt Navigasyon (4 Ana Sekme + Safe Area) */}
      <nav
        aria-label="Alt navigasyon"
        className="fixed inset-x-0 bottom-0 z-30 border-t border-[var(--border)] bg-[var(--card)]/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-md lg:hidden"
      >
        <div className="grid h-16 grid-cols-4">
          {MOBILE_BOTTOM_NAV.map((item) => {
            const active =
              item.href === "/"
                ? pathname === "/"
                : pathname.startsWith(item.href);
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  "flex min-h-11 flex-col items-center justify-center gap-1 text-[11px] font-medium transition-colors",
                  active
                    ? "text-[var(--primary)]"
                    : "text-[var(--muted-foreground)]",
                )}
              >
                <Icon className="size-5" />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </div>
      </nav>

      <QuickTransactionSheet
        open={quickOpen}
        onOpenChange={setQuickOpen}
        userId={bootstrap.userId}
        accounts={bootstrap.accounts}
        categories={bootstrap.categories}
        tags={bootstrap.tags}
      />
    </div>
  );
}
