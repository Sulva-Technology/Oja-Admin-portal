"use client";

import { FormEvent, useState } from "react";
import useSWR from "swr";
import { format } from "date-fns";
import { motion } from "motion/react";
import { Shield, Moon, Sun, Monitor, KeyRound, UserPlus } from "lucide-react";
import { useTheme } from "@/components/ThemeProvider";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import * as api from "@/lib/api";
import type { AdminTier } from "@/lib/api";
import { TIER_LABEL, useAuth } from "@/lib/auth";
import { errorMessage } from "@/lib/format";
import { ErrorBlock, LoadingBlock, PageHeader, Pager } from "@/components/State";

function Notice({ ok, children }: { ok?: boolean; children: React.ReactNode }) {
  return <p role={ok ? "status" : "alert"} className={`text-sm rounded-md p-2 ${ok ? "text-success bg-success/10" : "text-destructive bg-destructive/10"}`}>{children}</p>;
}

function TwoFactorCard() {
  const { me, reload } = useAuth();
  const [setup, setSetup] = useState<{ secret: string; qrCodeDataUrl: string } | null>(null);
  const [code, setCode] = useState("");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  async function run(fn: () => Promise<unknown>, success: string) {
    setBusy(true);
    setMsg(null);
    try {
      await fn();
      setMsg({ ok: true, text: success });
      setSetup(null);
      setCode("");
      await reload();
    } catch (e) {
      setMsg({ ok: false, text: errorMessage(e) });
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card className="shadow-sm border-border">
      <CardHeader>
        <CardTitle className="flex items-center gap-2"><Shield className="w-5 h-5 text-primary" /> Two-factor authentication</CardTitle>
        <CardDescription>Required for good security hygiene on any account that can move money.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className={`text-sm font-medium ${me?.twoFactorEnabled ? "text-success" : "text-amber-700 dark:text-warning"}`}>{me?.twoFactorEnabled ? "Enabled" : "Not enabled — turn this on"}</div>
        {!me?.twoFactorEnabled && !setup && (
          <Button disabled={busy} onClick={async () => { setBusy(true); setMsg(null); try { setSetup(await api.startTwoFactor()); } catch (e) { setMsg({ ok: false, text: errorMessage(e) }); } finally { setBusy(false); } }}>Set up authenticator app</Button>
        )}
        {setup && (
          <div className="space-y-3">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={setup.qrCodeDataUrl} alt="Scan with your authenticator app" className="w-44 h-44 border border-border rounded-md" />
            <p className="text-xs text-muted-foreground break-all">Can&apos;t scan? Enter this key manually: <code>{setup.secret}</code></p>
            <div className="flex gap-2">
              <Input inputMode="numeric" maxLength={6} placeholder="6-digit code" value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))} className="max-w-[160px]" />
              <Button disabled={busy || code.length !== 6} onClick={() => run(() => api.confirmTwoFactor(code), "Two-factor authentication is now enabled.")}>Confirm</Button>
            </div>
          </div>
        )}
        {me?.twoFactorEnabled && (
          <div className="flex gap-2">
            <Input inputMode="numeric" maxLength={6} placeholder="Current code" value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))} className="max-w-[160px]" />
            <Button variant="outline" disabled={busy || code.length !== 6} onClick={() => run(() => api.disableTwoFactor(code), "Two-factor authentication disabled.")}>Disable</Button>
          </div>
        )}
        {msg && <Notice ok={msg.ok}>{msg.text}</Notice>}
      </CardContent>
    </Card>
  );
}

function PasswordCard() {
  const { signOut } = useAuth();
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    try {
      await api.changePassword(current, next);
      setMsg({ ok: true, text: "Password changed. Signing you out of every device…" });
      setTimeout(() => void signOut(), 1500);
    } catch (err) {
      setMsg({ ok: false, text: errorMessage(err) });
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card className="shadow-sm border-border">
      <CardHeader><CardTitle className="flex items-center gap-2"><KeyRound className="w-5 h-5 text-primary" /> Change password</CardTitle><CardDescription>8–72 characters with at least one letter and one number.</CardDescription></CardHeader>
      <CardContent>
        <form onSubmit={submit} className="space-y-3">
          <Input type="password" autoComplete="current-password" placeholder="Current password" value={current} onChange={(e) => setCurrent(e.target.value)} required />
          <Input type="password" autoComplete="new-password" placeholder="New password" value={next} onChange={(e) => setNext(e.target.value)} required minLength={8} maxLength={72} />
          <Button type="submit" disabled={busy || !current || next.length < 8}>Update password</Button>
          {msg && <Notice ok={msg.ok}>{msg.text}</Notice>}
        </form>
      </CardContent>
    </Card>
  );
}

function CreateAdminCard() {
  const [f, setF] = useState({ email: "", name: "", password: "", tier: "support_agent" as AdminTier });
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    try {
      await api.createAdmin({ ...f, email: f.email.trim(), name: f.name.trim() });
      setMsg({ ok: true, text: `Created ${f.email}. Share the temporary password securely and ask them to enable 2FA.` });
      setF({ email: "", name: "", password: "", tier: "support_agent" });
    } catch (err) {
      setMsg({ ok: false, text: errorMessage(err) });
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card className="shadow-sm border-border">
      <CardHeader><CardTitle className="flex items-center gap-2"><UserPlus className="w-5 h-5 text-primary" /> Add an administrator</CardTitle><CardDescription>Super admins only. Pick the least privilege that gets the job done.</CardDescription></CardHeader>
      <CardContent>
        <form onSubmit={submit} className="grid gap-3 sm:grid-cols-2">
          <Input type="email" placeholder="Email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} required />
          <Input placeholder="Full name" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} required minLength={2} />
          <Input type="password" autoComplete="new-password" placeholder="Temporary password" value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} required minLength={8} />
          <select aria-label="Permission tier" className="h-10 rounded-md border border-input bg-background px-3 text-sm" value={f.tier} onChange={(e) => setF({ ...f, tier: e.target.value as AdminTier })}>
            {(Object.keys(TIER_LABEL) as AdminTier[]).map((t) => <option key={t} value={t}>{TIER_LABEL[t]}</option>)}
          </select>
          <div className="sm:col-span-2 space-y-2"><Button type="submit" disabled={busy}>Create administrator</Button>{msg && <Notice ok={msg.ok}>{msg.text}</Notice>}</div>
        </form>
      </CardContent>
    </Card>
  );
}

function AuditCard() {
  const [page, setPage] = useState(1);
  const { data, error, isLoading, mutate } = useSWR(["audit", page], () => api.getAuditLog(page), { keepPreviousData: true });
  return (
    <Card className="shadow-sm border-border">
      <CardHeader><CardTitle>Audit log</CardTitle><CardDescription>Every privileged action, who did it and when. Append-only.</CardDescription></CardHeader>
      <CardContent className="p-0">
        {isLoading ? <LoadingBlock /> : error || !data ? <ErrorBlock error={error} onRetry={() => mutate()} /> : (
          <>
            <Table>
              <TableHeader><TableRow><TableHead>When</TableHead><TableHead>Admin</TableHead><TableHead>Action</TableHead><TableHead>Target</TableHead><TableHead>Details</TableHead></TableRow></TableHeader>
              <TableBody>
                {data.items.map((l) => (
                  <TableRow key={l.id}>
                    <TableCell className="text-sm text-muted-foreground whitespace-nowrap">{format(new Date(l.createdAt), "MMM d, HH:mm:ss")}</TableCell>
                    <TableCell className="text-sm font-medium">{l.actor.name ?? l.actor.email}</TableCell>
                    <TableCell className="text-sm font-mono">{l.action}</TableCell>
                    <TableCell className="text-sm text-muted-foreground">{l.targetType} <span className="font-mono">{l.targetId.slice(0, 8)}</span></TableCell>
                    <TableCell className="text-xs text-muted-foreground max-w-[260px] truncate" title={l.metadata ? JSON.stringify(l.metadata) : ""}>{l.metadata ? JSON.stringify(l.metadata) : ""}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
            <Pager page={data.page} pageSize={data.pageSize} total={data.total} onPage={setPage} />
          </>
        )}
      </CardContent>
    </Card>
  );
}

export default function SettingsPage() {
  const { theme, setTheme } = useTheme();
  const { me, tier, can } = useAuth();

  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.2 }} className="space-y-6">
      <PageHeader title="Settings" />
      <div className="grid gap-6 md:grid-cols-2">
        <Card className="shadow-sm border-border">
          <CardHeader><CardTitle>Your account</CardTitle></CardHeader>
          <CardContent className="space-y-3 text-sm">
            <div><div className="text-muted-foreground">Email</div><div className="font-medium">{me?.email}</div></div>
            <div><div className="text-muted-foreground">Permission tier</div><span className="inline-flex rounded-md bg-primary/10 px-2.5 py-0.5 text-xs font-semibold text-[#027586] dark:text-primary mt-1">{tier ? TIER_LABEL[tier] : "Admin"}</span></div>
          </CardContent>
        </Card>
        <Card className="shadow-sm border-border">
          <CardHeader><CardTitle>Appearance</CardTitle></CardHeader>
          <CardContent className="flex flex-col sm:flex-row gap-3">
            {([["light", Sun, "Light"], ["dark", Moon, "Dark"], ["system", Monitor, "System"]] as const).map(([v, Icon, label]) => (
              <Button key={v} variant={theme === v ? "default" : "outline"} onClick={() => setTheme(v)} className="w-full justify-start"><Icon className="w-4 h-4 mr-2" /> {label}</Button>
            ))}
          </CardContent>
        </Card>
        <TwoFactorCard />
        <PasswordCard />
      </div>
      {can() && <CreateAdminCard />}
      {can() && <AuditCard />}
    </motion.div>
  );
}
