"use client";

import { useMemo, useState } from "react";
import {
  RiAddLine,
  RiDeleteBin6Line,
  RiEditLine,
  RiEyeLine,
  RiLogoutCircleRLine,
} from "@remixicon/react";
import { Focusable } from "react-aria-components";
import { StatusDot } from "@/components/base/badges/status-dot";
import { Button } from "@/components/base/buttons/button";
import { IconButton } from "@/components/base/buttons/icon-button";
import { Checkbox } from "@/components/base/checkbox/checkbox";
import { Input } from "@/components/base/input/input";
import {
  AlertDialog,
  Modal,
  ModalBody,
  ModalFooter,
  ModalHeader,
} from "@/components/base/modal/modal";
import { Pagination } from "@/components/base/pagination/pagination";
import { SearchField } from "@/components/base/search-field/search-field";
import { Select, SelectItem } from "@/components/base/select/select";
import { Switch } from "@/components/base/switch/switch";
import { toast } from "@/components/base/toast/toast";
import { Tooltip, TooltipTrigger } from "@/components/base/tooltip/tooltip";
import { BatchCreateModal } from "@/components/admin/batch-create-modal";
import {
  canDeleteParticipant,
  getParticipantRecordCount,
  type AdminBatchRecord,
  type AdminParticipantRow,
  type BatchDeleteParticipantsResponse,
  type BatchStatusParticipantsResponse,
} from "@/components/admin/types";
import { GroupBadge } from "@/components/study/group-badge";

const PAGE_SIZE = 20;
type StateFilter = "ALL" | "DELETABLE" | "HAS_RECORDS" | "ACTIVE" | "INACTIVE";

export interface ParticipantsManagerTabProps {
  batches: AdminBatchRecord[];
  participants: AdminParticipantRow[];
  onRefresh: () => Promise<void>;
  onReleaseSession: (participantId: string, code: string) => Promise<void>;
  onViewDetail: (participantId: string) => void;
  onDeleteParticipant: (participantId: string, code: string) => Promise<boolean>;
  onUnauthorized: () => void;
}

export function ParticipantsManagerTab({
  batches,
  participants,
  onRefresh,
  onReleaseSession,
  onViewDetail,
  onDeleteParticipant,
  onUnauthorized,
}: ParticipantsManagerTabProps) {
  const [searchQuery, setSearchQuery] = useState("");
  const [batchFilter, setBatchFilter] = useState("ALL");
  const [groupFilter, setGroupFilter] = useState("ALL");
  const [stateFilter, setStateFilter] = useState<StateFilter>("ALL");
  const [pageState, setPageState] = useState({ filterKey: "", page: 1 });
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
  const [createOpen, setCreateOpen] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [bulkStatusBusy, setBulkStatusBusy] = useState(false);
  const [singleDeleteTarget, setSingleDeleteTarget] =
    useState<AdminParticipantRow | null>(null);
  const [batchDeleteOpen, setBatchDeleteOpen] = useState(false);
  const [batchDisableOpen, setBatchDisableOpen] = useState(false);
  const [notesTarget, setNotesTarget] = useState<AdminParticipantRow | null>(null);
  const [notesDraft, setNotesDraft] = useState("");
  const [theraissistDraft, setTheraissistDraft] = useState("");
  const [savingNotes, setSavingNotes] = useState(false);

  const existingCodes = useMemo(
    () => new Set(participants.map((p) => p.code.toUpperCase())),
    [participants],
  );
  const filteredParticipants = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return participants.filter((row) => {
      if (batchFilter !== "ALL" && row.batchId !== batchFilter) return false;
      if (groupFilter !== "ALL" && row.group !== groupFilter) return false;
      if (
        q &&
        !row.code.toLowerCase().includes(q) &&
        !(row.theraissistAccount ?? "").toLowerCase().includes(q) &&
        !(row.notes ?? "").toLowerCase().includes(q)
      ) {
        return false;
      }
      const deletable = canDeleteParticipant(row);
      if (stateFilter === "DELETABLE" && !deletable) return false;
      if (stateFilter === "HAS_RECORDS" && deletable) return false;
      if (stateFilter === "ACTIVE" && !row.isActive) return false;
      if (stateFilter === "INACTIVE" && row.isActive) return false;
      return true;
    });
  }, [participants, batchFilter, groupFilter, searchQuery, stateFilter]);

  const filteredParticipantMap = useMemo(
    () => new Map(filteredParticipants.map((p) => [p.id, p])),
    [filteredParticipants],
  );
  const activeSelectedIds = useMemo(() => {
    const next = new Set<string>();
    for (const id of selectedIds) if (filteredParticipantMap.has(id)) next.add(id);
    return next;
  }, [selectedIds, filteredParticipantMap]);

  const deletableInFiltered = useMemo(
    () => filteredParticipants.filter(canDeleteParticipant),
    [filteredParticipants],
  );

  const filterKey = `${batchFilter}|${groupFilter}|${searchQuery}|${stateFilter}`;
  const totalPages = Math.max(1, Math.ceil(filteredParticipants.length / PAGE_SIZE));
  const currentPage = Math.min(
    pageState.filterKey === filterKey ? pageState.page : 1,
    totalPages,
  );
  const pageRows = useMemo(
    () => filteredParticipants.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE),
    [filteredParticipants, currentPage],
  );

  const pageSelectedCount = pageRows.filter((r) => activeSelectedIds.has(r.id)).length;
  const allPageSelected = pageRows.length > 0 && pageSelectedCount === pageRows.length;
  const somePageSelected = pageSelectedCount > 0 && pageSelectedCount < pageRows.length;

  const selectedRows = useMemo(
    () => [...activeSelectedIds].map((id) => filteredParticipantMap.get(id)).filter((r): r is AdminParticipantRow => Boolean(r)),
    [activeSelectedIds, filteredParticipantMap],
  );
  const selectedDeletable = useMemo(
    () => selectedRows.filter(canDeleteParticipant),
    [selectedRows],
  );
  const selectedProtectedCount = selectedRows.length - selectedDeletable.length;
  const selectedOnlineCount = useMemo(
    () => selectedRows.filter((r) => r.hasActiveSession).length,
    [selectedRows],
  );
  const selectedSampleCodes = useMemo(() => {
    const codes = selectedRows.slice(0, 4).map((r) => r.code).join("、");
    return selectedRows.length > 4 ? `${codes} 等 ${selectedRows.length} 个` : codes;
  }, [selectedRows]);
  const deletableSampleCodes = useMemo(() => {
    const codes = selectedDeletable.slice(0, 4).map((r) => r.code).join("、");
    return selectedDeletable.length > 4 ? `${codes} 等 ${selectedDeletable.length} 个` : codes;
  }, [selectedDeletable]);

  const toggleRowSelection = (id: string, checked: boolean) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (checked) next.add(id);
      else next.delete(id);
      return next;
    });
  };

  const togglePageSelection = (checked: boolean) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      for (const row of pageRows) {
        if (checked) next.add(row.id);
        else next.delete(row.id);
      }
      return next;
    });
  };

  const handleToggleActive = async (row: AdminParticipantRow, next: boolean) => {
    setBusyId(row.id);
    try {
      const res = await fetch(`/api/admin/participants/${row.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        cache: "no-store",
        body: JSON.stringify({ isActive: next }),
      });
      const payload = (await res.json().catch(() => ({}))) as { error?: string };
      if (res.status === 401) {
        toast.error("登录会话已过期", { description: "请重新登录主试管理端。" });
        onUnauthorized();
        return;
      }
      if (!res.ok) {
        toast.error("更新状态失败", { description: payload.error || "请稍后重试。" });
        return;
      }
      toast.success(next ? `已启用 ${row.code}` : `已停用 ${row.code}`);
      await onRefresh();
    } catch {
      toast.error("网络异常，操作失败");
    } finally {
      setBusyId(null);
    }
  };

  const handleBatchStatus = async (isActive: boolean) => {
    const ids = [...activeSelectedIds];
    if (ids.length === 0) return;
    setBulkStatusBusy(true);
    try {
      const res = await fetch("/api/admin/participants/batch-status", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        cache: "no-store",
        body: JSON.stringify({ ids, isActive }),
      });
      const payload = (await res.json().catch(() => ({}))) as Partial<BatchStatusParticipantsResponse> & { error?: string };
      if (res.status === 401) {
        toast.error("登录会话已过期", { description: "请重新登录主试管理端。" });
        onUnauthorized();
        return;
      }
      if (!res.ok) {
        toast.error(isActive ? "批量启用失败" : "批量停用失败", { description: payload.error || "请稍后重试。" });
        return;
      }
      toast.success(
        isActive
          ? `已批量启用 ${payload.updatedCount ?? ids.length} 个编号`
          : `已批量停用 ${payload.updatedCount ?? ids.length} 个编号`,
      );
      setSelectedIds(new Set());
      await onRefresh();
    } catch {
      toast.error("网络异常，批量操作失败");
    } finally {
      setBulkStatusBusy(false);
    }
  };

  const handleConfirmBatchDelete = async () => {
    const ids = selectedDeletable.map((r) => r.id);
    if (ids.length === 0) return;
    const res = await fetch("/api/admin/participants/batch-delete", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      cache: "no-store",
      body: JSON.stringify({ ids }),
    });
    const payload = (await res.json().catch(() => ({}))) as Partial<BatchDeleteParticipantsResponse> & { error?: string };
    if (res.status === 401) {
      toast.error("登录会话已过期", { description: "请重新登录主试管理端。" });
      onUnauthorized();
      throw new Error("unauthorized");
    }
    if (!res.ok) {
      toast.error("批量删除失败", { description: payload.error || "请稍后重试。" });
      throw new Error(payload.error || "batch delete failed");
    }
    const blockedCount = payload.blocked?.length ?? 0;
    toast.success(`已删除 ${payload.deletedCount ?? 0} 个未使用编号`, {
      description: blockedCount > 0 ? `另有 ${blockedCount} 个已有施测记录的编号自动受保护未删除。` : undefined,
    });
    setSelectedIds(new Set());
    await onRefresh();
  };

  const handleSaveNotes = async (close: () => void) => {
    if (!notesTarget) return;
    setSavingNotes(true);
    try {
      const payloadBody: { notes: string; theraissistAccount?: string | null } = {
        notes: notesDraft.trim(),
      };
      if (notesTarget.group === "G1") {
        payloadBody.theraissistAccount = theraissistDraft.trim() || null;
      }
      const res = await fetch(`/api/admin/participants/${notesTarget.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        cache: "no-store",
        body: JSON.stringify(payloadBody),
      });
      const payload = (await res.json().catch(() => ({}))) as { error?: string };
      if (res.status === 401) {
        toast.error("登录会话已过期", { description: "请重新登录主试管理端。" });
        onUnauthorized();
        return;
      }
      if (!res.ok) {
        toast.error("保存失败", { description: payload.error || "请稍后重试。" });
        return;
      }
      toast.success(`已更新 ${notesTarget.code} 的编号信息`);
      await onRefresh();
      close();
    } catch {
      toast.error("网络异常，保存失败");
    } finally {
      setSavingNotes(false);
    }
  };

  const startIndex = filteredParticipants.length === 0 ? 0 : (currentPage - 1) * PAGE_SIZE + 1;
  const endIndex = Math.min(currentPage * PAGE_SIZE, filteredParticipants.length);

  return (
    <>
      <section className="overflow-hidden rounded-2xl border border-separator-border bg-background-primary-default shadow-2xs">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-separator-border px-5 py-4">
          <div className="space-y-0.5">
            <div className="flex items-center gap-2.5">
              <h2 className="text-title-3-semibold text-text-primary">被试编号管理</h2>
              <span className="inline-flex items-center rounded-full border border-separator-border bg-background-secondary-default px-2.5 py-0.5 text-caption-1-medium text-text-secondary tabular-nums">
                {participants.length}
              </span>
            </div>
            <p className="text-body-2-medium text-text-secondary">
              支持批量开通、启停登录权限与删除未使用编号；已有施测数据的编号自动保护。
            </p>
          </div>
          <Button variant="primary" size="medium" leadingIcon={RiAddLine} onClick={() => setCreateOpen(true)}>
            批量开通编号
          </Button>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 border-b border-separator-border bg-background-secondary-default/45 px-5 py-3">
          <SearchField
            aria-label="搜索编号或备注"
            size="small"
            shape="rounded"
            placeholder="搜索编号或备注…"
            clearLabel="清空搜索"
            value={searchQuery}
            onChange={setSearchQuery}
            className="min-w-[200px] flex-1"
          />
          <Select aria-label="按批次筛选" size="sm" selectedKey={batchFilter} onSelectionChange={(key) => setBatchFilter(String(key))} className="w-full sm:w-44">
            <SelectItem id="ALL" textValue="全部批次">全部批次</SelectItem>
            {batches.map((b) => (
              <SelectItem key={b.id} id={b.id} textValue={b.name}>{b.name}（{b.code}）</SelectItem>
            ))}
          </Select>
          <Select aria-label="按组别筛选" size="sm" selectedKey={groupFilter} onSelectionChange={(key) => setGroupFilter(String(key))} className="w-full sm:w-40">
            <SelectItem id="ALL" textValue="全部组别">全部组别</SelectItem>
            <SelectItem id="G1" textValue="组 1 · TherAIssist">组 1 · TherAIssist</SelectItem>
            <SelectItem id="G2" textValue="组 2 · 倾心平台">组 2 · 倾心平台</SelectItem>
            <SelectItem id="G3" textValue="组 3 · 前后测对照">组 3 · 前后测对照</SelectItem>
          </Select>
          <Select aria-label="按状态筛选" size="sm" selectedKey={stateFilter} onSelectionChange={(key) => setStateFilter(key as StateFilter)} className="w-full sm:w-44">
            <SelectItem id="ALL" textValue="全部状态">全部状态</SelectItem>
            <SelectItem id="DELETABLE" textValue="未使用（可删除）">未使用（可删除）</SelectItem>
            <SelectItem id="HAS_RECORDS" textValue="已有施测数据">已有施测数据</SelectItem>
            <SelectItem id="ACTIVE" textValue="已启用">已启用</SelectItem>
            <SelectItem id="INACTIVE" textValue="已停用">已停用</SelectItem>
          </Select>
          {deletableInFiltered.length > 0 ? (
            <Button variant="secondary" size="medium" onClick={() => setSelectedIds(new Set(deletableInFiltered.map((r) => r.id)))}>
              选中可删 ({deletableInFiltered.length})
            </Button>
          ) : null}
        </div>

        {activeSelectedIds.size > 0 ? (
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-separator-border bg-accent-surface px-5 py-2.5">
            <div className="flex flex-wrap items-center gap-2 text-body-2-medium text-text-primary tabular-nums">
              <span>已选择 {activeSelectedIds.size} 个编号</span>
              {selectedProtectedCount > 0 ? (
                <span className="text-caption-1-regular text-text-secondary">
                  · 其中 {selectedDeletable.length} 个可删除，{selectedProtectedCount} 个受保护
                </span>
              ) : null}
              <Button variant="ghost" size="xs" onClick={() => setSelectedIds(new Set())}>取消选择</Button>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Button variant="secondary" size="small" disabled={bulkStatusBusy} onClick={() => void handleBatchStatus(true)}>批量启用</Button>
              <Button variant="secondary" size="small" disabled={bulkStatusBusy} onClick={() => setBatchDisableOpen(true)}>批量停用</Button>
              <Button variant="danger" size="small" leadingIcon={RiDeleteBin6Line} disabled={bulkStatusBusy || selectedDeletable.length === 0} onClick={() => setBatchDeleteOpen(true)}>
                批量删除 ({selectedDeletable.length})
              </Button>
            </div>
          </div>
        ) : null}

        <div className="overflow-x-auto">
          <table className="bui-table">
            <thead>
              <tr>
                <th className="w-11">
                  <Checkbox size="sm" aria-label="选择当前页全部编号" isSelected={allPageSelected} isIndeterminate={somePageSelected} isDisabled={pageRows.length === 0} onChange={togglePageSelection} />
                </th>
                <th>被试编号</th>
                <th>组别</th>
                <th>批次</th>
                <th>登录状态</th>
                <th>在线会话</th>
                <th>备注</th>
                <th className="text-end">操作</th>
              </tr>
            </thead>
            <tbody>
              {pageRows.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-body-regular text-text-secondary">
                    当前筛选条件下暂无被试编号。
                  </td>
                </tr>
              ) : (
                pageRows.map((row) => {
                  const deletable = canDeleteParticipant(row);
                  const recordCount = getParticipantRecordCount(row);
                  return (
                    <tr key={row.id} className="group/row transition-colors hover:bg-background-secondary-default/40">
                      <td className="w-11">
                        <Checkbox size="sm" aria-label={`选择编号 ${row.code}`} isSelected={activeSelectedIds.has(row.id)} onChange={(checked) => toggleRowSelection(row.id, checked)} />
                      </td>
                      <td>
                        <div className="flex flex-col items-start gap-0.5">
                          <span className="text-body-medium font-semibold text-text-primary tabular-nums">{row.code}</span>
                          <span className="text-caption-1-regular text-text-tertiary tabular-nums">
                            {deletable ? "未使用" : `${recordCount} 条记录`}
                          </span>
                        </div>
                      </td>
                      <td>
                        <div className="flex flex-col items-start gap-1">
                          <GroupBadge group={row.group} size="sm" />
                          {row.group === "G1" ? (
                            <span className="font-mono text-caption-1-regular text-text-secondary">
                              {row.theraissistAccount || "未分配绘画账号"}
                            </span>
                          ) : null}
                        </div>
                      </td>
                      <td className="text-body-2-medium text-text-secondary">{row.batchName}</td>
                      <td>
                        <Switch size="sm" isSelected={row.isActive} isDisabled={busyId === row.id} onChange={(next) => void handleToggleActive(row, next)}>
                          <span className="text-caption-1-medium text-text-secondary">{row.isActive ? "启用" : "停用"}</span>
                        </Switch>
                      </td>
                      <td>
                        {row.hasActiveSession ? (
                          <span className="inline-flex items-center gap-1.5 text-caption-1-medium text-text-primary whitespace-nowrap">
                            <StatusDot color="green" />在线
                          </span>
                        ) : (
                          <span className="text-caption-1-regular text-text-tertiary">空闲</span>
                        )}
                      </td>
                      <td>
                        <div className="flex items-center gap-1.5">
                          <span className="max-w-[180px] truncate text-caption-1-regular text-text-secondary">{row.notes || "—"}</span>
                          <TooltipTrigger>
                            <Focusable>
                              <IconButton
                                variant="ghost"
                                size="small"
                                icon={RiEditLine}
                                aria-label={`编辑 ${row.code}`}
                                onClick={() => {
                                  setNotesTarget(row);
                                  setNotesDraft(row.notes ?? "");
                                  setTheraissistDraft(row.theraissistAccount ?? "");
                                }}
                                className="transition-opacity focus-visible:opacity-100 [@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-hover/row:opacity-100"
                              />
                            </Focusable>
                            <Tooltip>{row.group === "G1" ? "编辑绘画账号与备注" : "编辑备注"}</Tooltip>
                          </TooltipTrigger>
                        </div>
                      </td>
                      <td className="text-end">
                        <div className="inline-flex items-center justify-end gap-1">
                          <TooltipTrigger>
                            <Focusable>
                              <IconButton variant="ghost" size="small" icon={RiEyeLine} aria-label={`查看 ${row.code} 详情`} onClick={() => onViewDetail(row.id)} />
                            </Focusable>
                            <Tooltip>查看详情</Tooltip>
                          </TooltipTrigger>
                          {row.hasActiveSession ? (
                            <TooltipTrigger>
                              <Focusable>
                                <IconButton variant="ghost" size="small" icon={RiLogoutCircleRLine} aria-label={`释放 ${row.code} 的活跃会话`} onClick={() => void onReleaseSession(row.id, row.code)} />
                              </Focusable>
                              <Tooltip>释放活跃会话</Tooltip>
                            </TooltipTrigger>
                          ) : null}
                          {deletable ? (
                            <TooltipTrigger>
                              <Focusable>
                                <IconButton variant="danger-ghost" size="small" icon={RiDeleteBin6Line} aria-label={`删除编号 ${row.code}`} onClick={() => setSingleDeleteTarget(row)} />
                              </Focusable>
                              <Tooltip>删除未使用编号</Tooltip>
                            </TooltipTrigger>
                          ) : (
                            <TooltipTrigger>
                              <Focusable>
                                <span
                                  role="button"
                                  tabIndex={0}
                                  aria-disabled="true"
                                  aria-label={`编号 ${row.code} 已有施测数据，不可删除`}
                                  className="inline-flex rounded-2lg outline-none focus-visible:ring-2 focus-visible:ring-border-focus-ring"
                                >
                                  <IconButton
                                    variant="ghost"
                                    size="small"
                                    icon={RiDeleteBin6Line}
                                    disabled
                                    aria-label="已有数据不可删除"
                                    className="pointer-events-none"
                                  />
                                </span>
                              </Focusable>
                              <Tooltip>已有施测或干预记录，为保证研究数据完整不可删除，请改用停用</Tooltip>
                            </TooltipTrigger>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {filteredParticipants.length > PAGE_SIZE ? (
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-separator-border px-5 py-3">
            <span className="text-caption-1-regular text-text-secondary tabular-nums">
              第 {startIndex}–{endIndex} 条，共 {filteredParticipants.length} 条
            </span>
            <div className="w-full sm:w-auto sm:min-w-[340px]">
              <Pagination page={currentPage} totalPages={totalPages} onChange={(nextPage) => setPageState({ filterKey, page: nextPage })} previousLabel="上一页" nextLabel="下一页" aria-label="编号管理分页导航" />
            </div>
          </div>
        ) : null}
      </section>

      <BatchCreateModal isOpen={createOpen} onOpenChange={setCreateOpen} batches={batches} existingCodes={existingCodes} onCreated={onRefresh} onUnauthorized={onUnauthorized} />

      <Modal size="sm" isOpen={Boolean(notesTarget)} onOpenChange={(open) => { if (!open) setNotesTarget(null); }}>
        {({ close }) => (
          <>
            <ModalHeader
              title={notesTarget?.group === "G1" ? `编辑编号信息 · ${notesTarget?.code ?? ""}` : `编辑备注 · ${notesTarget?.code ?? ""}`}
              description={
                notesTarget?.group === "G1"
                  ? "TherAIssist 账号将在组 1 被试干预页直接展示；备注仅主试管理端可见。"
                  : "备注仅主试管理端可见，不影响被试登录与施测流程。"
              }
              closeLabel="关闭弹窗"
            />
            <ModalBody className="space-y-4 py-2">
              {notesTarget?.group === "G1" ? (
                <Input
                  label="TherAIssist 账号"
                  size="small"
                  placeholder="例如：37IE_user_1（留空表示暂未分配）"
                  value={theraissistDraft}
                  onChange={setTheraissistDraft}
                  autoFocus
                />
              ) : null}
              <Input
                label="备注内容"
                size="small"
                placeholder="输入备注，留空表示清除"
                value={notesDraft}
                onChange={setNotesDraft}
                autoFocus={notesTarget?.group !== "G1"}
              />
            </ModalBody>
            <ModalFooter>
              <Button variant="secondary" disabled={savingNotes} onClick={close}>取消</Button>
              <Button variant="primary" disabled={savingNotes} onClick={() => void handleSaveNotes(close)}>{savingNotes ? "保存中…" : "保存"}</Button>
            </ModalFooter>
          </>
        )}
      </Modal>

      <AlertDialog
        isOpen={Boolean(singleDeleteTarget)}
        onOpenChange={(open) => { if (!open) setSingleDeleteTarget(null); }}
        variant="danger"
        title={`删除未使用编号「${singleDeleteTarget?.code ?? ""}」？`}
        description="该编号尚无任何施测或干预记录，删除后将从系统中彻底移除，此操作不可撤销。"
        cancelLabel="取消"
        confirmLabel="确认删除"
        pendingLabel="删除中…"
        onConfirm={async () => {
          if (!singleDeleteTarget) return;
          const ok = await onDeleteParticipant(singleDeleteTarget.id, singleDeleteTarget.code);
          if (!ok) throw new Error("delete failed");
          setSelectedIds((prev) => { const next = new Set(prev); next.delete(singleDeleteTarget.id); return next; });
          setSingleDeleteTarget(null);
        }}
      />

      <AlertDialog
        isOpen={batchDisableOpen}
        onOpenChange={setBatchDisableOpen}
        variant="default"
        title={`批量停用 ${activeSelectedIds.size} 个编号？`}
        description={
          selectedOnlineCount > 0
            ? `将停用 ${selectedSampleCodes}（历史数据完整保留）。其中 ${selectedOnlineCount} 个编号当前处于在线会话，停用后会立即释放其登录会话。`
            : `将停用 ${selectedSampleCodes}，停用后仅禁止登录，历史数据完整保留。`
        }
        cancelLabel="取消"
        confirmLabel={`确认停用 (${activeSelectedIds.size})`}
        pendingLabel="处理中…"
        isConfirmDisabled={activeSelectedIds.size === 0}
        onConfirm={() => handleBatchStatus(false)}
      />

      <AlertDialog
        isOpen={batchDeleteOpen}
        onOpenChange={setBatchDeleteOpen}
        variant="danger"
        title={`批量删除 ${selectedDeletable.length} 个未使用编号？`}
        description={
          selectedProtectedCount > 0
            ? `将彻底移除 ${deletableSampleCodes}（尚无数据），其余 ${selectedProtectedCount} 个已有施测记录的编号将自动跳过并受保护。此操作不可撤销。`
            : `将彻底移除 ${deletableSampleCodes}，此操作不可撤销。`
        }
        cancelLabel="取消"
        confirmLabel={`确认删除 (${selectedDeletable.length})`}
        pendingLabel="删除中…"
        isConfirmDisabled={selectedDeletable.length === 0}
        onConfirm={handleConfirmBatchDelete}
      />
    </>
  );
}
