import { NextResponse, type NextRequest } from "next/server";

export function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  if (pathname.startsWith("/checkout") || pathname.startsWith("/api/checkout")) {
    const country = request.headers.get("x-vercel-ip-country");
    if (country && country !== "PK") {
      const lockOutUrl = request.nextUrl.clone();
      lockOutUrl.pathname = "/";
      lockOutUrl.searchParams.set("error", "geo-blocked");
      return NextResponse.redirect(lockOutUrl);
    }
  }

  const response = NextResponse.next();
  if (pathname !== "/checkout" || request.cookies.get("visitor-city")) {
    return response;
  }

  const city = request.headers.get("x-vercel-ip-city");
  if (city) {
    response.cookies.set("visitor-city", encodeURIComponent(city), {
      path: "/",
      maxAge: 60 * 60 * 24 * 30,
      secure: true,
      sameSite: "lax",
    });
  }

  return response;
}

/** Edge only on checkout (geo + one-time city cookie). Never on "/" or product pages: a Set-Cookie there stops CDN caching. */
export const config = {
  matcher: ["/checkout/:path*", "/api/checkout/:path*"],
};
