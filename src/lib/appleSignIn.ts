import { registerPlugin } from "@capacitor/core";
import { supabase } from "@/integrations/supabase/client";
import { isIosApp } from "./nativeApp";

/*
 * Sign in with Apple. In a browser it is the normal Supabase redirect flow. Inside the iOS app it uses
 * Apple's own sheet (AppleSignInPlugin in ios/App/App/MainViewController.swift) and signs in with the
 * identity token: the web flow inside the app's web view failed in App Review (guideline 2.1, Dec 2026).
 * The server needs the bundle id com.ezyourlife.app in its Apple provider "Client IDs". See docs/ios-app.md.
 */

interface AppleSignInPlugin {
  signIn(opts: { nonce: string }): Promise<{ identityToken: string; fullName?: string; email?: string }>;
}
const AppleSignIn = registerPlugin<AppleSignInPlugin>("AppleSignIn");

type Result = { error: Error | null; cancelled?: boolean };

function randomNonce(): string {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

async function signInInApp(): Promise<Result> {
  const nonce = randomNonce();
  let res: { identityToken: string; fullName?: string };
  try {
    res = await AppleSignIn.signIn({ nonce });
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    if (/cancel/i.test(msg)) return { error: null, cancelled: true };
    return { error: new Error(msg || "Sign in with Apple failed. Please try again.") };
  }
  const { error } = await supabase.auth.signInWithIdToken({ provider: "apple", token: res.identityToken, nonce });
  if (error) return { error };
  // Apple gives the name only the first time someone signs in, and only to the native sheet: keep it.
  if (res.fullName) {
    await supabase.auth.updateUser({ data: { full_name: res.fullName, name: res.fullName } }).catch(() => undefined);
  }
  return { error: null };
}

/** Starts Sign in with Apple; in a browser this leaves the page and comes back to `redirectTo`. */
export async function appleSignIn(redirectTo: string): Promise<Result> {
  if (isIosApp()) return signInInApp();
  const { error } = await supabase.auth.signInWithOAuth({ provider: "apple", options: { redirectTo } });
  return { error: error ?? null };
}
