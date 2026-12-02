function isTestHost(hostname: string): boolean {
  return (
    hostname === "cf-test.prophetchrome.com" ||
    hostname.endsWith(".workers.dev")
  );
}

const REDIRECT_SECURITY_HEADERS = [
  ["X-Content-Type-Options", "nosniff"],
  ["X-Frame-Options", "SAMEORIGIN"],
] as const;

export function withEdgeHeaders({
  request,
  response,
}: {
  request: Request;
  response: Response;
}): Response {
  const additions: Array<readonly [string, string]> = [];
  if (isTestHost(new URL(request.url).hostname))
    additions.push(["X-Robots-Tag", "noindex, nofollow"]);
  if (response.status >= 300 && response.status < 400) {
    additions.push(
      ...REDIRECT_SECURITY_HEADERS.filter(
        ([name]) => !response.headers.has(name),
      ),
    );
  }
  if (additions.length === 0) return response;

  let target = response;
  // oxlint-disable-next-line local/no-comments -- Response.redirect() and static files have immutable headers
  // Static files and Response.redirect() have immutable headers. https://developer.mozilla.org/en-US/docs/Web/API/Response/redirect_static
  try {
    additions.forEach(([name, value]) => target.headers.set(name, value));
  } catch {
    target = new Response(response.body, response);
    additions.forEach(([name, value]) => target.headers.set(name, value));
  }
  return target;
}
