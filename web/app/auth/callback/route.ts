import { createClient } from "@/lib/supabase/server";
import { NextResponse, type NextRequest } from "next/server";
import { safeAuthRedirect } from "@/lib/auth/redirect";
import { createAdminClient } from "@/lib/supabase/admin";

export async function GET(request: NextRequest) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");
  const next = safeAuthRedirect(searchParams.get("next"));

  if (code) {
    const supabase = await createClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);

    if (!error) {
      const referralCode = request.cookies.get("jn_referral")?.value;
      if (referralCode && /^[0-9a-f]{8}$/.test(referralCode)) {
        const { data: { user } } = await supabase.auth.getUser();
        // Returning users cannot claim a new referral by following an invite.
        if (user && Date.now() - new Date(user.created_at).getTime() < 3600000) {
          const result = await createAdminClient().rpc("record_referral_signup", { p_code: referralCode, p_referee: user.id });
          if (result.error) return NextResponse.redirect(new URL("/auth/auth-error", origin));
        }
      }
      const response = NextResponse.redirect(new URL(next, origin));
      response.cookies.delete("jn_referral");
      // OAuth users always stay signed in — set the JS-readable companion cookie
      const secure = process.env.NODE_ENV === "production" ? "; Secure" : "";
      response.headers.append(
        "Set-Cookie",
        `sb_rm=1; Path=/; Max-Age=${30 * 24 * 60 * 60}; SameSite=Lax${secure}`
      );
      return response;
    }
  }

  return NextResponse.redirect(new URL("/auth/auth-error", origin));
}
