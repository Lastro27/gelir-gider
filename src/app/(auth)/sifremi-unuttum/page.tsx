"use client";

import * as React from "react";
import Link from "next/link";
import { Loader2, Mail } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { requestPasswordResetAction } from "@/features/auth/actions";

export default function ForgotPasswordPage() {
  const [email, setEmail] = React.useState("");
  const [loading, setLoading] = React.useState(false);
  const [sentMessage, setSentMessage] = React.useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!email.trim()) {
      toast.error("Lütfen e-posta adresinizi girin.");
      return;
    }
    setLoading(true);
    const result = await requestPasswordResetAction(email);
    setLoading(false);

    if (result.error) {
      toast.error(result.error);
      return;
    }
    if (result.success) {
      setSentMessage(result.success);
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Şifre Sıfırlama</CardTitle>
        <CardDescription>
          Kayıtlı e-posta adresinize şifre yenileme bağlantısı gönderelim.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {sentMessage ? (
          <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-4 text-sm text-emerald-800 dark:text-emerald-300">
            {sentMessage}
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="reset-email">E-posta Adresi</Label>
              <Input
                id="reset-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="ornek@eposta.com"
                required
              />
            </div>
            <Button type="submit" className="w-full" disabled={loading}>
              {loading ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <Mail className="size-4" />
              )}
              Sıfırlama Bağlantısı Gönder
            </Button>
          </form>
        )}

        <p className="text-center text-sm text-[var(--muted-foreground)]">
          <Link
            href="/giris"
            className="font-medium text-[var(--primary)] hover:underline"
          >
            Giriş ekranına dön
          </Link>
        </p>
      </CardContent>
    </Card>
  );
}
