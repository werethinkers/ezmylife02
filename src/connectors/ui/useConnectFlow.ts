import { useCallback, useState } from "react";
import { toast } from "sonner";
import { useAuth } from "@/contexts/AuthContext";
import { connectorById } from "../catalog";
import { googleToken, ConnectorError } from "../google";
import { getGooglePhotosToken } from "@/lib/googlePhotos";
import { connectServer, disconnectServer } from "../providers";
import { pkceToken } from "../pkce";
import { forgetBrowser, forgetGoogle, markGoogleUsed } from "../useConnectors";

const env = (k: string) => String((import.meta.env as Record<string, string | undefined>)[k] ?? "").trim();

/** Connect / disconnect any connector, with the right sign-in for its kind. */
export function useConnectFlow(onChange?: () => void) {
  const { user } = useAuth();
  const [busy, setBusy] = useState<string | null>(null);
  const hint = user?.email ?? undefined;

  const connect = useCallback(async (id: string, extra?: Record<string, string>) => {
    const c = connectorById(id);
    if (!c) return false;
    setBusy(id);
    try {
      if (c.auth === "google") {
        if (id === "google-photos") await getGooglePhotosToken(hint);
        else await googleToken(id === "google-drive" ? "drive" : id === "gmail" ? "gmail" : id === "google-calendar" ? "calendar" : "contacts", hint);
        markGoogleUsed(id, hint);
      } else if (c.auth === "pkce") {
        if (id === "dropbox") await pkceToken({ id, authorizeUrl: "https://www.dropbox.com/oauth2/authorize", tokenUrl: "https://api.dropboxapi.com/oauth2/token", clientId: env("VITE_DROPBOX_APP_KEY"), scope: "files.content.write files.content.read account_info.read", extraAuth: { token_access_type: "offline" } });
        else await pkceToken({ id, authorizeUrl: "https://login.microsoftonline.com/common/oauth2/v2.0/authorize", tokenUrl: "https://login.microsoftonline.com/common/oauth2/v2.0/token", clientId: env("VITE_MICROSOFT_CLIENT_ID"), scope: "offline_access Files.ReadWrite User.Read" });
        window.dispatchEvent(new Event("ez-connectors"));
      } else if (c.auth === "server") {
        if (!user) { toast.error("Sign in to Ezyourlife first, then connect your apps."); return false; }
        await connectServer(id, extra);
      }
      toast.success(`${c.name} is connected`);
      onChange?.();
      return true;
    } catch (e) {
      if (!(e instanceof ConnectorError && e.code === "cancelled")) toast.error(e instanceof Error ? e.message : "Couldn't connect.");
      return false;
    } finally {
      setBusy(null);
    }
  }, [hint, onChange, user]);

  const disconnect = useCallback(async (id: string) => {
    const c = connectorById(id);
    if (!c) return;
    setBusy(id);
    try {
      if (c.auth === "google") forgetGoogle(id);
      else if (c.auth === "pkce") forgetBrowser(id);
      else if (c.auth === "server") await disconnectServer(id);
      toast.success(`${c.name} is disconnected`);
      onChange?.();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Couldn't disconnect.");
    } finally {
      setBusy(null);
    }
  }, [onChange]);

  return { connect, disconnect, busy, hint };
}
