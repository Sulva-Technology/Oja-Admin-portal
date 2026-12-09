"use client";

import Link from "next/link";
import useSWR from "swr";
import { motion } from "motion/react";
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip as RTooltip, XAxis, YAxis, Bar, BarChart } from "recharts";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import * as api from "@/lib/api";
import { nairaShort, naira } from "@/lib/format";
import { ErrorBlock, LoadingBlock, PageHeader } from "@/components/State";

function Kpi({ title, value, hint, href, tone }: { title: string; value: string | number; hint?: string; href?: string; tone?: "warn" }) {
  const body = (
    <Card className={`shadow-sm border-border h-full ${tone === "warn" ? "border-l-4 border-l-warning" : ""}`}>
      <CardHeader className="pb-2"><CardTitle className="text-sm font-medium text-muted-foreground">{title}</CardTitle></CardHeader>
      <CardContent>
        <div className={`text-2xl font-bold ${tone === "warn" ? "text-amber-700 dark:text-warning" : "text-foreground"}`}>{value}</div>
        {hint && <p className="text-xs text-muted-foreground mt-1">{hint}</p>}
      </CardContent>
    </Card>
  );
  return href ? <Link href={href} className="block">{body}</Link> : body;
}

export default function OverviewPage() {
  const overview = useSWR("overview", api.getOverview, { refreshInterval: 30_000 });
  const analytics = useSWR("analytics-30", () => api.getAnalytics(30), { refreshInterval: 60_000 });

  if (overview.isLoading) return <LoadingBlock />;
  if (overview.error || !overview.data) return <ErrorBlock error={overview.error} onRetry={() => overview.mutate()} />;
  const o = overview.data;
  const needsAttention = o.pendingVerifications + o.openDisputes + o.openReports + o.failedMoneyMovements;

  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.2 }} className="space-y-6">
      <PageHeader title="Overview">
        <Badge variant={needsAttention ? "warning" : "success"}>{needsAttention ? `${needsAttention} item${needsAttention === 1 ? "" : "s"} need attention` : "All clear"}</Badge>
      </PageHeader>

      <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-4">
        <Kpi title="Gross merchandise value" value={nairaShort(o.gmv)} hint={`${o.completedBookings} completed jobs`} />
        <Kpi title="Platform revenue" value={naira(o.totalRevenue)} hint="Commission on completed jobs" />
        <Kpi title="Held in escrow" value={nairaShort(o.escrowHeld)} hint={`${o.escrowHeldCount} booking${o.escrowHeldCount === 1 ? "" : "s"} awaiting release`} />
        <Kpi title="Users" value={o.totalUsers} hint={`${o.totalWorkers} workers · ${o.totalBuyers} buyers`} />
      </div>

      <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-4">
        <Kpi title="Pending verifications" value={o.pendingVerifications} href="/verification" tone={o.pendingVerifications ? "warn" : undefined} />
        <Kpi title="Open disputes" value={o.openDisputes} href="/disputes" tone={o.openDisputes ? "warn" : undefined} />
        <Kpi title="Reports to review" value={o.openReports} href="/reports" tone={o.openReports ? "warn" : undefined} />
        <Kpi title="Failed money movements" value={o.failedMoneyMovements} hint="Payouts/refunds that need a retry" href="/transactions" tone={o.failedMoneyMovements ? "warn" : undefined} />
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="shadow-sm border-border">
          <CardHeader><CardTitle>Completed GMV</CardTitle><CardDescription>Last 30 days</CardDescription></CardHeader>
          <CardContent className="h-[280px]">
            {analytics.data ? (
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={analytics.data.series} margin={{ top: 5, right: 16, bottom: 5, left: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--color-border)" />
                  <XAxis dataKey="day" tickFormatter={(d: string) => d.slice(5)} fontSize={12} tickLine={false} axisLine={false} stroke="var(--color-muted-foreground)" />
                  <YAxis fontSize={12} tickLine={false} axisLine={false} stroke="var(--color-muted-foreground)" tickFormatter={(v: number) => `₦${Math.round(v / 1000)}k`} />
                  <RTooltip formatter={(v) => naira(Number(v))} contentStyle={{ backgroundColor: "var(--color-card)", borderColor: "var(--color-border)", borderRadius: 8 }} />
                  <Line type="monotone" dataKey="gmv" stroke="var(--color-primary)" strokeWidth={2.5} dot={false} />
                </LineChart>
              </ResponsiveContainer>
            ) : <LoadingBlock />}
          </CardContent>
        </Card>
        <Card className="shadow-sm border-border">
          <CardHeader><CardTitle>Bookings by status</CardTitle><CardDescription>All time · {o.totalBookings} total</CardDescription></CardHeader>
          <CardContent className="h-[280px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={Object.entries(o.bookingsByStatus).map(([name, value]) => ({ name, value }))} margin={{ top: 5, right: 16, bottom: 5, left: 0 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--color-border)" />
                <XAxis dataKey="name" fontSize={12} tickLine={false} axisLine={false} stroke="var(--color-muted-foreground)" />
                <YAxis allowDecimals={false} fontSize={12} tickLine={false} axisLine={false} stroke="var(--color-muted-foreground)" />
                <RTooltip contentStyle={{ backgroundColor: "var(--color-card)", borderColor: "var(--color-border)", borderRadius: 8 }} />
                <Bar dataKey="value" fill="var(--color-secondary)" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
      </div>
    </motion.div>
  );
}
