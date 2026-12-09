"use client";

import { useState } from "react";
import useSWR from "swr";
import { format } from "date-fns";
import { motion } from "motion/react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import * as api from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { errorMessage, personName } from "@/lib/format";
import { Empty, ErrorBlock, LoadingBlock, PageHeader } from "@/components/State";

export default function ReportsPage() {
  const { can } = useAuth();
  const [status, setStatus] = useState("pending");
  const { data, error, isLoading, mutate } = useSWR(["reports", status], () => api.getReports(status), { refreshInterval: 30_000 });
  const [busyId, setBusyId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const canAct = can("moderator", "support_agent");

  async function act(fn: () => Promise<unknown>, id: string) {
    setBusyId(id);
    setActionError(null);
    try {
      await fn();
      await mutate();
    } catch (e) {
      setActionError(errorMessage(e));
    } finally {
      setBusyId(null);
    }
  }

  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.2 }} className="space-y-6">
      <PageHeader title="Reports">
        <Tabs value={status} onValueChange={setStatus}>
          <TabsList><TabsTrigger value="pending">Pending</TabsTrigger><TabsTrigger value="reviewed">Reviewed</TabsTrigger><TabsTrigger value="dismissed">Dismissed</TabsTrigger></TabsList>
        </Tabs>
      </PageHeader>
      {actionError && <p role="alert" className="text-sm text-destructive">{actionError}</p>}

      {isLoading ? <LoadingBlock /> : error || !data ? <ErrorBlock error={error} onRetry={() => mutate()} /> : data.length === 0 ? <Empty>No {status} reports.</Empty> : (
        <div className="grid gap-4 lg:grid-cols-2">
          {data.map((r) => (
            <Card key={r.id} className="shadow-sm border-border">
              <CardContent className="p-5 space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="text-sm"><span className="font-semibold">{personName(r.reportedUser)}</span> <span className="text-muted-foreground">({r.reportedUser.role}) reported by {personName(r.reporter)}</span></div>
                  <Badge variant="outline" className="capitalize">{r.context}</Badge>
                </div>
                <blockquote className="border-l-2 border-border pl-3 text-sm whitespace-pre-wrap">{r.reason}</blockquote>
                <div className="text-xs text-muted-foreground">{format(new Date(r.createdAt), "MMM d, yyyy HH:mm")}{r.reportedUser.suspendedAt ? " · account already suspended" : ""}</div>
                {canAct && r.status === "pending" && (
                  <div className="flex gap-2 flex-wrap">
                    <Button size="sm" disabled={busyId === r.id} onClick={() => act(() => api.reviewReport(r.id, "reviewed"), r.id)}>Mark reviewed</Button>
                    <Button size="sm" variant="outline" disabled={busyId === r.id} onClick={() => act(() => api.reviewReport(r.id, "dismissed"), r.id)}>Dismiss</Button>
                    {!r.reportedUser.suspendedAt && (
                      <Button size="sm" variant="destructive" disabled={busyId === r.id} onClick={() => act(async () => { await api.setUserSuspended(r.reportedUser.id, true, `Report ${r.id}: ${r.reason}`.slice(0, 500)); await api.reviewReport(r.id, "reviewed"); }, r.id)}>Suspend user</Button>
                    )}
                  </div>
                )}
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </motion.div>
  );
}
