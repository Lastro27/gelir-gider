"use client";

import * as React from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Loader2, LogIn } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { createClient } from "@/lib/supabase/client";
import { loginSchema } from "@/lib/validations/schemas";
import { signInWithEmailAction } from "@/features/auth/actions";

type LoginValues = z.infer<typeof loginSchema>;

function LoginFormInner() {
  const searchParams = useSearchParams();
  const oauthError = searchParams.get("error");
  const rawRedirect = searchParams.get("redirect") ?? "/";
  const safeRedirect =
    rawRedirect.startsWith("/") && !rawRedirect.startsWith("//")
      ? rawRedirect
      : "/";
  const isInviteFlow = safeRedirect.includes("davet=");
  const [oauthLoading, setOauthLoading] = React.useState(false);

  const form = useForm<LoginValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: "", password: "" },
  });

  React.useEffect(() => {
    if (oauthError === "oauth_failed") {
      toast.error("Google ile oturum açma doğrulanamadı. Lütfen tekrar deneyin.");
    }
  }, [oauthError]);

  async function onSubmit(values: LoginValues) {
    const result = await signInWithEmailAction({
      ...values,
      redirectTo: safeRedirect,
    });
    if (result?.error) {
      toast.error(result.error);
    }
  }

  async function handleGoogleLogin() {
    setOauthLoading(true);
    try {
      if (safeRedirect !== "/") {
        document.cookie = `kasa_post_auth_redirect=${encodeURIComponent(safeRedirect)}; Path=/; Max-Age=600; SameSite=Lax`;
      }
      const supabase = createClient();
      const { error } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: {
          redirectTo: `${window.location.origin}/auth/callback`,
        },
      });
      if (error) {
        toast.error("Google ile giriş başlatılamadı.");
        setOauthLoading(false);
      }
    } catch {
      toast.error("Beklenmeyen bir hata oluştu.");
      setOauthLoading(false);
    }
  }

  const isSubmitting = form.formState.isSubmitting;

  return (
    <Card className="border-[var(--border)] shadow-sm">
      <CardHeader>
        <CardTitle>Hesabınıza Giriş Yapın</CardTitle>
        <CardDescription>
          Finansal hareketlerinizi görüntülemek için oturum açın.
        </CardDescription>
        {isInviteFlow && (
          <p className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-700 dark:text-emerald-300">
            Ortak Aile Kasası davetine katılmak için önce hesabınıza giriş yapın;
            ardından davet kodunuz otomatik doldurulacaktır.
          </p>
        )}
      </CardHeader>
      <CardContent className="space-y-4">
        <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="login-email">E-posta</Label>
            <Input
              id="login-email"
              type="email"
              autoComplete="email"
              placeholder="ornek@eposta.com"
              {...form.register("email")}
            />
            {form.formState.errors.email && (
              <p className="text-xs text-rose-600">
                {form.formState.errors.email.message}
              </p>
            )}
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <Label htmlFor="login-password">Şifre</Label>
              <Link
                href="/sifremi-unuttum"
                className="text-xs font-medium text-[var(--primary)] hover:underline"
              >
                Şifremi unuttum
              </Link>
            </div>
            <Input
              id="login-password"
              type="password"
              autoComplete="current-password"
              placeholder="••••••••"
              {...form.register("password")}
            />
            {form.formState.errors.password && (
              <p className="text-xs text-rose-600">
                {form.formState.errors.password.message}
              </p>
            )}
          </div>

          <Button type="submit" className="w-full" disabled={isSubmitting}>
            {isSubmitting ? (
              <Loader2 className="size-4 animate-spin" />
            ) : (
              <LogIn className="size-4" />
            )}
            Giriş Yap
          </Button>
        </form>

        <div className="relative flex items-center py-1">
          <div className="grow border-t border-[var(--border)]" />
          <span className="mx-3 text-xs text-[var(--muted-foreground)]">veya</span>
          <div className="grow border-t border-[var(--border)]" />
        </div>

        <Button
          type="button"
          variant="outline"
          className="w-full"
          disabled={oauthLoading}
          onClick={handleGoogleLogin}
        >
          {oauthLoading && <Loader2 className="size-4 animate-spin" />}
          Google ile Giriş Yap
        </Button>

        <p className="text-center text-sm text-[var(--muted-foreground)]">
          Hesabınız yok mu?{" "}
          <Link
            href="/kayit"
            className="font-medium text-[var(--primary)] hover:underline"
          >
            Ücretsiz Kayıt Olun
          </Link>
        </p>
      </CardContent>
    </Card>
  );
}

export default function LoginPage() {
  return (
    <React.Suspense
      fallback={
        <Card>
          <CardContent className="p-6 text-center text-sm text-[var(--muted-foreground)]">
            Yükleniyor...
          </CardContent>
        </Card>
      }
    >
      <LoginFormInner />
    </React.Suspense>
  );
}
