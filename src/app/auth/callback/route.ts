import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";

const REDIRECT_COOKIE = "kasa_post_auth_redirect";

export async function GET(request: NextRequest) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");
  let cookieRedirect = "";
  const rawCookie = request.cookies.get(REDIRECT_COOKIE)?.value;
  if (rawCookie) {
    try {
      cookieRedirect = decodeURIComponent(rawCookie);
    } catch {
      cookieRedirect = "";
    }
  }
  const next = searchParams.get("next") || cookieRedirect || "/";
  const safeNext = next.startsWith("/") && !next.startsWith("//") ? next : "/";

  if (code) {
    const supabase = await createClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) {
      const response = NextResponse.redirect(`${origin}${safeNext}`);
      if (rawCookie) {
        response.cookies.set(REDIRECT_COOKIE, "", { path: "/", maxAge: 0 });
      }
      return response;
    }
  }

  return NextResponse.redirect(`${origin}/giris?error=oauth_failed`);
}
