"use client";

import { useState } from "react";
import useSWR from "swr";
import { format } from "date-fns";
import { motion } from "motion/react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import * as api from "@/lib/api";
import type { AdminDispute } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { errorMessage, naira, personName } from "@/lib/format";
import { Empty, ErrorBlock, LoadingBlock, PageHeader } from "@/components/State";

export default function DisputesPage() {
  const { can } = useAuth();
  const [status, setStatus] = useState("open");
  const { data, error, isLoading, mutate } = useSWR(["disputes", status], () => api.getDisputes(status), { refreshInterval: 30_000 });
  const [active, setActive] = useState<AdminDispute | null>(null);
  const [resolution, setResolution] = useState<"release" | "refund">("refund");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const canResolve = can("finance");

  async function submit() {
    if (!active) return;
    setBusy(true);
    setActionError(null);
    try {
      await api.resolveDispute(active.id, resolution, note.trim());
      await mutate();
      setActive(null);
      setNote("");
    } catch (e) {
      setActionError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.2 }} className="space-y-6">
      <PageHeader title="Disputes">
        <Tabs value={status} onValueChange={setStatus}>
          <TabsList><TabsTrigger value="open">Open</TabsTrigger><TabsTrigger value="resolved">Resolved</TabsTrigger></TabsList>
        </Tabs>
      </PageHeader>

      {isLoading ? <LoadingBlock /> : error || !data ? <ErrorBlock error={error} onRetry={() => mutate()} /> : data.length === 0 ? <Empty>No {status} disputes.</Empty> : (
        <div className="grid gap-4 lg:grid-cols-2">
          {data.map((d) => (
            <Card key={d.id} className="shadow-sm border-border">
              <CardContent className="p-5 space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="font-semibold">{d.booking.service?.name ?? "Job"} · {naira(d.booking.price)}</div>
                    <div className="text-xs text-muted-foreground">Opened {format(new Date(d.createdAt), "MMM d, yyyy HH:mm")} by {personName(d.openedBy)} ({d.openedBy.role})</div>
                  </div>
                  <Badge variant={d.status === "open" ? "warning" : "success"}>{d.status === "open" ? "Open" : `Resolved: ${d.resolution === "release" ? "paid worker" : "refunded buyer"}`}</Badge>
                </div>
                <div className="text-sm"><span className="text-muted-foreground">Buyer:</span> {personName(d.booking.buyer)} · <span className="text-muted-foreground">Worker:</span> {personName(d.booking.worker)}</div>
                <blockquote className="border-l-2 border-border pl-3 text-sm text-foreground whitespace-pre-wrap">{d.reason}</blockquote>
                <div className="text-xs text-muted-foreground">Escrow: {d.booking.escrowStatus} · Booking: {d.booking.status}</div>
                {d.resolutionNote && <div className="text-sm bg-muted/40 rounded-md p-2"><span className="font-medium">Ruling:</span> {d.resolutionNote}</div>}
                {d.status === "open" && (canResolve
                  ? <Button size="sm" onClick={() => { setActive(d); setActionError(null); setResolution("refund"); }}>Review and rule</Button>
                  : <p className="text-xs text-muted-foreground">Only Finance or Super Admin can rule on disputes because it moves money.</p>)}
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <Dialog open={!!active} onOpenChange={(o) => !o && setActive(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Rule on dispute</DialogTitle>
            <DialogDescription>This moves {active ? naira(active.booking.price) : ""} and cannot be undone. The money movement is exactly-once and fully audited.</DialogDescription>
          </DialogHeader>
          <fieldset className="space-y-2">
            <legend className="text-sm font-medium mb-1">Outcome</legend>
            {([["refund", "Refund the buyer", `${active ? personName(active.booking.buyer) : "Buyer"} gets the full amount back`], ["release", "Pay the worker", `${active ? personName(active.booking.worker) : "Worker"} is paid, minus platform commission`]] as const).map(([v, label, hint]) => (
              <label key={v} className={`flex items-start gap-3 rounded-md border p-3 cursor-pointer ${resolution === v ? "border-primary bg-primary/5" : "border-border"}`}>
                <input type="radio" name="resolution" className="mt-1" checked={resolution === v} onChange={() => setResolution(v)} />
                <span><span className="block text-sm font-medium">{label}</span><span className="block text-xs text-muted-foreground">{hint}</span></span>
              </label>
            ))}
          </fieldset>
          <label className="block text-sm font-medium">
            Ruling note (shown to both parties)
            <textarea className="mt-1 w-full rounded-md border border-input bg-background p-2 text-sm min-h-[80px]" value={note} onChange={(e) => setNote(e.target.value)} maxLength={1000} />
          </label>
          {actionError && <p role="alert" className="text-sm text-destructive">{actionError}</p>}
          <DialogFooter>
            <DialogClose asChild><Button variant="outline">Cancel</Button></DialogClose>
            <Button disabled={busy || !note.trim()} variant={resolution === "refund" ? "destructive" : "default"} onClick={submit}>{resolution === "refund" ? "Refund buyer" : "Pay worker"}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </motion.div>
  );
}
