export interface InviteShareParams {
  toEmail?: string | null;
  inviterName: string;
  inviteCode: string;
  inviteUrl: string;
}

export function buildInviteUrl(origin: string, inviteCode: string): string {
  const cleanOrigin = origin.replace(/\/+$/, "");
  const cleanCode = inviteCode.trim().toUpperCase();
  return `${cleanOrigin}/ayarlar?davet=${encodeURIComponent(cleanCode)}`;
}

export function buildInviteMessage({
  inviterName,
  inviteCode,
  inviteUrl,
}: Omit<InviteShareParams, "toEmail">): { subject: string; body: string } {
  const sender = inviterName.trim() || "Aile üyeniz";
  const cleanCode = inviteCode.trim().toUpperCase();

  const subject = `Kasa Finans - ${sender} sizi Ortak Aile Kasasına davet ediyor`;
  const body = [
    "Merhaba,",
    "",
    `${sender}, Kasa Finans üzerinden Ortak Aile Kasasını sizinle paylaşmak istiyor.`,
    "",
    `Davet Kodunuz: ${cleanCode}`,
    `Doğrudan Katılım Bağlantısı: ${inviteUrl}`,
    "",
    "Katılmak için bağlantıya tıklayıp Google veya e-posta hesabınızla giriş yaptıktan sonra \"Katıl\" butonuna basmanız yeterlidir (kod otomatik doldurulur).",
  ].join("\n");

  return { subject, body };
}

export function buildGmailComposeUrl(params: InviteShareParams): string {
  const { subject, body } = buildInviteMessage(params);
  const query = new URLSearchParams({
    view: "cm",
    fs: "1",
    su: subject,
    body,
  });
  const to = params.toEmail?.trim();
  if (to) {
    query.set("to", to);
  }
  return `https://mail.google.com/mail/?${query.toString()}`;
}

export function buildMailtoUrl(params: InviteShareParams): string {
  const { subject, body } = buildInviteMessage(params);
  const to = params.toEmail?.trim() ?? "";
  const query = new URLSearchParams({
    subject,
    body,
  });
  return `mailto:${encodeURIComponent(to)}?${query.toString()}`;
}

export function buildWhatsAppShareUrl(
  params: Omit<InviteShareParams, "toEmail">,
): string {
  const { body } = buildInviteMessage(params);
  return `https://wa.me/?text=${encodeURIComponent(body)}`;
}
