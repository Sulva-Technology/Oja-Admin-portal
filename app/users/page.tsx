"use client";

import { useState } from "react";
import useSWR from "swr";
import { format } from "date-fns";
import { Search, MoreVertical, Play, AlertTriangle } from "lucide-react";
import { motion } from "motion/react";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import * as api from "@/lib/api";
import type { AdminUser } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { errorMessage } from "@/lib/format";
import { Empty, ErrorBlock, LoadingBlock, PageHeader, Pager, useDebounced } from "@/components/State";

function statusBadge(u: AdminUser) {
  if (u.deletedAt) return <Badge variant="outline">Deactivated</Badge>;
  if (u.suspendedAt) return <Badge variant="warning">Suspended</Badge>;
  return <Badge variant="success">Active</Badge>;
}

export default function UsersPage() {
  const { can, me } = useAuth();
  const [role, setRole] = useState("worker");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const q = useDebounced(search);
  const { data, error, isLoading, mutate } = useSWR(["users", role, q, page], () => api.getUsers({ role, q: q || undefined, page, limit: 20 }), { keepPreviousData: true });

  const [target, setTarget] = useState<{ user: AdminUser; suspend: boolean } | null>(null);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const canModerate = can("moderator", "support_agent");

  async function confirm() {
    if (!target) return;
    setBusy(true);
    setActionError(null);
    try {
      await api.setUserSuspended(target.user.id, target.suspend, target.suspend ? reason.trim() : undefined);
      await mutate();
      setTarget(null);
      setReason("");
    } catch (e) {
      setActionError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.2 }} className="space-y-6">
      <PageHeader title="Users" />

      <div className="bg-card border border-border rounded-lg shadow-sm flex flex-col">
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between p-4 border-b border-border gap-4">
          <Tabs value={role} onValueChange={(v) => { setRole(v); setPage(1); }}>
            <TabsList>
              <TabsTrigger value="worker">Workers</TabsTrigger>
              <TabsTrigger value="buyer">Buyers</TabsTrigger>
              <TabsTrigger value="admin">Admins</TabsTrigger>
            </TabsList>
          </Tabs>
          <div className="relative w-full sm:w-72">
            <Search className="absolute left-2.5 top-3 h-4 w-4 text-muted-foreground" />
            <Input type="search" aria-label="Search users" placeholder="Search by name or email…" className="pl-8 bg-muted/50" value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} />
          </div>
        </div>

        {isLoading ? <LoadingBlock /> : error || !data ? <ErrorBlock error={error} onRetry={() => mutate()} /> : (
          <>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Name</TableHead><TableHead>Email</TableHead><TableHead>Phone</TableHead><TableHead>Joined</TableHead><TableHead>Last login</TableHead><TableHead>Status</TableHead><TableHead />
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.items.length === 0 ? (
                  <TableRow><TableCell colSpan={7}><Empty>No users found.</Empty></TableCell></TableRow>
                ) : data.items.map((u) => (
                  <TableRow key={u.id}>
                    <TableCell className="font-medium">{u.name ?? "—"}</TableCell>
                    <TableCell className="text-muted-foreground">{u.email}</TableCell>
                    <TableCell className="text-muted-foreground">{u.phone ?? "—"}</TableCell>
                    <TableCell className="text-muted-foreground">{format(new Date(u.createdAt), "MMM d, yyyy")}</TableCell>
                    <TableCell className="text-muted-foreground">{u.lastLoginAt ? format(new Date(u.lastLoginAt), "MMM d, HH:mm") : "Never"}</TableCell>
                    <TableCell>
                      {statusBadge(u)}
                      {u.suspendedReason && <div className="text-xs text-muted-foreground mt-1 max-w-[220px] truncate" title={u.suspendedReason}>{u.suspendedReason}</div>}
                    </TableCell>
                    <TableCell className="text-right">
                      {canModerate && u.id !== me?.id && !u.deletedAt && (
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button variant="ghost" className="h-8 w-8 p-0" aria-label={`Actions for ${u.email}`}><MoreVertical className="h-4 w-4" /></Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end">
                            {u.suspendedAt ? (
                              <DropdownMenuItem className="cursor-pointer" onClick={() => setTarget({ user: u, suspend: false })}><Play className="mr-2 h-4 w-4" /> Reinstate</DropdownMenuItem>
                            ) : (
                              <DropdownMenuItem className="cursor-pointer text-amber-700 dark:text-warning focus:text-amber-700 dark:focus:text-warning" onClick={() => setTarget({ user: u, suspend: true })}><AlertTriangle className="mr-2 h-4 w-4" /> Suspend</DropdownMenuItem>
                            )}
                          </DropdownMenuContent>
                        </DropdownMenu>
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

      <Dialog open={!!target} onOpenChange={(open) => { if (!open) { setTarget(null); setReason(""); setActionError(null); } }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{target?.suspend ? "Suspend account" : "Reinstate account"}</DialogTitle>
            <DialogDescription>
              {target?.suspend
                ? `${target.user.email} will be signed out everywhere and blocked from signing in immediately.`
                : `${target?.user.email} will be able to sign in again.`}
            </DialogDescription>
          </DialogHeader>
          {target?.suspend && (
            <label className="block text-sm font-medium">
              Reason (required, stored in the audit log)
              <Input className="mt-1" value={reason} onChange={(e) => setReason(e.target.value)} maxLength={500} autoFocus />
            </label>
          )}
          {actionError && <p role="alert" className="text-sm text-destructive">{actionError}</p>}
          <DialogFooter>
            <DialogClose asChild><Button variant="outline">Cancel</Button></DialogClose>
            <Button variant={target?.suspend ? "destructive" : "default"} disabled={busy || (target?.suspend && !reason.trim())} onClick={confirm}>Confirm</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </motion.div>
  );
}
