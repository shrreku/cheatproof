import { NextResponse } from "next/server";
import {
  WORKOS_COOKIE_NAME,
  authenticateWorkOSCode,
  getWorkOSStatus,
  readWorkOSActorFromRequest,
  signWorkOSSessionCookie,
} from "@/lib/partners/workos";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const IS_PROD = process.env.NODE_ENV === "production";

export async function GET(req: Request) {
  const url = new URL(req.url);
  const action = url.searchParams.get("action");
  const code = url.searchParams.get("code");

  if (action === "logout") {
    const res =
      url.searchParams.get("format") === "json"
        ? NextResponse.json({
            ok: true,
            loggedOut: true,
            ...getWorkOSStatus(null),
          })
        : NextResponse.redirect(new URL("/?auth=logout", url.origin));
    res.cookies.set(WORKOS_COOKIE_NAME, "", {
      httpOnly: true,
      sameSite: "lax",
      secure: IS_PROD,
      path: "/",
      maxAge: 0,
    });
    return res;
  }

  if (!code) {
    const actor = readWorkOSActorFromRequest(req);
    return NextResponse.json({
      ok: true,
      ...getWorkOSStatus(actor),
      note: "Public live arena requires zero login. Configure WORKOS_API_KEY and WORKOS_CLIENT_ID to enable optional org AuthKit sign-in.",
    });
  }

  try {
    const session = await authenticateWorkOSCode(code);
    const res = NextResponse.redirect(new URL("/?auth=workos", url.origin));
    res.cookies.set(
      WORKOS_COOKIE_NAME,
      signWorkOSSessionCookie({
        id: session.user.id,
        firstName: session.user.firstName,
        lastName: session.user.lastName,
        email: session.user.email,
      }),
      {
        httpOnly: true,
        sameSite: "lax",
        secure: IS_PROD,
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
