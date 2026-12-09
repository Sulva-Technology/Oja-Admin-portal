"use client";

import { FormEvent, useState } from "react";
import { Loader2, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useAuth } from "@/lib/auth";
import { ApiError } from "@/lib/api";

export function LoginScreen() {
  const { signIn } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [needsCode, setNeedsCode] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await signIn(email.trim(), password, needsCode ? code.trim() : undefined);
    } catch (err) {
      if (err instanceof ApiError && err.code === "2FA_REQUIRED") {
        setNeedsCode(true);
      } else if (err instanceof ApiError && err.code === "2FA_INVALID") {
        setError("That code is not valid. Check your authenticator app and try again.");
      } else if (err instanceof ApiError && err.status === 429) {
        setError("Too many attempts. Please wait a minute and try again.");
      } else {
        setError(err instanceof Error ? err.message : "Unable to sign in");
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-[#0B3D3E] p-4">
      <form onSubmit={onSubmit} className="w-full max-w-sm bg-card text-card-foreground rounded-xl shadow-xl border border-border p-8 space-y-5">
        <div className="flex flex-col items-center text-center space-y-2">
          <div className="w-12 h-12 rounded-full bg-primary/10 flex items-center justify-center">
            <ShieldCheck className="w-6 h-6 text-primary" />
          </div>
          <h1 className="text-2xl font-bold tracking-tight">Oja Admin</h1>
          <p className="text-sm text-muted-foreground">Authorised staff only. All activity is logged.</p>
        </div>

        <div className="space-y-3">
          <label className="block text-sm font-medium">
            Email
            <Input type="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} disabled={busy || needsCode} className="mt-1" />
          </label>
          <label className="block text-sm font-medium">
            Password
            <Input type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} disabled={busy || needsCode} className="mt-1" />
          </label>
          {needsCode && (
            <label className="block text-sm font-medium">
              Authenticator code
              <Input inputMode="numeric" autoComplete="one-time-code" pattern="\d{6}" maxLength={6} required autoFocus value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))} disabled={busy} className="mt-1 tracking-widest text-center text-lg" placeholder="000000" />
            </label>
          )}
        </div>

        {error && <p role="alert" className="text-sm text-destructive bg-destructive/10 rounded-md p-2">{error}</p>}

        <Button type="submit" className="w-full" disabled={busy}>
          {busy && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
          {needsCode ? "Verify and sign in" : "Sign in"}
        </Button>
        {needsCode && (
          <button type="button" className="w-full text-xs text-muted-foreground hover:underline" onClick={() => { setNeedsCode(false); setCode(""); setError(null); }}>
            Use a different account
          </button>
        )}
      </form>
    </div>
  );
}
