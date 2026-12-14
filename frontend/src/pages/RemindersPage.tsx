import { useEffect, useState } from 'react';
import {
  Bell,
  CheckCircle2,
  Edit2,
  MessageCircle,
  Send,
  X,
  XCircle,
  CheckSquare,
} from 'lucide-react';
import { apiRequest } from '../api/client';
import { StatusBadge } from '../components/StatusBadge';
import { formatDateDDMMYYYY, formatINRFromPaise } from '../utils/format';

interface PendingMember {
  memberId: string;
  memberCode: string;
  fullName: string;
  mobile: string;
  pendingAmountPaise: number;
  status: string;
}

interface ReminderItem {
  id: string;
  pendingAmountPaise: number;
  messageText: string;
  status: 'DRAFT' | 'REVIEWED' | 'APPROVED' | 'WHATSAPP_OPENED' | 'CANCELLED';
  scheduledDate: string | null;
  approvedAt: string | null;
  openedAt: string | null;
  member: { id: string; memberCode: string; fullName: string; mobile: string };
  groupMonth: { monthNumber: number; collectionDate: string };
}

const DEFAULT_TEMPLATE =
  'Namaste {name}, reminder from {group}. Your Month {month} installment pending balance is {pending} (Collection Date: {date}). Kindly pay via Cash/UPI. Thank you.';

type StatusFilter = 'ALL' | ReminderItem['status'];

export function RemindersPage() {
  const [monthNumber, setMonthNumber] = useState(1);
  const [groupName, setGroupName] = useState('SahajLedger');
  const [collectionDate, setCollectionDate] = useState('');
  const [pendingMembers, setPendingMembers] = useState<PendingMember[]>([]);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [scheduledDate, setScheduledDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [customTemplate, setCustomTemplate] = useState(DEFAULT_TEMPLATE);

  const [reminders, setReminders] = useState<ReminderItem[]>([]);
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('ALL');
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [banner, setBanner] = useState<string | null>(null);

  const [editTarget, setEditTarget] = useState<ReminderItem | null>(null);
  const [editMessage, setEditMessage] = useState('');
  const [editDate, setEditDate] = useState('');
  const [markReviewed, setMarkReviewed] = useState(true);

  const loadPending = async (mNum: number) => {
    const res = await apiRequest<{
      group: { name: string };
      month: { collectionDate: string };
      pendingMembers: PendingMember[];
    }>(`/reminders/pending?monthNumber=${mNum}`);
    setGroupName(res.group.name);
    setCollectionDate(res.month.collectionDate);
    setPendingMembers(res.pendingMembers);
    setSelectedIds([]);
  };

  const loadReminders = async () => {
    const qs = new URLSearchParams();
    if (statusFilter !== 'ALL') qs.set('status', statusFilter);
    const res = await apiRequest<{ reminders: ReminderItem[] }>(`/reminders?${qs.toString()}`);
    setReminders(res.reminders);
  };

  useEffect(() => {
    void loadPending(monthNumber);
  }, [monthNumber]);

  useEffect(() => {
    void loadReminders();
  }, [statusFilter]);

  const toggleMember = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const selectAllPending = () => {
    if (selectedIds.length === pendingMembers.length) {
      setSelectedIds([]);
    } else {
      setSelectedIds(pendingMembers.map((m) => m.memberId));
    }
  };

  const previewMember =
    pendingMembers.find((m) => selectedIds.includes(m.memberId)) ?? pendingMembers[0];

  const livePreview = previewMember
    ? customTemplate
        .replace(/\{name\}/gi, previewMember.fullName)
        .replace(/\{group\}/gi, groupName)
        .replace(/\{month\}/gi, String(monthNumber))
        .replace(/\{pending\}/gi, formatINRFromPaise(previewMember.pendingAmountPaise))
        .replace(
          /\{date\}/gi,
          collectionDate ? formatDateDDMMYYYY(collectionDate) : '15/08/2026'
        )
    : customTemplate;

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBanner(null);
    if (selectedIds.length === 0) {
      setError('Select at least one pending member or tap "Select All Pending".');
      return;
    }
    setGenerating(true);
    try {
      const res = await apiRequest<{ reminders: ReminderItem[] }>('/reminders/generate', {
        method: 'POST',
        body: JSON.stringify({
          monthNumber,
          memberIds: selectedIds,
          selectAllPending: selectedIds.length === pendingMembers.length,
          scheduledDate,
          customTemplate,
        }),
      });
      setBanner(
        `Prepared ${res.reminders.length} draft reminder(s). Review and approve before sharing via WhatsApp.`
      );
      setSelectedIds([]);
      await loadReminders();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to prepare reminders');
    } finally {
      setGenerating(false);
    }
  };

  const handleApprove = async (id: string) => {
    setError(null);
    await apiRequest(`/reminders/${id}/approve`, { method: 'POST' });
    await loadReminders();
  };

  const handleBulkApproveDrafts = async () => {
    const draftIds = reminders
      .filter((r) => r.status === 'DRAFT' || r.status === 'REVIEWED')
      .map((r) => r.id);
    if (draftIds.length === 0) return;
    await apiRequest('/reminders/approve-bulk', {
      method: 'POST',
      body: JSON.stringify({ reminderIds: draftIds }),
    });
    setBanner(`Approved ${draftIds.length} reminder(s). Ready to share via WhatsApp.`);
    await loadReminders();
  };

  const handleCancel = async (id: string) => {
    await apiRequest(`/reminders/${id}/cancel`, { method: 'POST' });
    await loadReminders();
  };

  const handleOpenWhatsApp = async (id: string) => {
    setError(null);
    try {
      const res = await apiRequest<{ whatsappUrl: string; deliveryNote: string }>(
        `/reminders/${id}/open-whatsapp`,
        { method: 'POST' }
      );
      setBanner(res.deliveryNote);
      window.open(res.whatsappUrl, '_blank', 'noopener,noreferrer');
      await loadReminders();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not open WhatsApp');
    }
  };

  const openEditModal = (r: ReminderItem) => {
    setEditTarget(r);
    setEditMessage(r.messageText);
    setEditDate(r.scheduledDate ? r.scheduledDate.slice(0, 10) : scheduledDate);
    setMarkReviewed(true);
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editTarget) return;
    await apiRequest(`/reminders/${editTarget.id}`, {
      method: 'PUT',
      body: JSON.stringify({
        messageText: editMessage,
        scheduledDate: editDate,
        markReviewed,
      }),
    });
    setEditTarget(null);
    await loadReminders();
  };

  const badgeForReminder = (status: ReminderItem['status']) => {
    switch (status) {
      case 'APPROVED':
        return <StatusBadge variant="paid" label="Approved (Ready)" />;
      case 'REVIEWED':
        return <StatusBadge variant="advance" label="Reviewed" />;
      case 'DRAFT':
        return <StatusBadge variant="partial" label="Draft (Needs Approval)" />;
      case 'WHATSAPP_OPENED':
        return <StatusBadge variant="neutral" label="WhatsApp Opened" />;
      case 'CANCELLED':
        return <StatusBadge variant="unpaid" label="Cancelled" />;
    }
  };

  const pendingApprovalCount = reminders.filter(
    (r) => r.status === 'DRAFT' || r.status === 'REVIEWED'
  ).length;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-[#0f2942]">Payment Reminders</h1>
        <p className="text-sm text-[#475569]">
          Prepare, customize, and explicitly approve reminders before sharing via WhatsApp
        </p>
      </div>

      {banner && (
        <div className="rounded-xl border border-[#a7f3d0] bg-[#ecfdf5] p-3.5 text-sm text-[#059669]">
          {banner}
        </div>
      )}

      {error && (
        <div className="rounded-xl border border-[#fecdd3] bg-[#fff1f2] p-3.5 text-sm text-[#e11d48]">
          {error}
        </div>
      )}

      {/* Generator Card */}
      <form
        onSubmit={handleGenerate}
        className="space-y-4 rounded-xl border border-[#e2e8f0] bg-white p-4 sm:p-6"
      >
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2">
            <Bell className="h-5 w-5 text-[#0d9488]" />
            <h2 className="text-base font-bold text-[#0f2942]">1. Prepare Reminder Drafts</h2>
          </div>

          <div className="flex flex-wrap gap-2">
            <select
              value={monthNumber}
              onChange={(e) => setMonthNumber(Number(e.target.value))}
              className="min-h-[44px] rounded-lg border border-slate-300 bg-white px-3 text-sm font-semibold text-[#0f2942]"
            >
              {Array.from({ length: 20 }, (_, i) => i + 1).map((m) => (
                <option key={m} value={m}>
                  Month {m}
                </option>
              ))}
            </select>

            <input
              type="date"
              value={scheduledDate}
              onChange={(e) => setScheduledDate(e.target.value)}
              className="min-h-[44px] rounded-lg border border-slate-300 px-3 text-sm"
            />
          </div>
        </div>

        {/* Pending Members Selector */}
        <div>
          <div className="mb-2 flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wide text-[#475569]">
              Pending Members ({pendingMembers.length})
            </span>
            {pendingMembers.length > 0 && (
              <button
                type="button"
                onClick={selectAllPending}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-[#0d9488] bg-[#ecfdf5] px-3 text-xs font-semibold text-[#059669]"
              >
                <CheckSquare className="h-3.5 w-3.5" />
                <span>
                  {selectedIds.length === pendingMembers.length
                    ? 'Clear Selection'
                    : `Select All Pending (${pendingMembers.length})`}
                </span>
              </button>
            )}
          </div>

          {pendingMembers.length === 0 ? (
            <div className="rounded-lg border border-dashed border-slate-200 p-4 text-center text-xs text-[#475569]">
              No pending balances found for Month {monthNumber}.
            </div>
          ) : (
            <div className="grid max-h-56 gap-2 overflow-y-auto sm:grid-cols-2 lg:grid-cols-3">
              {pendingMembers.map((m) => {
                const checked = selectedIds.includes(m.memberId);
                return (
                  <label
                    key={m.memberId}
                    className={`flex min-h-[48px] cursor-pointer items-center justify-between rounded-lg border p-2.5 text-sm transition-colors ${
                      checked
                        ? 'border-[#0d9488] bg-[#ecfdf5]/50'
                        : 'border-[#e2e8f0] bg-white hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-center gap-2.5">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleMember(m.memberId)}
                        className="h-4 w-4 accent-[#0d9488]"
                      />
                      <div>
                        <div className="font-semibold text-[#0f172a]">{m.fullName}</div>
                        <div className="num-tabular text-[11px] text-[#475569]">
                          {m.memberCode} • {m.mobile}
                        </div>
                      </div>
                    </div>
                    <span className="num-tabular text-xs font-bold text-[#e11d48]">
                      {formatINRFromPaise(m.pendingAmountPaise)}
                    </span>
                  </label>
                );
              })}
            </div>
          )}
        </div>

        {/* Custom Message Template & Live Preview */}
        <div className="grid gap-4 lg:grid-cols-2">
          <div>
            <label className="block text-xs font-semibold uppercase tracking-wide text-[#475569]">
              Customize Message Template
            </label>
            <textarea
              rows={3}
              value={customTemplate}
              onChange={(e) => setCustomTemplate(e.target.value)}
              className="mt-1.5 w-full rounded-lg border border-slate-300 p-3 text-sm"
            />
            <p className="mt-1 text-[11px] text-[#475569]">
              Placeholders: <code>{'{name}'}</code>, <code>{'{month}'}</code>,{' '}
              <code>{'{pending}'}</code>, <code>{'{date}'}</code>, <code>{'{group}'}</code>
            </p>
          </div>

          <div>
            <div className="text-xs font-semibold uppercase tracking-wide text-[#475569]">
              Live Personalized Preview
            </div>
            <div className="mt-1.5 rounded-lg border border-[#e2e8f0] bg-[#f8fafc] p-3 text-sm text-[#0f172a]">
              {livePreview}
            </div>
          </div>
        </div>

        <button
          type="submit"
          disabled={generating || pendingMembers.length === 0}
          className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-lg bg-[#0f2942] px-5 text-sm font-semibold text-white hover:bg-[#142d4c] disabled:opacity-50 sm:w-auto"
        >
          <Send className="h-4 w-4" />
          <span>
            {generating ? 'Preparing...' : `Prepare Draft Reminders (${selectedIds.length})`}
          </span>
        </button>
      </form>

      {/* Approval & WhatsApp Queue */}
      <div className="space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex gap-2 overflow-x-auto pb-1">
            {(
              [
                { key: 'ALL', label: 'All' },
                { key: 'DRAFT', label: 'Draft' },
                { key: 'REVIEWED', label: 'Reviewed' },
                { key: 'APPROVED', label: 'Approved' },
                { key: 'WHATSAPP_OPENED', label: 'WhatsApp Opened' },
                { key: 'CANCELLED', label: 'Cancelled' },
              ] as Array<{ key: StatusFilter; label: string }>
            ).map((f) => (
              <button
                key={f.key}
                onClick={() => setStatusFilter(f.key)}
                className={`min-h-[44px] shrink-0 rounded-lg px-3.5 text-xs font-semibold ${
                  statusFilter === f.key
                    ? 'bg-[#0f2942] text-white'
                    : 'border border-[#e2e8f0] bg-white text-[#475569]'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>

          {pendingApprovalCount > 0 && (
            <button
              type="button"
              onClick={handleBulkApproveDrafts}
              className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-lg bg-[#059669] px-4 text-xs font-semibold text-white hover:bg-emerald-700"
            >
              <CheckCircle2 className="h-4 w-4" />
              <span>Approve All Ready ({pendingApprovalCount})</span>
            </button>
          )}
        </div>

        {reminders.length === 0 ? (
          <div className="rounded-xl border border-[#e2e8f0] bg-white p-8 text-center text-sm text-[#475569]">
            No reminders in this status yet.
          </div>
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {reminders.map((r) => (
              <div
                key={r.id}
                className="flex flex-col justify-between rounded-xl border border-[#e2e8f0] bg-white p-4 shadow-sm"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="text-base font-bold text-[#0f172a]">
                        {r.member.fullName}
                      </div>
                      <div className="num-tabular text-xs text-[#475569]">
                        {r.member.memberCode} • {r.member.mobile} • Month{' '}
                        {r.groupMonth.monthNumber}
                      </div>
                    </div>
                    {badgeForReminder(r.status)}
                  </div>

                  <div className="mt-2 flex items-center justify-between text-xs">
                    <span className="text-[#475569]">
                      Pending:{' '}
                      <strong className="num-tabular text-[#e11d48]">
                        {formatINRFromPaise(r.pendingAmountPaise)}
                      </strong>
                    </span>
                    {r.scheduledDate && (
                      <span className="num-tabular text-[#475569]">
                        Date: {formatDateDDMMYYYY(r.scheduledDate)}
                      </span>
                    )}
                  </div>

                  <div className="mt-3 rounded-lg border border-slate-200 bg-[#f8fafc] p-3 text-xs leading-relaxed text-[#0f172a]">
                    {r.messageText}
                  </div>

                  {(r.status === 'DRAFT' || r.status === 'REVIEWED') && (
                    <p className="mt-2 text-[11px] font-medium text-[#d97706]">
                      Collector approval required before WhatsApp sharing is enabled.
                    </p>
                  )}

                  {r.status === 'WHATSAPP_OPENED' && (
                    <p className="mt-2 text-[11px] text-[#475569]">
                      WhatsApp opened manually — delivery is not automatically confirmed.
                    </p>
                  )}
                </div>

                <div className="mt-4 flex flex-wrap gap-2">
                  {(r.status === 'DRAFT' || r.status === 'REVIEWED') && (
                    <>
                      <button
                        type="button"
                        onClick={() => openEditModal(r)}
                        className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-lg border border-[#e2e8f0] px-3 text-xs font-semibold text-[#0f2942]"
                      >
                        <Edit2 className="h-3.5 w-3.5" />
                        <span>Edit</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleApprove(r.id)}
                        className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-lg bg-[#059669] px-3 text-xs font-semibold text-white"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        <span>Approve</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleCancel(r.id)}
                        className="inline-flex min-h-[44px] items-center justify-center gap-1 rounded-lg border border-[#fecdd3] bg-[#fff1f2] px-3 text-xs font-semibold text-[#e11d48]"
                      >
                        <XCircle className="h-3.5 w-3.5" />
                        <span>Cancel</span>
                      </button>
                    </>
                  )}

                  {r.status === 'APPROVED' && (
                    <>
                      <button
                        type="button"
                        onClick={() => handleOpenWhatsApp(r.id)}
                        className="inline-flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-lg bg-[#0d9488] px-4 text-sm font-semibold text-white hover:bg-teal-700"
                      >
                        <MessageCircle className="h-4 w-4" />
                        <span>Share via WhatsApp</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => openEditModal(r)}
                        className="inline-flex min-h-[48px] items-center justify-center rounded-lg border border-[#e2e8f0] px-3 text-xs font-semibold text-[#475569]"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => handleCancel(r.id)}
                        className="inline-flex min-h-[48px] items-center justify-center rounded-lg border border-[#fecdd3] px-3 text-xs font-semibold text-[#e11d48]"
                      >
                        Cancel
                      </button>
                    </>
                  )}

                  {r.status === 'WHATSAPP_OPENED' && (
                    <button
                      type="button"
                      onClick={() => handleOpenWhatsApp(r.id)}
                      className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-lg border border-[#e2e8f0] bg-white px-4 text-xs font-semibold text-[#0f2942] hover:bg-slate-50"
                    >
                      <MessageCircle className="h-4 w-4 text-[#0d9488]" />
                      <span>Open WhatsApp Again</span>
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Edit & Preview Modal */}
      {editTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <form
            onSubmit={handleSaveEdit}
            className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold text-[#0f2942]">
                Edit Reminder — {editTarget.member.fullName}
              </h3>
              <button type="button" onClick={() => setEditTarget(null)}>
                <X className="h-5 w-5 text-[#475569]" />
              </button>
            </div>

            <div className="mt-4 space-y-3">
              <div>
                <label className="block text-sm font-medium">Scheduled Date</label>
                <input
                  type="date"
                  value={editDate}
                  onChange={(e) => setEditDate(e.target.value)}
                  className="mt-1 min-h-[44px] w-full rounded-lg border border-slate-300 px-3 text-sm"
                />
              </div>
              <div>
                <label className="block text-sm font-medium">Personalized Message</label>
                <textarea
                  rows={4}
                  required
                  minLength={5}
                  value={editMessage}
                  onChange={(e) => setEditMessage(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 p-3 text-sm"
                />
              </div>
              <label className="flex items-center gap-2 text-xs text-[#475569]">
                <input
                  type="checkbox"
                  checked={markReviewed}
                  onChange={(e) => setMarkReviewed(e.target.checked)}
                  className="h-4 w-4 accent-[#0d9488]"
                />
                <span>Mark status as Reviewed</span>
              </label>
            </div>

            <div className="mt-5 flex gap-3">
              <button
                type="button"
                onClick={() => setEditTarget(null)}
                className="min-h-[44px] flex-1 rounded-lg border border-[#e2e8f0] text-sm font-semibold text-[#475569]"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="min-h-[44px] flex-1 rounded-lg bg-[#0f2942] text-sm font-semibold text-white"
              >
                Save Draft
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
