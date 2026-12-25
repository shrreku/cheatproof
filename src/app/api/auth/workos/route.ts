import { NextResponse } from "next/server";
import { authenticateWorkOSCode, getWorkOSStatus } from "@/lib/partners/workos";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const url = new URL(req.url);
  const code = url.searchParams.get("code");

  if (!code) {
    return NextResponse.json({
      ok: true,
      ...getWorkOSStatus(),
      note: "Public live arena requires zero login. Configure WORKOS_API_KEY and WORKOS_CLIENT_ID to enable optional org AuthKit sign-in.",
    });
  }

  try {
    const session = await authenticateWorkOSCode(code);
    const res = NextResponse.redirect(new URL("/?auth=workos", url.origin));
    res.cookies.set(
      "cheatproof_workos_user",
      JSON.stringify({
        id: session.user.id,
        firstName: session.user.firstName,
        lastName: session.user.lastName,
      }),
      {
        httpOnly: true,
        sameSite: "lax",
        path: "/",
        maxAge: 60 * 60 * 24,
      }
    );
    return res;
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return NextResponse.json({ ok: false, error: message }, { status: 400 });
  }
}
