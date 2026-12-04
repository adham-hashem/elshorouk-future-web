import { NextResponse, type NextRequest } from "next/server";

/** Cheap gate: private areas need the session cookie (the API validates it on every request). */
export function middleware(request: NextRequest) {
  const signedIn = !!request.cookies.get("sf_session")?.value;
  const path = request.nextUrl.pathname;
  if (!signedIn) {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    url.search = "";
    url.searchParams.set("next", path);
    return NextResponse.redirect(url);
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/dashboard/:path*", "/portal/:path*"],
};
