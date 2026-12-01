const CLIENT_UAT_COOKIE = "__client_uat";

export function shouldReloadForSessionCookie({
  change,
  isSignedIn,
  syncHostname,
}: {
  change: chrome.cookies.CookieChangeInfo;
  isSignedIn: boolean | undefined;
  syncHostname: string;
}): boolean {
  const { cookie, removed, cause } = change;
  if (cookie.name !== CLIENT_UAT_COOKIE) return false;
  if (removed && cause === "overwrite") return false;
  if (isSignedIn === undefined) return false;

  const domain = cookie.domain.replace(/^\./, "");
  if (syncHostname !== domain && !syncHostname.endsWith(`.${domain}`))
    return false;

  const cookieSaysSignedIn =
    !removed && cookie.value !== "" && cookie.value !== "0";
  return cookieSaysSignedIn !== isSignedIn;
}
