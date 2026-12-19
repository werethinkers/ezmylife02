import { useEffect } from "react";

/** Where Dropbox and Microsoft send the sign-in popup back. Hands the code to the page that opened it, then closes. */
export default function ConnectCallback() {
  useEffect(() => {
    const p = new URLSearchParams(window.location.search);
    try {
      window.opener?.postMessage({ type: "ez-connect", code: p.get("code"), state: p.get("state"), error: p.get("error") }, window.location.origin);
    } catch { /* opener gone */ }
    const t = setTimeout(() => window.close(), 400);
    return () => clearTimeout(t);
  }, []);
  return <p className="p-6 text-sm text-muted-foreground">Connected. You can close this window.</p>;
}
