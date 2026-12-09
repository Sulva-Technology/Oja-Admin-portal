"use client";

import { useState } from "react";
import useSWR from "swr";
import { Plus, Pencil, Trash2 } from "lucide-react";
import { motion } from "motion/react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Dialog, DialogClose, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import * as api from "@/lib/api";
import type { AdminCategory } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { errorMessage } from "@/lib/format";
import { Empty, ErrorBlock, LoadingBlock, PageHeader } from "@/components/State";

interface Draft { id?: string; name: string; description: string; percent: string; active: boolean }
const blank: Draft = { name: "", description: "", percent: "10", active: true };

export default function CategoriesPage() {
  const { can } = useAuth();
  const { data, error, isLoading, mutate } = useSWR("categories", api.getCategories);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const canEdit = can("moderator");

  const percent = draft ? Number(draft.percent) : NaN;
  const valid = !!draft && draft.name.trim().length > 0 && Number.isFinite(percent) && percent >= 0 && percent <= 50;

  async function save() {
    if (!draft || !valid) return;
    setBusy(true);
    setActionError(null);
    const body = { name: draft.name.trim(), description: draft.description.trim() || undefined, commissionRate: Math.round(percent * 100) / 10000, active: draft.active };
    try {
      if (draft.id) await api.updateCategory(draft.id, body);
      else await api.createCategory(body);
      await mutate();
      setDraft(null);
    } catch (e) {
      setActionError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  async function remove(c: AdminCategory) {
    if (!window.confirm(`Delete "${c.name}"? If any bookings use it, it is deactivated instead so history stays intact.`)) return;
    try {
      const r = await api.deleteCategory(c.id);
      if (r.deactivated) window.alert(`"${c.name}" is used by existing bookings, so it was deactivated rather than deleted.`);
      await mutate();
    } catch (e) {
      window.alert(errorMessage(e));
    }
  }

  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.2 }} className="space-y-6">
      <PageHeader title="Categories & commission">
        {canEdit && <Button onClick={() => { setDraft(blank); setActionError(null); }}><Plus className="w-4 h-4 mr-2" /> New category</Button>}
      </PageHeader>
      <p className="text-sm text-muted-foreground">The commission is locked in on each booking when it is created, so changing a rate never alters jobs already agreed.</p>

      <div className="bg-card border border-border rounded-lg shadow-sm">
        {isLoading ? <LoadingBlock /> : error || !data ? <ErrorBlock error={error} onRetry={() => mutate()} /> : (
          <Table>
            <TableHeader><TableRow><TableHead>Name</TableHead><TableHead>Description</TableHead><TableHead className="text-right">Commission</TableHead><TableHead>Status</TableHead><TableHead /></TableRow></TableHeader>
            <TableBody>
              {data.length === 0 ? <TableRow><TableCell colSpan={5}><Empty>No categories.</Empty></TableCell></TableRow> : data.map((c) => (
                <TableRow key={c.id}>
                  <TableCell className="font-medium">{c.name}</TableCell>
                  <TableCell className="text-muted-foreground max-w-[320px] truncate">{c.description ?? "—"}</TableCell>
                  <TableCell className="text-right">{(Number(c.commissionRate) * 100).toFixed(2).replace(/\.?0+$/, "")}%</TableCell>
                  <TableCell>{c.active ? <Badge variant="success">Active</Badge> : <Badge variant="outline">Inactive</Badge>}</TableCell>
                  <TableCell className="text-right whitespace-nowrap">
                    {canEdit && (
                      <>
                        <Button variant="ghost" size="icon" aria-label={`Edit ${c.name}`} onClick={() => { setDraft({ id: c.id, name: c.name, description: c.description ?? "", percent: String(Math.round(Number(c.commissionRate) * 10000) / 100), active: c.active }); setActionError(null); }}><Pencil className="w-4 h-4" /></Button>
                        <Button variant="ghost" size="icon" aria-label={`Delete ${c.name}`} onClick={() => remove(c)}><Trash2 className="w-4 h-4 text-destructive" /></Button>
                      </>
                    )}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </div>

      <Dialog open={!!draft} onOpenChange={(o) => !o && setDraft(null)}>
        <DialogContent>
          <DialogHeader><DialogTitle>{draft?.id ? "Edit category" : "New category"}</DialogTitle></DialogHeader>
          {draft && (
            <div className="space-y-3">
              <label className="block text-sm font-medium">Name<Input className="mt-1" value={draft.name} maxLength={60} onChange={(e) => setDraft({ ...draft, name: e.target.value })} /></label>
              <label className="block text-sm font-medium">Description<Input className="mt-1" value={draft.description} maxLength={300} onChange={(e) => setDraft({ ...draft, description: e.target.value })} /></label>
              <label className="block text-sm font-medium">Platform commission (%)<Input className="mt-1" type="number" min={0} max={50} step={0.25} value={draft.percent} onChange={(e) => setDraft({ ...draft, percent: e.target.value })} /></label>
              {!valid && draft.percent !== "" && <p className="text-xs text-destructive">Commission must be between 0 and 50%.</p>}
              <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={draft.active} onChange={(e) => setDraft({ ...draft, active: e.target.checked })} /> Active (visible to workers and buyers)</label>
            </div>
          )}
          {actionError && <p role="alert" className="text-sm text-destructive">{actionError}</p>}
          <DialogFooter>
            <DialogClose asChild><Button variant="outline">Cancel</Button></DialogClose>
            <Button disabled={busy || !valid} onClick={save}>Save</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </motion.div>
  );
}
