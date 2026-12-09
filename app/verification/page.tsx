"use client";

import { useEffect, useState } from "react";
import useSWR from "swr";
import { format } from "date-fns";
import { FileText, Check, X } from "lucide-react";
import { motion } from "motion/react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent } from "@/components/ui/card";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import * as api from "@/lib/api";
import type { Verification } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { errorMessage } from "@/lib/format";
import { Empty, ErrorBlock, LoadingBlock, PageHeader } from "@/components/State";

export default function VerificationPage() {
  const { can } = useAuth();
  const [status, setStatus] = useState("pending");
  const { data, error, isLoading, mutate } = useSWR(["verifications", status], () => api.getVerifications(status), { refreshInterval: 30_000 });

  const [viewing, setViewing] = useState<Verification | null>(null);
  const [rejecting, setRejecting] = useState<Verification | null>(null);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const canReview = can("moderator", "support_agent");

  async function review(v: Verification, decision: "approved" | "rejected", why?: string) {
    setBusy(true);
    setActionError(null);
    try {
      await api.reviewVerification(v.workerId, decision, why);
      await mutate();
      setRejecting(null);
      setViewing(null);
      setReason("");
    } catch (e) {
      setActionError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.2 }} className="space-y-6">
      <PageHeader title="Verification queue">
        <Tabs value={status} onValueChange={setStatus}>
          <TabsList>
            <TabsTrigger value="pending">Pending</TabsTrigger>
            <TabsTrigger value="approved">Approved</TabsTrigger>
            <TabsTrigger value="rejected">Rejected</TabsTrigger>
          </TabsList>
        </Tabs>
      </PageHeader>

      {isLoading ? <LoadingBlock /> : error || !data ? <ErrorBlock error={error} onRetry={() => mutate()} /> : data.length === 0 ? (
        <Empty>Nothing {status} right now.</Empty>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {data.map((v) => (
            <Card key={v.id} className="shadow-sm border-border">
              <CardContent className="p-5 space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="font-semibold text-foreground">{v.workerName}</div>
                    <div className="text-xs text-muted-foreground">{v.email}{v.phone ? ` · ${v.phone}` : ""}</div>
                  </div>
                  <Badge variant={v.status === "approved" ? "success" : v.status === "rejected" ? "destructive" : "warning"}>{v.status}</Badge>
                </div>
                <div className="text-sm text-muted-foreground space-y-1">
                  {v.categories.length > 0 && <div><span className="font-medium text-foreground">Services:</span> {v.categories.join(", ")}</div>}
                  {v.location && <div><span className="font-medium text-foreground">Location:</span> {v.location}</div>}
                  {v.submittedDate && <div><span className="font-medium text-foreground">Submitted:</span> {format(new Date(v.submittedDate), "MMM d, yyyy HH:mm")}</div>}
                  {v.rejectionReason && <div className="text-destructive">Rejected: {v.rejectionReason}</div>}
                </div>
                <div className="flex gap-2 pt-1">
                  <Button variant="outline" size="sm" disabled={!v.hasDocument} onClick={() => setViewing(v)}><FileText className="w-4 h-4 mr-1" /> {v.hasDocument ? "View document" : "No document"}</Button>
                  {canReview && v.status === "pending" && v.hasDocument && (
                    <>
                      <Button size="sm" disabled={busy} onClick={() => review(v, "approved")}><Check className="w-4 h-4 mr-1" /> Approve</Button>
                      <Button size="sm" variant="destructive" disabled={busy} onClick={() => { setRejecting(v); setActionError(null); }}><X className="w-4 h-4 mr-1" /> Reject</Button>
                    </>
                  )}
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
      {actionError && !rejecting && <p role="alert" className="text-sm text-destructive">{actionError}</p>}

      <Dialog open={!!viewing} onOpenChange={(o) => !o && setViewing(null)}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>{viewing?.workerName} — identity document</DialogTitle>
            <DialogDescription>Viewing is recorded in the audit log. Do not download or share this document.</DialogDescription>
          </DialogHeader>
          {viewing && <DocumentViewer key={viewing.workerId} workerId={viewing.workerId} />}
        </DialogContent>
      </Dialog>

      <Dialog open={!!rejecting} onOpenChange={(o) => { if (!o) { setRejecting(null); setReason(""); } }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Reject {rejecting?.workerName}</DialogTitle>
            <DialogDescription>The worker is emailed this reason and can upload a new document.</DialogDescription>
          </DialogHeader>
          <label className="block text-sm font-medium">
            Reason
            <Input className="mt-1" value={reason} onChange={(e) => setReason(e.target.value)} maxLength={500} autoFocus placeholder="e.g. Document is blurry or expired" />
          </label>
          {actionError && <p role="alert" className="text-sm text-destructive">{actionError}</p>}
          <DialogFooter>
            <DialogClose asChild><Button variant="outline">Cancel</Button></DialogClose>
            <Button variant="destructive" disabled={busy || !reason.trim()} onClick={() => rejecting && review(rejecting, "rejected", reason.trim())}>Reject worker</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </motion.div>
  );
}

function DocumentViewer({ workerId }: { workerId: string }) {
  const [doc, setDoc] = useState<{ url: string; type: string } | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    let url: string | null = null;
    api.getVerificationDocument(workerId)
      .then((d) => { if (cancelled) URL.revokeObjectURL(d.url); else { url = d.url; setDoc(d); } })
      .catch((e) => { if (!cancelled) setError(errorMessage(e)); });
    return () => { cancelled = true; if (url) URL.revokeObjectURL(url); };
  }, [workerId]);

  return (
    <div className="min-h-[300px] max-h-[65vh] overflow-auto flex items-center justify-center bg-muted/30 rounded-md">
      {error ? <p role="alert" className="text-sm text-destructive p-4">{error}</p>
        : !doc ? <LoadingBlock label="Fetching document…" />
        : doc.type === "application/pdf" ? <a href={doc.url} target="_blank" rel="noopener noreferrer" className="text-primary underline p-6">Open the PDF in a new tab</a>
        // eslint-disable-next-line @next/next/no-img-element -- a blob: URL of an uploaded file; next/image cannot optimise it
        : <img src={doc.url} alt="Uploaded identity document" className="max-w-full" />}
    </div>
  );
}
