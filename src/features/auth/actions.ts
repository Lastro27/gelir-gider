"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export interface AuthActionResult {
  error?: string;
  success?: string;
  requiresEmailConfirmation?: boolean;
}

export async function signInWithEmailAction(formData: {
  email: string;
  password: string;
  redirectTo?: string;
}): Promise<AuthActionResult> {
  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({
    email: formData.email.trim(),
    password: formData.password,
  });

  if (error) {
    if (error.message.includes("Invalid login credentials")) {
      return { error: "E-posta adresi veya şifre hatalı." };
    }
    if (error.message.includes("Email not confirmed")) {
      return {
        error: "E-posta adresiniz henüz doğrulanmamış. Lütfen gelen kutunuzu kontrol edin.",
      };
    }
    return { error: "Giriş yapılırken bir sorun oluştu. Lütfen tekrar deneyin." };
  }

  const candidate = formData.redirectTo ?? "/";
  const safeRedirect =
    candidate.startsWith("/") && !candidate.startsWith("//") ? candidate : "/";

  revalidatePath("/", "layout");
  redirect(safeRedirect);
}

export async function signUpWithEmailAction(formData: {
  full_name: string;
  email: string;
  password: string;
}): Promise<AuthActionResult> {
  const supabase = await createClient();
  const appUrl =
    process.env.NEXT_PUBLIC_APP_URL?.replace(/\/$/, "") ?? "http://localhost:3000";

  const { data, error } = await supabase.auth.signUp({
    email: formData.email.trim(),
    password: formData.password,
    options: {
      emailRedirectTo: `${appUrl}/auth/callback`,
      data: {
        full_name: formData.full_name.trim(),
      },
    },
  });

  if (error) {
    if (error.message.toLowerCase().includes("already registered")) {
      return { error: "Bu e-posta adresiyle kayıtlı bir hesap zaten var." };
    }
    return { error: "Kayıt işlemi sırasında bir hata oluştu." };
  }

  if (data.session) {
    revalidatePath("/", "layout");
    redirect("/");
  }

  return {
    requiresEmailConfirmation: true,
    success:
      "Hesabınız oluşturuldu! Giriş yapmadan önce e-posta adresinize gönderilen doğrulama bağlantısına tıklayın.",
  };
}

export async function requestPasswordResetAction(
  email: string,
): Promise<AuthActionResult> {
  const supabase = await createClient();
  const appUrl =
    process.env.NEXT_PUBLIC_APP_URL?.replace(/\/$/, "") ?? "http://localhost:3000";

  const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
    redirectTo: `${appUrl}/auth/callback?next=/sifre-yenile`,
  });

  if (error) {
    return { error: "Şifre sıfırlama bağlantısı gönderilemedi. Lütfen tekrar deneyin." };
  }

  return {
    success:
      "Eğer bu e-posta adresine kayıtlı bir hesap varsa, şifre sıfırlama bağlantısı gönderildi.",
  };
}

export async function updatePasswordAction(
  newPassword: string,
): Promise<AuthActionResult> {
  const supabase = await createClient();
  const { error } = await supabase.auth.updateUser({
    password: newPassword,
  });

  if (error) {
    return { error: "Şifre güncellenemedi. Oturumunuzun süresi dolmuş olabilir." };
  }

  revalidatePath("/", "layout");
  redirect("/");
}

export async function signOutAction(): Promise<void> {
  const supabase = await createClient();
  await supabase.auth.signOut();
  revalidatePath("/", "layout");
  redirect("/giris");
}
