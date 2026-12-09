"use client";

import { useState } from "react";
import useSWR from "swr";
import { format } from "date-fns";
import { Download, RotateCw } from "lucide-react";
import { motion } from "motion/react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import * as api from "@/lib/api";
import type { AdminTransaction } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { errorMessage, naira, personName } from "@/lib/format";
import { Empty, ErrorBlock, LoadingBlock, PageHeader, Pager } from "@/components/State";

const TYPES = [["", "All"], ["charge", "Charges"], ["payout", "Payouts"], ["refund", "Refunds"]] as const;
const STATUSES = [["", "Any status"], ["failed", "Failed"], ["pending", "Pending"], ["success", "Succeeded"]] as const;

function StatusBadge({ t }: { t: AdminTransaction }) {
  if (t.status === "failed") return <Badge variant="destructive">Failed</Badge>;
  if (t.status === "success") return <Badge variant="success">Succeeded</Badge>;
  return <Badge variant="warning">{t.type === "payout" ? t.payoutStatus.replace("_", " ") : "Pending"}</Badge>;
}

export default function TransactionsPage() {
  const { can } = useAuth();
  const [type, setType] = useState("");
  const [status, setStatus] = useState("");
  const [page, setPage] = useState(1);
  const { data, error, isLoading, mutate } = useSWR(can("finance") ? ["tx", type, status, page] : null, () => api.getTransactions({ type: type || undefined, status: status || undefined, page, limit: 25 }), { keepPreviousData: true, refreshInterval: 30_000 });
  const [busyId, setBusyId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  if (!can("finance")) return <ErrorBlock error={Object.assign(new Error(), { status: 403 })} />;

  async function retry(id: string) {
    setBusyId(id);
    setActionError(null);
    try {
      await api.retryTransaction(id);
      await mutate();
    } catch (e) {
      setActionError(errorMessage(e));
    } finally {
      setBusyId(null);
    }
  }

  function exportCsv() {
    if (!data) return;
    const esc = (v: unknown) => `"${String(v ?? "").replace(/"/g, '""')}"`;
    const rows = [["Reference", "Type", "Service", "Buyer", "Worker", "Amount", "Commission", "Status", "Payout status", "Gateway ref", "Created"], ...data.items.map((t) => [t.reference, t.type, t.booking.service?.name, personName(t.booking.buyer), personName(t.booking.worker), t.amount, t.commission, t.status, t.payoutStatus, t.gatewayRef, t.createdAt])];
    const blob = new Blob([rows.map((r) => r.map(esc).join(",")).join("\n")], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `oja-transactions-${format(new Date(), "yyyy-MM-dd")}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.2 }} className="space-y-6">
      <PageHeader title="Transactions">
        <Button variant="outline" size="sm" onClick={exportCsv} disabled={!data?.items.length}><Download className="w-4 h-4 mr-2" /> Export this page</Button>
      </PageHeader>

      <div className="bg-card border border-border rounded-lg shadow-sm">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 p-4 border-b border-border">
          <Tabs value={type} onValueChange={(v) => { setType(v); setPage(1); }}>
            <TabsList>{TYPES.map(([v, l]) => <TabsTrigger key={v} value={v}>{l}</TabsTrigger>)}</TabsList>
          </Tabs>
          <select aria-label="Filter by status" className="h-9 rounded-md border border-input bg-background px-3 text-sm" value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }}>
            {STATUSES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
        </div>

        {actionError && <p role="alert" className="text-sm text-destructive px-4 pt-3">{actionError}</p>}
        {isLoading ? <LoadingBlock /> : error || !data ? <ErrorBlock error={error} onRetry={() => mutate()} /> : (
          <>
            <Table>
              <TableHeader>
                <TableRow><TableHead>Date</TableHead><TableHead>Type</TableHead><TableHead>Job</TableHead><TableHead>Buyer → Worker</TableHead><TableHead className="text-right">Amount</TableHead><TableHead className="text-right">Commission</TableHead><TableHead>Status</TableHead><TableHead /></TableRow>
              </TableHeader>
              <TableBody>
                {data.items.length === 0 ? <TableRow><TableCell colSpan={8}><Empty>No transactions match.</Empty></TableCell></TableRow> : data.items.map((t) => (
                  <TableRow key={t.id}>
                    <TableCell className="text-muted-foreground whitespace-nowrap">{format(new Date(t.createdAt), "MMM d, HH:mm")}</TableCell>
                    <TableCell className="capitalize">{t.type}</TableCell>
                    <TableCell>{t.booking.service?.name ?? "—"}<div className="text-xs text-muted-foreground font-mono" title={t.reference}>{t.reference.slice(0, 18)}…</div></TableCell>
                    <TableCell className="text-sm">{personName(t.booking.buyer)} → {personName(t.booking.worker)}</TableCell>
                    <TableCell className="text-right font-medium">{naira(t.amount)}</TableCell>
                    <TableCell className="text-right text-muted-foreground">{t.commission ? naira(t.commission) : "—"}</TableCell>
                    <TableCell>
                      <StatusBadge t={t} />
                      {t.failureReason && <div className="text-xs text-destructive mt-1 max-w-[220px]">{t.failureReason}</div>}
                    </TableCell>
                    <TableCell className="text-right">
                      {t.status === "failed" && (t.type === "payout" || t.type === "refund") && (
                        <Button size="sm" variant="outline" disabled={busyId === t.id} onClick={() => retry(t.id)}><RotateCw className="w-3.5 h-3.5 mr-1" /> Retry</Button>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
            <Pager page={data.page} pageSize={data.pageSize} total={data.total} onPage={setPage} />
          </>
        )}
      </div>
    </motion.div>
  );
}
