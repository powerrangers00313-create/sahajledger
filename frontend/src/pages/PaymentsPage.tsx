import { useEffect, useState } from 'react';
import { useSearchParams, Link } from 'react-router-dom';
import {
  IndianRupee,
  Download,
  RotateCcw,
  CheckCircle2,
  Search,
  Sparkles,
  X,
} from 'lucide-react';
import { apiRequest } from '../api/client';
import { StatusBadge } from '../components/StatusBadge';
import { formatDateDDMMYYYY, formatINRFromPaise } from '../utils/format';

interface MemberOption {
  id: string;
  memberCode: string;
  fullName: string;
  mobile: string;
  advanceBalancePaise: number;
}

interface PaymentContext {
  member: {
    id: string;
    memberCode: string;
    fullName: string;
    mobile: string;
    advanceBalancePaise: number;
  };
  month: { monthNumber: number; collectionDate: string };
  installment: {
    requiredAmountPaise: number;
    paidAmountPaise: number;
    pendingAmountPaise: number;
    status: string;
  };
  previousPayments: Array<{
    id: string;
    amountPaise: number;
    allocationType: string;
    payment: {
      id: string;
      transactionRef: string;
      method: string;
      paymentDate: string;
    };
  }>;
}

interface PaymentRecord {
  id: string;
  transactionRef: string;
  totalAmountPaise: number;
  allocatedAmountPaise: number;
  advanceAmountPaise: number;
  method: 'CASH' | 'UPI' | 'BANK_TRANSFER' | 'OTHER';
  upiReference: string | null;
  notes: string | null;
  status: 'COMPLETED' | 'REVERSED';
  reversalReason: string | null;
  paymentDate: string;
  member: { id: string; memberCode: string; fullName: string; mobile: string };
  allocations: Array<{
    amountPaise: number;
    allocationType: string;
    installment: { groupMonth: { monthNumber: number } };
  }>;
}

const METHODS: Array<{ key: PaymentRecord['method']; label: string }> = [
  { key: 'CASH', label: 'Cash' },
  { key: 'UPI', label: 'UPI' },
  { key: 'BANK_TRANSFER', label: 'Bank' },
  { key: 'OTHER', label: 'Other' },
];

export function PaymentsPage() {
  const [searchParams] = useSearchParams();
  const [members, setMembers] = useState<MemberOption[]>([]);
  const [memberId, setMemberId] = useState(searchParams.get('memberId') || '');
  const [monthNumber, setMonthNumber] = useState(Number(searchParams.get('month') || 1));
  const [context, setContext] = useState<PaymentContext | null>(null);

  const [amountRupees, setAmountRupees] = useState('');
  const [method, setMethod] = useState<PaymentRecord['method']>('UPI');
  const [upiReference, setUpiReference] = useState('');
  const [notes, setNotes] = useState('');

  const [reviewOpen, setReviewOpen] = useState(false);
  const [idempotencyKey, setIdempotencyKey] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [lastPayment, setLastPayment] = useState<PaymentRecord | null>(null);

  const [advanceModalOpen, setAdvanceModalOpen] = useState(false);
  const [advanceRupees, setAdvanceRupees] = useState('');
  const [advanceNotes, setAdvanceNotes] = useState('');

  const [reverseTarget, setReverseTarget] = useState<PaymentRecord | null>(null);
  const [reverseReason, setReverseReason] = useState('');

  const [search, setSearch] = useState('');
  const [payments, setPayments] = useState<PaymentRecord[]>([]);

  const loadMembers = async () => {
    const res = await apiRequest<{ members: MemberOption[] }>('/members?filter=active');
    setMembers(res.members);
    if (!memberId && res.members.length > 0) {
      setMemberId(res.members[0].id);
    }
  };

  const loadContext = async (mId: string, mNum: number) => {
    if (!mId) return;
    const res = await apiRequest<PaymentContext>(
      `/payments/context?memberId=${encodeURIComponent(mId)}&monthNumber=${mNum}`
    );
    setContext(res);
  };

  const loadPayments = async () => {
    const qs = new URLSearchParams();
    if (search.trim()) qs.set('search', search.trim());
    const res = await apiRequest<{ payments: PaymentRecord[] }>(`/payments?${qs.toString()}`);
    setPayments(res.payments);
  };

  useEffect(() => {
    void loadMembers();
  }, []);

  useEffect(() => {
    if (memberId) {
      void loadContext(memberId, monthNumber);
    }
  }, [memberId, monthNumber]);

  useEffect(() => {
    const t = setTimeout(() => {
      void loadPayments();
    }, 150);
    return () => clearTimeout(t);
  }, [search]);

  const openReview = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    const num = Number(amountRupees);
    if (!memberId || !Number.isFinite(num) || num <= 0) {
      setFormError('Enter a valid amount greater than ₹0.');
      return;
    }
    setIdempotencyKey(crypto.randomUUID());
    setReviewOpen(true);
  };

  const confirmPayment = async () => {
    setSubmitting(true);
    setFormError(null);
    try {
      const res = await apiRequest<{ payment: PaymentRecord }>('/payments', {
        method: 'POST',
        body: JSON.stringify({
          memberId,
          monthNumber,
          amountRupees: Number(amountRupees),
          method,
          upiReference: upiReference || undefined,
          notes: notes || undefined,
          idempotencyKey,
        }),
      });
      setLastPayment(res.payment);
      setReviewOpen(false);
      setAmountRupees('');
      setUpiReference('');
      setNotes('');
      await Promise.all([loadContext(memberId, monthNumber), loadPayments(), loadMembers()]);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to record payment');
      setReviewOpen(false);
    } finally {
      setSubmitting(false);
    }
  };

  const handleAllocateAdvance = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setSubmitting(true);
    try {
      await apiRequest('/payments/allocate-advance', {
        method: 'POST',
        body: JSON.stringify({
          memberId,
          monthNumber,
          amountRupees: Number(advanceRupees),
          idempotencyKey: crypto.randomUUID(),
          notes: advanceNotes || undefined,
        }),
      });
      setAdvanceModalOpen(false);
      setAdvanceRupees('');
      setAdvanceNotes('');
      await Promise.all([loadContext(memberId, monthNumber), loadPayments(), loadMembers()]);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to allocate advance');
    } finally {
      setSubmitting(false);
    }
  };

  const handleReversePayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reverseTarget) return;
    setSubmitting(true);
    setFormError(null);
    try {
      await apiRequest(`/payments/${reverseTarget.id}/reverse`, {
        method: 'POST',
        body: JSON.stringify({ reason: reverseReason }),
      });
      setReverseTarget(null);
      setReverseReason('');
      await Promise.all([loadContext(memberId, monthNumber), loadPayments(), loadMembers()]);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to reverse payment');
    } finally {
      setSubmitting(false);
    }
  };

  const pendingRupees = context ? context.installment.pendingAmountPaise / 100 : 0;
  const enteredPaise = Math.round((Number(amountRupees) || 0) * 100);
  const previewAdvancePaise =
    context && enteredPaise > context.installment.pendingAmountPaise
      ? enteredPaise - context.installment.pendingAmountPaise
      : 0;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-[#0f2942]">Payments</h1>
        <p className="text-sm text-[#475569]">
          Record Cash, UPI, or Bank payments, manage advances, and download receipts
        </p>
      </div>

      {lastPayment && (
        <div className="flex flex-col gap-3 rounded-xl border border-[#a7f3d0] bg-[#ecfdf5] p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3">
            <CheckCircle2 className="h-5 w-5 shrink-0 text-[#059669]" />
            <div>
              <div className="text-sm font-bold text-[#0f172a]">
                Payment Recorded: {formatINRFromPaise(lastPayment.totalAmountPaise)}
              </div>
              <div className="num-tabular text-xs text-[#475569]">
                TXN: {lastPayment.transactionRef} • {lastPayment.member.fullName}
              </div>
            </div>
          </div>
          <a
            href={`/api/payments/${lastPayment.id}/receipt`}
            className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg bg-[#059669] px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
          >
            <Download className="h-4 w-4" />
            <span>Download Receipt (PDF)</span>
          </a>
        </div>
      )}

      {formError && (
        <div className="rounded-xl border border-[#fecdd3] bg-[#fff1f2] p-3 text-sm text-[#e11d48]">
          {formError}
        </div>
      )}

      {/* Quick Payment Entry Card */}
      <form
        onSubmit={openReview}
        className="space-y-5 rounded-xl border border-[#e2e8f0] bg-white p-4 sm:p-6"
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="block text-sm font-semibold text-[#0f2942]">1. Select Member</label>
            <select
              value={memberId}
              onChange={(e) => setMemberId(e.target.value)}
              className="mt-1.5 min-h-[48px] w-full rounded-lg border border-slate-300 bg-white px-3 text-sm font-medium focus:border-[#0d9488] focus:outline-none"
            >
              {members.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.fullName} ({m.memberCode})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-sm font-semibold text-[#0f2942]">
              2. Installment Month
            </label>
            <select
              value={monthNumber}
              onChange={(e) => setMonthNumber(Number(e.target.value))}
              className="mt-1.5 min-h-[48px] w-full rounded-lg border border-slate-300 bg-white px-3 text-sm font-medium focus:border-[#0d9488] focus:outline-none"
            >
              {Array.from({ length: 20 }, (_, i) => i + 1).map((m) => (
                <option key={m} value={m}>
                  Month {m}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Live Balance Strip */}
        {context && (
          <div className="rounded-xl border border-[#e2e8f0] bg-[#f8fafc] p-4">
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div>
                <div className="text-xs text-[#475569]">Required</div>
                <div className="num-tabular text-base font-bold text-[#0f2942]">
                  {formatINRFromPaise(context.installment.requiredAmountPaise)}
                </div>
              </div>
              <div>
                <div className="text-xs text-[#475569]">Already Paid</div>
                <div className="num-tabular text-base font-bold text-[#059669]">
                  {formatINRFromPaise(context.installment.paidAmountPaise)}
                </div>
              </div>
              <div>
                <div className="text-xs text-[#475569]">Pending Balance</div>
                <div className="num-tabular text-base font-bold text-[#e11d48]">
                  {formatINRFromPaise(context.installment.pendingAmountPaise)}
                </div>
              </div>
              <div>
                <div className="text-xs text-[#475569]">Unallocated Advance</div>
                <div className="num-tabular text-base font-bold text-sky-700">
                  {formatINRFromPaise(context.member.advanceBalancePaise)}
                </div>
              </div>
            </div>

            {context.member.advanceBalancePaise > 0 && context.installment.pendingAmountPaise > 0 && (
              <div className="mt-3 flex items-center justify-between border-t border-slate-200 pt-3">
                <span className="text-xs text-[#475569]">
                  Member has unallocated advance available.
                </span>
                <button
                  type="button"
                  onClick={() => {
                    const maxAlloc = Math.min(
                      context.member.advanceBalancePaise,
                      context.installment.pendingAmountPaise
                    );
                    setAdvanceRupees(String(maxAlloc / 100));
                    setAdvanceModalOpen(true);
                  }}
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-sky-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-sky-700"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  <span>Allocate Advance</span>
                </button>
              </div>
            )}

            {context.previousPayments.length > 0 && (
              <div className="mt-3 border-t border-slate-200 pt-2.5 text-xs text-[#475569]">
                <span className="font-semibold text-[#0f172a]">Previous Payments: </span>
                {context.previousPayments
                  .map(
                    (pp) =>
                      `${formatINRFromPaise(pp.amountPaise)} (${pp.payment.method}, ${formatDateDDMMYYYY(
                        pp.payment.paymentDate
                      )})`
                  )
                  .join(' • ')}
              </div>
            )}
          </div>
        )}

        {/* Amount Input + Quick Tap Chips */}
        <div>
          <label className="block text-sm font-semibold text-[#0f2942]">
            3. Amount Received (₹)
          </label>
          <input
            type="number"
            min={1}
            step={1}
            required
            value={amountRupees}
            onChange={(e) => setAmountRupees(e.target.value)}
            placeholder="Enter amount in ₹"
            className="num-tabular mt-1.5 min-h-[48px] w-full rounded-lg border border-slate-300 px-3.5 text-base font-semibold focus:border-[#0d9488] focus:outline-none"
          />
          <div className="mt-2 flex flex-wrap gap-2">
            {pendingRupees > 0 && (
              <button
                type="button"
                onClick={() => setAmountRupees(String(pendingRupees))}
                className="min-h-[40px] rounded-lg border border-[#0d9488] bg-[#ecfdf5] px-3 py-1.5 text-xs font-semibold text-[#059669]"
              >
                Full Pending (₹{pendingRupees})
              </button>
            )}
            {[1000, 1500, 2000, 5000].map((amt) => (
              <button
                key={amt}
                type="button"
                onClick={() => setAmountRupees(String(amt))}
                className="num-tabular min-h-[40px] rounded-lg border border-[#e2e8f0] bg-white px-3 py-1.5 text-xs font-semibold text-[#0f2942] hover:bg-slate-50"
              >
                ₹{amt.toLocaleString('en-IN')}
              </button>
            ))}
          </div>
          {previewAdvancePaise > 0 && context && (
            <p className="mt-2 text-xs font-medium text-sky-700">
              {formatINRFromPaise(context.installment.pendingAmountPaise)} will pay Month{' '}
              {monthNumber}, and {formatINRFromPaise(previewAdvancePaise)} will be saved separately
              as Unallocated Advance.
            </p>
          )}
        </div>

        {/* Payment Method Pills */}
        <div>
          <label className="block text-sm font-semibold text-[#0f2942]">4. Payment Method</label>
          <div className="mt-1.5 grid grid-cols-4 gap-2">
            {METHODS.map((m) => (
              <button
                key={m.key}
                type="button"
                onClick={() => setMethod(m.key)}
                className={`min-h-[48px] rounded-lg border text-sm font-semibold transition-colors ${
                  method === m.key
                    ? 'border-[#0f2942] bg-[#0f2942] text-white'
                    : 'border-[#e2e8f0] bg-white text-[#475569] hover:bg-slate-50'
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="block text-sm font-medium text-[#0f172a]">
              Reference / UTR ID (Optional)
            </label>
            <input
              type="text"
              value={upiReference}
              onChange={(e) => setUpiReference(e.target.value)}
              placeholder="e.g. UPI/4123456789"
              className="mt-1 min-h-[44px] w-full rounded-lg border border-slate-300 px-3 text-sm"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-[#0f172a]">Notes (Optional)</label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Any collector note..."
              className="mt-1 min-h-[44px] w-full rounded-lg border border-slate-300 px-3 text-sm"
            />
          </div>
        </div>

        <button
          type="submit"
          className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-lg bg-[#0d9488] px-6 text-base font-semibold text-white shadow-sm hover:bg-teal-700"
        >
          <IndianRupee className="h-5 w-5" />
          <span>Review & Confirm Payment</span>
        </button>
      </form>

      {/* Recent Payments History */}
      <div className="space-y-4 rounded-xl border border-[#e2e8f0] bg-white p-4 sm:p-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <h2 className="text-lg font-bold text-[#0f2942]">Payment History</h2>
          <div className="relative w-full sm:w-72">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#475569]" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search TXN ID, member, UTR..."
              className="min-h-[44px] w-full rounded-lg border border-slate-300 pl-9 pr-3 text-sm"
            />
          </div>
        </div>

        {payments.length === 0 ? (
          <p className="py-6 text-center text-sm text-[#475569]">No payments recorded yet.</p>
        ) : (
          <div className="divide-y divide-slate-100">
            {payments.map((p) => (
              <div
                key={p.id}
                className="flex flex-col gap-3 py-3.5 sm:flex-row sm:items-center sm:justify-between"
              >
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Link
                      to={`/members/${p.member.id}`}
                      className="text-sm font-bold text-[#0f172a] hover:text-[#0d9488]"
                    >
                      {p.member.fullName}
                    </Link>
                    <span className="num-tabular text-xs font-semibold text-[#0f2942]">
                      {p.transactionRef}
                    </span>
                    <StatusBadge
                      variant={p.status === 'COMPLETED' ? 'paid' : 'unpaid'}
                      label={p.status}
                    />
                  </div>
                  <div className="mt-0.5 text-xs text-[#475569]">
                    {p.method} • {formatDateDDMMYYYY(p.paymentDate)}
                    {p.allocations.length > 0 &&
                      ` • Month ${p.allocations[0].installment.groupMonth.monthNumber}`}
                    {p.advanceAmountPaise > 0 &&
                      ` • Advance: ${formatINRFromPaise(p.advanceAmountPaise)}`}
                    {p.reversalReason && ` • Reason: ${p.reversalReason}`}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <span className="num-tabular mr-2 text-base font-bold text-[#0f2942]">
                    {formatINRFromPaise(p.totalAmountPaise)}
                  </span>
                  <a
                    href={`/api/payments/${p.id}/receipt`}
                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-[#e2e8f0] px-3 py-1.5 text-xs font-semibold text-[#0f2942] hover:bg-slate-50"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>Receipt</span>
                  </a>
                  {p.status === 'COMPLETED' && (
                    <button
                      type="button"
                      onClick={() => {
                        setReverseTarget(p);
                        setReverseReason('');
                      }}
                      className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-[#fecdd3] bg-[#fff1f2] px-3 py-1.5 text-xs font-semibold text-[#e11d48]"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      <span>Reverse</span>
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Confirm Payment Modal */}
      {reviewOpen && context && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl">
            <h3 className="text-lg font-bold text-[#0f2942]">Confirm Payment</h3>
            <div className="mt-4 space-y-2 rounded-xl bg-[#f8fafc] p-4 text-sm">
              <div className="flex justify-between">
                <span className="text-[#475569]">Member</span>
                <span className="font-semibold text-[#0f172a]">{context.member.fullName}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#475569]">Month</span>
                <span className="font-semibold text-[#0f172a]">Month {monthNumber}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#475569]">Amount</span>
                <span className="num-tabular text-base font-bold text-[#059669]">
                  ₹{Number(amountRupees).toLocaleString('en-IN')}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#475569]">Method</span>
                <span className="font-semibold text-[#0f172a]">{method}</span>
              </div>
            </div>
            <div className="mt-5 flex gap-3">
              <button
                type="button"
                onClick={() => setReviewOpen(false)}
                className="min-h-[48px] flex-1 rounded-lg border border-[#e2e8f0] text-sm font-semibold text-[#475569]"
              >
                Edit
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={confirmPayment}
                className="min-h-[48px] flex-1 rounded-lg bg-[#0d9488] text-sm font-semibold text-white hover:bg-teal-700 disabled:opacity-50"
              >
                {submitting ? 'Saving...' : 'Confirm & Save'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Allocate Advance Modal */}
      {advanceModalOpen && context && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <form
            onSubmit={handleAllocateAdvance}
            className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold text-[#0f2942]">Allocate Advance to Month {monthNumber}</h3>
              <button type="button" onClick={() => setAdvanceModalOpen(false)}>
                <X className="h-5 w-5 text-[#475569]" />
              </button>
            </div>
            <p className="mt-2 text-xs text-[#475569]">
              Available Advance: {formatINRFromPaise(context.member.advanceBalancePaise)} • Pending
              for Month {monthNumber}: {formatINRFromPaise(context.installment.pendingAmountPaise)}
            </p>
            <div className="mt-4 space-y-3">
              <div>
                <label className="block text-sm font-medium">Amount to Allocate (₹)</label>
                <input
                  type="number"
                  required
                  min={1}
                  value={advanceRupees}
                  onChange={(e) => setAdvanceRupees(e.target.value)}
                  className="num-tabular mt-1 min-h-[44px] w-full rounded-lg border border-slate-300 px-3 text-sm"
                />
              </div>
              <div>
                <label className="block text-sm font-medium">Notes (Optional)</label>
                <input
                  type="text"
                  value={advanceNotes}
                  onChange={(e) => setAdvanceNotes(e.target.value)}
                  className="mt-1 min-h-[44px] w-full rounded-lg border border-slate-300 px-3 text-sm"
                />
              </div>
            </div>
            <div className="mt-5 flex gap-3">
              <button
                type="button"
                onClick={() => setAdvanceModalOpen(false)}
                className="min-h-[44px] flex-1 rounded-lg border border-[#e2e8f0] text-sm font-semibold text-[#475569]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="min-h-[44px] flex-1 rounded-lg bg-sky-600 text-sm font-semibold text-white"
              >
                {submitting ? 'Allocating...' : 'Allocate Advance'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Reverse Payment Modal */}
      {reverseTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <form
            onSubmit={handleReversePayment}
            className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl"
          >
            <h3 className="text-lg font-bold text-[#e11d48]">Reverse Payment</h3>
            <p className="mt-1 text-xs text-[#475569]">
              Reversing {reverseTarget.transactionRef} (
              {formatINRFromPaise(reverseTarget.totalAmountPaise)}) preserves the original record in
              audit history and recalculates the member's balance.
            </p>
            <div className="mt-4">
              <label className="block text-sm font-medium">Reversal Reason *</label>
              <textarea
                required
                minLength={3}
                rows={2}
                value={reverseReason}
                onChange={(e) => setReverseReason(e.target.value)}
                placeholder="e.g. Wrong member selected or duplicate entry"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div className="mt-5 flex gap-3">
              <button
                type="button"
                onClick={() => setReverseTarget(null)}
                className="min-h-[44px] flex-1 rounded-lg border border-[#e2e8f0] text-sm font-semibold text-[#475569]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="min-h-[44px] flex-1 rounded-lg bg-[#e11d48] text-sm font-semibold text-white"
              >
                {submitting ? 'Reversing...' : 'Confirm Reversal'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
