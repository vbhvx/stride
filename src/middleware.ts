import { NextResponse, type NextRequest } from "next/server";

// Pages that need a signed-in user. The real checks (session row, active user, onboarding) run in the layouts,
// which can reach the database; the edge only does the cheap cookie test so logged-out visitors bounce early.
const PROTECTED = [
  "/dashboard", "/goals", "/evidence", "/coaching", "/reviews", "/development-plans", "/career-growth",
  "/role-frameworks", "/governance", "/privacy", "/settings", "/onboarding", "/notifications", "/messages",
  "/profile", "/billing", "/security", "/help", "/team",
];

const isProtected = (path: string) => PROTECTED.some((p) => path === p || path.startsWith(`${p}/`));

export function middleware(req: NextRequest) {
  const { pathname, search } = req.nextUrl;

  // CSRF defence in depth on top of SameSite=Lax cookies: a state-changing API call from another origin is refused.
  if (pathname.startsWith("/api/") && !["GET", "HEAD", "OPTIONS"].includes(req.method)) {
    const origin = req.headers.get("origin");
    const usesBearer = req.headers.get("authorization")?.startsWith("Bearer ");
    let crossSite = false;
    try {
      crossSite = !!origin && new URL(origin).host !== req.headers.get("host");
    } catch {
      crossSite = true;
    }
    if (crossSite && !usesBearer) {
      return NextResponse.json({ success: false, error: { code: "CSRF", message: "Cross-site request refused" } }, { status: 403 });
    }
    return withPath(req);
  }

  if (isProtected(pathname) && !req.cookies.get("stride_session")) {
    const url = req.nextUrl.clone();
    url.pathname = "/login";
    url.search = `?next=${encodeURIComponent(pathname + search)}`;
    return NextResponse.redirect(url);
  }

  return withPath(req);
}

/** Layouts read the requested path from this header (to build the login `next` link). */
function withPath(req: NextRequest) {
  const headers = new Headers(req.headers);
  headers.set("x-pathname", req.nextUrl.pathname + req.nextUrl.search);
  return NextResponse.next({ request: { headers } });
}

// Everything except Next internals and files with an extension (static assets, the landing HTML, icons).
export const config = {
  matcher: ["/((?!_next/static|_next/image|.*\\..*).*)"],
};
