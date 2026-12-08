"use server";

import { randomBytes } from "node:crypto";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import type { ActionResponse } from "@/features/accounts/actions";
import type { HouseholdInviteRow } from "@/services/finance-data";

const INVITE_CHARSET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

function generateInviteCode(): string {
  const bytes = randomBytes(6);
  let suffix = "";
  for (let i = 0; i < 6; i++) {
    const byte = bytes[i] ?? 0;
    suffix += INVITE_CHARSET[byte % INVITE_CHARSET.length] ?? "A";
  }
  return `KASA-${suffix}`;
}

export async function createHouseholdInviteAction(
  invitedEmail?: string,
): Promise<ActionResponse<{ invite: HouseholdInviteRow }>> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: "Oturum bulunamadı." };

  const normalizedEmail = invitedEmail?.trim().toLowerCase() || null;
  if (normalizedEmail && normalizedEmail === user.email?.toLowerCase()) {
    return {
      ok: false,
      error: "Kendi e-posta adresinize davet kodu oluşturamazsınız.",
    };
  }

  const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
  const inviteCode = generateInviteCode();

  const { data, error } = await supabase
    .from("household_invites")
    .insert({
      owner_id: user.id,
      invite_code: inviteCode,
      invited_email: normalizedEmail,
      expires_at: expiresAt,
    })
    .select("*")
    .single();

  if (error || !data) {
    return { ok: false, error: "Davet kodu oluşturulamadı. Lütfen tekrar deneyin." };
  }

  revalidatePath("/ayarlar");
  return { ok: true, data: { invite: data } };
}

export async function revokeHouseholdInviteAction(
  inviteId: string,
): Promise<ActionResponse> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: "Oturum bulunamadı." };

  const { error } = await supabase
    .from("household_invites")
    .update({ status: "revoked" })
    .eq("id", inviteId)
    .eq("owner_id", user.id)
    .eq("status", "pending");

  if (error) {
    return { ok: false, error: "Davet kodu iptal edilemedi." };
  }

  revalidatePath("/ayarlar");
  return { ok: true };
}

export async function acceptHouseholdInviteAction(
  code: string,
): Promise<ActionResponse<{ vaultOwnerId: string }>> {
  const trimmed = code.trim().toUpperCase();
  if (!trimmed) {
    return { ok: false, error: "Lütfen geçerli bir davet kodu girin." };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: "Oturum bulunamadı." };

  const { data, error } = await supabase.rpc("accept_household_invite", {
    p_code: trimmed,
  });

  if (error || !data) {
    const msg = error?.message ?? "";
    if (msg.includes("INVITE_NOT_FOUND")) {
      return { ok: false, error: "Davet kodu bulunamadı veya daha önce kullanıldı." };
    }
    if (msg.includes("INVITE_EXPIRED")) {
      return { ok: false, error: "Bu davet kodunun süresi dolmuş. Yeni kod isteyin." };
    }
    if (msg.includes("CANNOT_JOIN_OWN_VAULT")) {
      return { ok: false, error: "Kendi oluşturduğunuz daveti kabul edemezsiniz." };
    }
    if (msg.includes("INVITE_EMAIL_MISMATCH")) {
      return {
        ok: false,
        error: "Bu davet kodu farklı bir e-posta adresi için oluşturulmuş.",
      };
    }
    return { ok: false, error: "Ortak kasaya katılım tamamlanamadı." };
  }

  revalidatePath("/", "layout");
  return { ok: true, data: { vaultOwnerId: data } };
}

export async function switchActiveVaultAction(
  targetOwnerId: string | null,
): Promise<ActionResponse> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: "Oturum bulunamadı." };

  const nextVaultOwnerId =
    !targetOwnerId || targetOwnerId === user.id ? null : targetOwnerId;

  if (nextVaultOwnerId) {
    const { data: allowed } = await supabase.rpc("can_access_vault", {
      p_owner_id: nextVaultOwnerId,
    });
    if (!allowed) {
      return { ok: false, error: "Bu ortak kasaya erişim yetkiniz yok." };
    }
  }

  const { error } = await supabase
    .from("profiles")
    .update({ active_vault_owner_id: nextVaultOwnerId })
    .eq("id", user.id);

  if (error) {
    return { ok: false, error: "Aktif kasa değiştirilemedi." };
  }

  revalidatePath("/", "layout");
  return { ok: true };
}

export async function removeHouseholdMemberAction(
  ownerId: string,
  memberId: string,
): Promise<ActionResponse> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: "Oturum bulunamadı." };

  const { error } = await supabase
    .from("household_members")
    .delete()
    .eq("owner_id", ownerId)
    .eq("member_id", memberId);

  if (error) {
    return { ok: false, error: "Ortak kasa bağlantısı kaldırılamadı." };
  }

  revalidatePath("/", "layout");
  return { ok: true };
}
