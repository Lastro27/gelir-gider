import { describe, expect, it } from "vitest";
import {
  buildGmailComposeUrl,
  buildInviteUrl,
  buildMailtoUrl,
  buildWhatsAppShareUrl,
} from "@/lib/household/invite-share";

describe("Ortak kasa davet paylaşım URL yardımcıları", () => {
  it("buildInviteUrl davet kodunu normalize edip URL oluşturur", () => {
    expect(buildInviteUrl("https://gelir-gider-mu.vercel.app/", " kasa-ab12cd ")).toBe(
      "https://gelir-gider-mu.vercel.app/ayarlar?davet=KASA-AB12CD",
    );
  });

  it("buildGmailComposeUrl alıcı, konu ve gövde ile geçerli Gmail URL'si üretir", () => {
    const inviteUrl = buildInviteUrl("https://kasa.example", "KASA-9Z8Y7X");
    const url = buildGmailComposeUrl({
      toEmail: "esim@gmail.com",
      inviterName: "Ahmet",
      inviteCode: "KASA-9Z8Y7X",
      inviteUrl,
    });

    const parsed = new URL(url);
    expect(parsed.origin + parsed.pathname).toBe("https://mail.google.com/mail/");
    expect(parsed.searchParams.get("view")).toBe("cm");
    expect(parsed.searchParams.get("fs")).toBe("1");
    expect(parsed.searchParams.get("to")).toBe("esim@gmail.com");
    expect(parsed.searchParams.get("su")).toContain("Ahmet");
    expect(parsed.searchParams.get("body")).toContain("KASA-9Z8Y7X");
    expect(parsed.searchParams.get("body")).toContain(inviteUrl);
  });

  it("buildGmailComposeUrl e-posta verilmediğinde to parametresini eklemez", () => {
    const inviteUrl = buildInviteUrl("https://kasa.example", "KASA-112233");
    const url = buildGmailComposeUrl({
      inviterName: "Ayşe",
      inviteCode: "KASA-112233",
      inviteUrl,
    });

    const parsed = new URL(url);
    expect(parsed.searchParams.has("to")).toBe(false);
    expect(parsed.searchParams.get("body")).toContain("KASA-112233");
  });

  it("buildMailtoUrl ve buildWhatsAppShareUrl doğru bağlantılar üretir", () => {
    const inviteUrl = buildInviteUrl("https://kasa.example", "KASA-QWER12");
    const mailto = buildMailtoUrl({
      toEmail: "es@gmail.com",
      inviterName: "Mehmet",
      inviteCode: "KASA-QWER12",
      inviteUrl,
    });
    expect(mailto.startsWith("mailto:es%40gmail.com?")).toBe(true);
    expect(mailto).toContain("KASA-QWER12");

    const wa = buildWhatsAppShareUrl({
      inviterName: "Mehmet",
      inviteCode: "KASA-QWER12",
      inviteUrl,
    });
    expect(wa.startsWith("https://wa.me/?text=")).toBe(true);
    expect(decodeURIComponent(wa)).toContain(inviteUrl);
  });
});
