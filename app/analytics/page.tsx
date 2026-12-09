"use client";

import { useState } from "react";
import useSWR from "swr";
import { motion } from "motion/react";
import { Bar, BarChart, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip as RTooltip, XAxis, YAxis } from "recharts";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import * as api from "@/lib/api";
import { naira } from "@/lib/format";
import { ErrorBlock, LoadingBlock, PageHeader } from "@/components/State";

const tip = { backgroundColor: "var(--color-card)", borderColor: "var(--color-border)", borderRadius: 8 };

export default function AnalyticsPage() {
  const [days, setDays] = useState(30);
  const { data, error, isLoading, mutate } = useSWR(["analytics", days], () => api.getAnalytics(days));

  if (isLoading) return <LoadingBlock />;
  if (error || !data) return <ErrorBlock error={error} onRetry={() => mutate()} />;

  const sum = (k: "gmv" | "revenue" | "bookings" | "newUsers") => data.series.reduce((a, s) => a + Number(s[k]), 0);

  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="space-y-6">
      <PageHeader title="Analytics">
        <div className="flex gap-2">
          {[7, 30, 90].map((d) => (
            <Button key={d} size="sm" variant={days === d ? "default" : "outline"} onClick={() => setDays(d)}>{d} days</Button>
          ))}
        </div>
      </PageHeader>

      <div className="grid gap-4 md:grid-cols-4">
        {[["GMV (completed)", naira(sum("gmv"))], ["Platform revenue", naira(sum("revenue"))], ["Bookings created", sum("bookings")], ["New users", sum("newUsers")]].map(([t, v]) => (
          <Card key={t as string} className="shadow-sm border-border"><CardHeader className="pb-2"><CardTitle className="text-sm text-muted-foreground font-medium">{t}</CardTitle></CardHeader><CardContent className="text-2xl font-bold">{v}</CardContent></Card>
        ))}
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="shadow-sm border-border">
          <CardHeader><CardTitle>GMV and revenue</CardTitle><CardDescription>By completion day</CardDescription></CardHeader>
          <CardContent className="h-[300px]">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={data.series}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--color-border)" />
                <XAxis dataKey="day" tickFormatter={(d: string) => d.slice(5)} fontSize={12} tickLine={false} axisLine={false} />
                <YAxis fontSize={12} tickLine={false} axisLine={false} tickFormatter={(v: number) => `₦${Math.round(v / 1000)}k`} />
                <RTooltip formatter={(v) => naira(Number(v))} contentStyle={tip} />
                <Line type="monotone" dataKey="gmv" name="GMV" stroke="var(--color-primary)" strokeWidth={2.5} dot={false} />
                <Line type="monotone" dataKey="revenue" name="Revenue" stroke="var(--color-warning)" strokeWidth={2.5} dot={false} />
              </LineChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
        <Card className="shadow-sm border-border">
          <CardHeader><CardTitle>Bookings and sign-ups</CardTitle><CardDescription>Per day</CardDescription></CardHeader>
          <CardContent className="h-[300px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.series}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--color-border)" />
                <XAxis dataKey="day" tickFormatter={(d: string) => d.slice(5)} fontSize={12} tickLine={false} axisLine={false} />
                <YAxis allowDecimals={false} fontSize={12} tickLine={false} axisLine={false} />
                <RTooltip contentStyle={tip} />
                <Bar dataKey="bookings" name="Bookings" fill="var(--color-primary)" radius={[3, 3, 0, 0]} />
                <Bar dataKey="newUsers" name="New users" fill="var(--color-secondary)" radius={[3, 3, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
      </div>

      <Card className="shadow-sm border-border">
        <CardHeader><CardTitle>Categories</CardTitle><CardDescription>Bookings created and completed GMV in the period</CardDescription></CardHeader>
        <CardContent className="h-[320px]">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data.byCategory} layout="vertical" margin={{ left: 40 }}>
              <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="var(--color-border)" />
              <XAxis type="number" allowDecimals={false} fontSize={12} />
              <YAxis type="category" dataKey="name" fontSize={12} width={110} tickLine={false} axisLine={false} />
              <RTooltip contentStyle={tip} formatter={(v, n) => (n === "gmv" ? naira(Number(v)) : v)} />
              <Bar dataKey="bookings" name="bookings" fill="var(--color-primary)" radius={[0, 3, 3, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </CardContent>
      </Card>
    </motion.div>
  );
}
