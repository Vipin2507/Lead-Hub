import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { readLiveSession } from "@/lib/auth/session";

export default auth(async (request) => {
  const path = request.nextUrl.pathname;
  if (path.startsWith("/api/auth") || path === "/api/health") {
    return NextResponse.next();
  }

  const sessionId = request.auth?.user?.sessionId;
  const user = sessionId ? await readLiveSession(sessionId) : null;

  if (!user) {
    if (path === "/login") {
      return NextResponse.next();
    }
    if (path.startsWith("/api/")) {
      return NextResponse.json(
        { error: { code: "unauthenticated", message: "Sign in to continue." } },
        { status: 401 },
      );
    }
    const login = new URL("/login", request.nextUrl);
    login.searchParams.set("next", path);
    return NextResponse.redirect(login);
  }

  if (path === "/login") {
    return NextResponse.redirect(new URL(user.mustChangePassword ? "/change-password" : "/", request.nextUrl));
  }

  if (user.mustChangePassword && path !== "/change-password" && path !== "/api/account/password") {
    if (path.startsWith("/api/")) {
      return NextResponse.json(
        {
          error: {
            code: "password_change_required",
            message: "Change your temporary password first.",
          },
        },
        { status: 403 },
      );
    }
    return NextResponse.redirect(new URL("/change-password", request.nextUrl));
  }

  if (!user.mustChangePassword && path === "/change-password") {
    return NextResponse.redirect(new URL("/", request.nextUrl));
  }

  return NextResponse.next();
});

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|brand/|icon.png).*)"],
};
