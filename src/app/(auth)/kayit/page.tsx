"use client";

import * as React from "react";
import Link from "next/link";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Loader2, UserPlus } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { registerSchema } from "@/lib/validations/schemas";
import { signUpWithEmailAction } from "@/features/auth/actions";

type RegisterValues = z.infer<typeof registerSchema>;

export default function RegisterPage() {
  const [confirmationMessage, setConfirmationMessage] = React.useState<string | null>(
    null,
  );

  const form = useForm<RegisterValues>({
    resolver: zodResolver(registerSchema),
    defaultValues: {
      full_name: "",
      email: "",
      password: "",
      confirmPassword: "",
    },
  });

  async function onSubmit(values: RegisterValues) {
    const result = await signUpWithEmailAction({
      full_name: values.full_name,
      email: values.email,
      password: values.password,
    });
    if (result?.error) {
      toast.error(result.error);
      return;
    }
    if (result?.requiresEmailConfirmation && result.success) {
      setConfirmationMessage(result.success);
      toast.success("Doğrulama e-postası gönderildi.");
    }
  }

  return (
    <Card className="border-[var(--border)] shadow-sm">
      <CardHeader>
        <CardTitle>Yeni Hesap Oluşturun</CardTitle>
        <CardDescription>
          Gelir ve giderlerinizi güvenle takip etmeye başlayın.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {confirmationMessage ? (
          <div className="space-y-4 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-4 text-sm text-emerald-800 dark:text-emerald-300">
            <p>{confirmationMessage}</p>
            <Button asChild className="w-full" variant="outline">
              <Link href="/giris">Giriş Sayfasına Dön</Link>
            </Button>
          </div>
        ) : (
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="reg-name">Ad Soyad</Label>
              <Input
                id="reg-name"
                placeholder="Örn. Ahmet Yılmaz"
                autoComplete="name"
                {...form.register("full_name")}
              />
              {form.formState.errors.full_name && (
                <p className="text-xs text-rose-600">
                  {form.formState.errors.full_name.message}
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="reg-email">E-posta</Label>
              <Input
                id="reg-email"
                type="email"
                placeholder="ornek@eposta.com"
                autoComplete="email"
                {...form.register("email")}
              />
              {form.formState.errors.email && (
                <p className="text-xs text-rose-600">
                  {form.formState.errors.email.message}
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="reg-password">Şifre</Label>
              <Input
                id="reg-password"
                type="password"
                placeholder="En az 8 karakter"
                autoComplete="new-password"
                {...form.register("password")}
              />
              {form.formState.errors.password && (
                <p className="text-xs text-rose-600">
                  {form.formState.errors.password.message}
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="reg-confirm">Şifre Tekrar</Label>
              <Input
                id="reg-confirm"
                type="password"
                placeholder="Şifreyi tekrar girin"
                autoComplete="new-password"
                {...form.register("confirmPassword")}
              />
              {form.formState.errors.confirmPassword && (
                <p className="text-xs text-rose-600">
                  {form.formState.errors.confirmPassword.message}
                </p>
              )}
            </div>

            <Button
              type="submit"
              className="w-full"
              disabled={form.formState.isSubmitting}
            >
              {form.formState.isSubmitting ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <UserPlus className="size-4" />
              )}
              Kayıt Ol
            </Button>
          </form>
        )}

        <p className="text-center text-sm text-[var(--muted-foreground)]">
          Zaten hesabınız var mı?{" "}
          <Link
            href="/giris"
            className="font-medium text-[var(--primary)] hover:underline"
          >
            Giriş Yapın
          </Link>
        </p>
      </CardContent>
    </Card>
  );
}
