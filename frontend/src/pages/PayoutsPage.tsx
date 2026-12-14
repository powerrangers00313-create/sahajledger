import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Wallet, UserCheck, Download, CheckCircle2, X } from 'lucide-react';
import { apiRequest } from '../api/client';
import { StatusBadge } from '../components/StatusBadge';
import { formatDateDDMMYYYY, formatINRFromPaise } from '../utils/format';

interface MemberOption {
  id: string;
  memberCode: string;
  fullName: string;
  mobile: string;
  assignedPayoutMonth: number | null;
  hasReceivedPayout: boolean;
  confirmedPayoutMonth: number | null;
}

interface PayoutItem {
  id: string;
  expectedAmountPaise: number;
  actualAmountPaise: number | null;
  status: 'UNASSIGNED' | 'ASSIGNED' | 'CONFIRMED';
  groupMonth: {
    monthNumber: number;
    collectionDate: string;
    status: string;
  };
  assignedMember: { id: string; memberCode: string; fullName: string; mobile: string } | null;
  confirmedMember: { id: string; memberCode: string; fullName: string; mobile: string } | null;
  payoutTransaction: {
    id: string;
    receiptNumber: string;
    amountPaise: number;
    method: string;
    reference: string | null;
    paidAt: string;
  } | null;
}

interface PayoutsResponse {
  group: { id: string; name: string; durationMonths: number };
  payouts: PayoutItem[];
  members: MemberOption[];
}

type PayoutFilter = 'ALL' | 'UNASSIGNED' | 'ASSIGNED' | 'CONFIRMED';

export function PayoutsPage() {
  const [data, setData] = useState<PayoutsResponse | null>(null);
  const [filter, setFilter] = useState<PayoutFilter>('ALL');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [assignTarget, setAssignTarget] = useState<PayoutItem | null>(null);
  const [assignMemberId, setAssignMemberId] = useState('');

  const [confirmTarget, setConfirmTarget] = useState<PayoutItem | null>(null);
  const [confirmMemberId, setConfirmMemberId] = useState('');
  const [actualRupees, setActualRupees] = useState('');
  const [method, setMethod] = useState<'CASH' | 'UPI' | 'BANK_TRANSFER' | 'OTHER'>('BANK_TRANSFER');
  const [reference, setReference] = useState('');
  const [notes, setNotes] = useState('');
  const [idempotencyKey, setIdempotencyKey] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const loadPayouts = async () => {
    setLoading(true);
    try {
      const res = await apiRequest<PayoutsResponse>('/payouts');
      setData(res);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadPayouts();
  }, []);

  const openAssign = (p: PayoutItem) => {
    setError(null);
    setAssignTarget(p);
    setAssignMemberId(p.assignedMember?.id ?? '');
  };

  const handleAssignSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!assignTarget) return;
    setSubmitting(true);
    setError(null);
    try {
      await apiRequest(`/payouts/${assignTarget.groupMonth.monthNumber}/assign`, {
        method: 'POST',
        body: JSON.stringify({ memberId: assignMemberId || null }),
      });
      setAssignTarget(null);
      await loadPayouts();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to assign recipient');
    } finally {
      setSubmitting(false);
    }
  };

  const openConfirm = (p: PayoutItem) => {
    setError(null);
    setConfirmTarget(p);
    setConfirmMemberId(p.assignedMember?.id ?? '');
    setActualRupees(String(p.expectedAmountPaise / 100));
    setMethod('BANK_TRANSFER');
    setReference('');
    setNotes('');
    setIdempotencyKey(crypto.randomUUID());
  };

  const handleConfirmSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!confirmTarget) return;
    setSubmitting(true);
    setError(null);
    try {
      await apiRequest(`/payouts/${confirmTarget.groupMonth.monthNumber}/confirm`, {
        method: 'POST',
        body: JSON.stringify({
          memberId: confirmMemberId,
          actualAmountRupees: Number(actualRupees),
          method,
          reference: reference || undefined,
          notes: notes || undefined,
          idempotencyKey,
        }),
      });
      setConfirmTarget(null);
      await loadPayouts();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to confirm payout');
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return <div className="py-12 text-center text-sm text-[#475569]">Loading payouts...</div>;
  }

  if (!data) {
    return null;
  }

  const confirmedCount = data.payouts.filter((p) => p.status === 'CONFIRMED').length;
  const awaitingMembers = data.members.filter((m) => !m.hasReceivedPayout);
  const filteredPayouts = data.payouts.filter(
    (p) => filter === 'ALL' || p.status === filter
  );

  const badgeForPayout = (status: PayoutItem['status']) => {
    if (status === 'CONFIRMED') return <StatusBadge variant="paid" label="Confirmed" />;
    if (status === 'ASSIGNED') return <StatusBadge variant="partial" label="Assigned" />;
    return <StatusBadge variant="neutral" label="Unassigned" />;
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold text-[#0f2942]">Payouts</h1>
        <p className="text-sm text-[#475569]">
          Assign payout months and confirm disbursements • {data.group.name}
        </p>
      </div>

      {/* Summary Strip */}
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
        <div className="rounded-xl border border-[#e2e8f0] bg-white p-4">
          <div className="text-xs text-[#475569]">Confirmed Payouts</div>
          <div className="num-tabular mt-1 text-2xl font-bold text-[#059669]">
            {confirmedCount} / {data.payouts.length}
          </div>
        </div>
        <div className="rounded-xl border border-[#e2e8f0] bg-white p-4">
          <div className="text-xs text-[#475569]">Members Awaiting Payout</div>
          <div className="num-tabular mt-1 text-2xl font-bold text-[#0f2942]">
            {awaitingMembers.length}
          </div>
        </div>
        <div className="col-span-2 rounded-xl border border-[#e2e8f0] bg-white p-4 sm:col-span-1">
          <div className="text-xs text-[#475569]">Rule Reminder</div>
          <div className="mt-1 text-xs font-medium text-[#475569]">
            Only <span className="font-semibold text-[#0f2942]">confirmed</span> payouts increase
            next month's installment.
          </div>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-[#fecdd3] bg-[#fff1f2] p-3 text-sm text-[#e11d48]">
          {error}
        </div>
      )}

      {/* Filter Chips */}
      <div className="flex gap-2 overflow-x-auto pb-1">
        {(
          [
            { key: 'ALL', label: 'All Months' },
            { key: 'ASSIGNED', label: 'Assigned' },
            { key: 'UNASSIGNED', label: 'Unassigned' },
            { key: 'CONFIRMED', label: 'Confirmed' },
          ] as Array<{ key: PayoutFilter; label: string }>
        ).map((f) => (
          <button
            key={f.key}
            onClick={() => setFilter(f.key)}
            className={`min-h-[44px] shrink-0 rounded-lg px-4 text-xs font-semibold ${
              filter === f.key
                ? 'bg-[#0f2942] text-white'
                : 'border border-[#e2e8f0] bg-white text-[#475569]'
            }`}
          >
            {f.label}
          </button>
        ))}
      </div>

      {/* Mobile Cards + Desktop Grid */}
      <div className="grid gap-4 md:grid-cols-2">
        {filteredPayouts.map((p) => {
          const recipient = p.confirmedMember ?? p.assignedMember;
          return (
            <div
              key={p.id}
              className="rounded-xl border border-[#e2e8f0] bg-white p-4 shadow-sm sm:p-5"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="text-base font-bold text-[#0f2942]">
                    Month {p.groupMonth.monthNumber}
                  </div>
                  <div className="num-tabular text-xs text-[#475569]">
                    {formatDateDDMMYYYY(p.groupMonth.collectionDate)}
                  </div>
                </div>
                {badgeForPayout(p.status)}
              </div>

              <div className="mt-3 grid grid-cols-2 gap-3 rounded-lg bg-[#f8fafc] p-3">
                <div>
                  <div className="text-[11px] text-[#475569]">Expected Payout</div>
                  <div className="num-tabular text-base font-bold text-[#0f2942]">
                    {formatINRFromPaise(p.expectedAmountPaise)}
                  </div>
                </div>
                <div>
                  <div className="text-[11px] text-[#475569]">
                    {p.status === 'CONFIRMED' ? 'Actual Paid' : 'Recipient'}
                  </div>
                  {p.status === 'CONFIRMED' && p.actualAmountPaise !== null ? (
                    <div className="num-tabular text-base font-bold text-[#059669]">
                      {formatINRFromPaise(p.actualAmountPaise)}
                    </div>
                  ) : (
                    <div className="text-sm font-semibold text-[#0f172a]">
                      {recipient ? recipient.fullName : 'Not assigned'}
                    </div>
                  )}
                </div>
              </div>

              {recipient && (
                <div className="mt-2.5 text-xs text-[#475569]">
                  Recipient:{' '}
                  <Link
                    to={`/members/${recipient.id}`}
                    className="font-semibold text-[#0f172a] hover:text-[#0d9488]"
                  >
                    {recipient.fullName} ({recipient.memberCode})
                  </Link>
                </div>
              )}

              {p.payoutTransaction && (
                <div className="num-tabular mt-1 text-xs text-[#475569]">
                  Receipt: {p.payoutTransaction.receiptNumber} • {p.payoutTransaction.method} •{' '}
                  {formatDateDDMMYYYY(p.payoutTransaction.paidAt)}
                </div>
              )}

              <div className="mt-4 flex flex-wrap gap-2">
                {p.status === 'CONFIRMED' ? (
                  <a
                    href={`/api/payouts/${p.groupMonth.monthNumber}/receipt`}
                    className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-lg border border-[#e2e8f0] bg-white px-4 text-xs font-semibold text-[#0f2942] hover:bg-slate-50"
                  >
                    <Download className="h-4 w-4" />
                    <span>Download Payout Receipt</span>
                  </a>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={() => openAssign(p)}
                      className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-lg border border-[#e2e8f0] bg-white px-3 text-xs font-semibold text-[#0f2942] hover:bg-slate-50"
                    >
                      <UserCheck className="h-4 w-4" />
                      <span>{p.assignedMember ? 'Change' : 'Assign'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => openConfirm(p)}
                      className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-lg bg-[#0d9488] px-4 text-xs font-semibold text-white hover:bg-teal-700"
                    >
                      <CheckCircle2 className="h-4 w-4" />
                      <span>Confirm Payout</span>
                    </button>
                  </>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Assign Recipient Modal */}
      {assignTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <form
            onSubmit={handleAssignSubmit}
            className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold text-[#0f2942]">
                Assign Month {assignTarget.groupMonth.monthNumber} Recipient
              </h3>
              <button type="button" onClick={() => setAssignTarget(null)}>
                <X className="h-5 w-5 text-[#475569]" />
              </button>
            </div>
            <div className="mt-4">
              <label className="block text-sm font-medium">Select Eligible Member</label>
              <select
                value={assignMemberId}
                onChange={(e) => setAssignMemberId(e.target.value)}
                className="mt-1.5 min-h-[48px] w-full rounded-lg border border-slate-300 bg-white px-3 text-sm"
              >
                <option value="">-- Unassigned --</option>
                {awaitingMembers.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.fullName} ({m.memberCode})
                    {m.assignedPayoutMonth &&
                    m.assignedPayoutMonth !== assignTarget.groupMonth.monthNumber
                      ? ` [Assigned M${m.assignedPayoutMonth}]`
                      : ''}
                  </option>
                ))}
              </select>
            </div>
            <div className="mt-5 flex gap-3">
              <button
                type="button"
                onClick={() => setAssignTarget(null)}
                className="min-h-[44px] flex-1 rounded-lg border border-[#e2e8f0] text-sm font-semibold text-[#475569]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="min-h-[44px] flex-1 rounded-lg bg-[#0f2942] text-sm font-semibold text-white"
              >
                {submitting ? 'Saving...' : 'Save Assignment'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Confirm Payout Modal */}
      {confirmTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <form
            onSubmit={handleConfirmSubmit}
            className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold text-[#0f2942]">
                Confirm Month {confirmTarget.groupMonth.monthNumber} Payout
              </h3>
              <button type="button" onClick={() => setConfirmTarget(null)}>
                <X className="h-5 w-5 text-[#475569]" />
              </button>
            </div>

            <div className="mt-3 rounded-lg bg-[#f8fafc] p-3 text-xs text-[#475569]">
              Expected Payout:{' '}
              <span className="num-tabular font-bold text-[#0f2942]">
                {formatINRFromPaise(confirmTarget.expectedAmountPaise)}
              </span>
            </div>

            <div className="mt-4 space-y-3">
              <div>
                <label className="block text-sm font-medium">Recipient *</label>
                <select
                  required
                  value={confirmMemberId}
                  onChange={(e) => setConfirmMemberId(e.target.value)}
                  className="mt-1 min-h-[44px] w-full rounded-lg border border-slate-300 bg-white px-3 text-sm"
                >
                  <option value="">-- Select Member --</option>
                  {awaitingMembers.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.fullName} ({m.memberCode})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium">Actual Payout Amount (₹) *</label>
                <input
                  type="number"
                  required
                  min={1}
                  value={actualRupees}
                  onChange={(e) => setActualRupees(e.target.value)}
                  className="num-tabular mt-1 min-h-[44px] w-full rounded-lg border border-slate-300 px-3 text-sm font-semibold"
                />
              </div>

              <div>
                <label className="block text-sm font-medium">Payment Method *</label>
                <select
                  value={method}
                  onChange={(e) =>
                    setMethod(e.target.value as 'CASH' | 'UPI' | 'BANK_TRANSFER' | 'OTHER')
                  }
                  className="mt-1 min-h-[44px] w-full rounded-lg border border-slate-300 bg-white px-3 text-sm"
                >
                  <option value="BANK_TRANSFER">Bank Transfer</option>
                  <option value="UPI">UPI</option>
                  <option value="CASH">Cash</option>
                  <option value="OTHER">Other</option>
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium">Transaction Reference</label>
                <input
                  type="text"
                  value={reference}
                  onChange={(e) => setReference(e.target.value)}
                  placeholder="UTR / Cheque / Bank Ref"
                  className="mt-1 min-h-[44px] w-full rounded-lg border border-slate-300 px-3 text-sm"
                />
              </div>

              <div>
                <label className="block text-sm font-medium">Notes</label>
                <input
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="mt-1 min-h-[44px] w-full rounded-lg border border-slate-300 px-3 text-sm"
                />
              </div>
            </div>

            <div className="mt-5 flex gap-3">
              <button
                type="button"
                onClick={() => setConfirmTarget(null)}
                className="min-h-[48px] flex-1 rounded-lg border border-[#e2e8f0] text-sm font-semibold text-[#475569]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="inline-flex min-h-[48px] flex-1 items-center justify-center gap-1.5 rounded-lg bg-[#0d9488] text-sm font-semibold text-white"
              >
                <Wallet className="h-4 w-4" />
                <span>{submitting ? 'Confirming...' : 'Confirm Payout'}</span>
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
