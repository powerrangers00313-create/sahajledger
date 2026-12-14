import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, IndianRupee, Phone, MapPin, Calendar, Download } from 'lucide-react';
import { apiRequest } from '../api/client';
import { StatusBadge } from '../components/StatusBadge';
import { formatDateDDMMYYYY, formatINRFromPaise } from '../utils/format';

interface MemberProfileData {
  member: {
    id: string;
    memberCode: string;
    fullName: string;
    mobile: string;
    address: string | null;
    joiningDate: string;
    assignedPayoutMonth: number | null;
    hasReceivedPayout: boolean;
    confirmedPayoutMonth: number | null;
    notes: string | null;
    isArchived: boolean;
    isDemo: boolean;
  };
  summary: {
    currentInstallmentPaise: number;
    totalContributedPaise: number;
    completedInstallmentsCount: number;
    totalPendingBalancePaise: number;
    advanceBalancePaise: number;
  };
  installments: Array<{
    id: string;
    requiredAmountPaise: number;
    paidAmountPaise: number;
    status: string;
    groupMonth: { monthNumber: number; collectionDate: string; status: string };
  }>;
  payments: Array<{
    id: string;
    transactionRef: string;
    totalAmountPaise: number;
    method: string;
    status: string;
    paymentDate: string;
  }>;
  payoutTransactions: Array<{
    id: string;
    receiptNumber: string;
    amountPaise: number;
    method: string;
    paidAt: string;
    payout: { groupMonth: { monthNumber: number } };
  }>;
  transactions: Array<{
    id: string;
    type: string;
    amountPaise: number;
    direction: string;
    description: string;
    occurredAt: string;
  }>;
}

export function MemberProfilePage() {
  const { id } = useParams<{ id: string }>();
  const [data, setData] = useState<MemberProfileData | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!id) return;
    apiRequest<MemberProfileData>(`/members/${id}`)
      .then(setData)
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [id]);

  if (loading) {
    return <div className="py-12 text-center text-sm text-[#475569]">Loading member profile...</div>;
  }

  if (!data) {
    return (
      <div className="rounded-xl border border-[#e2e8f0] bg-white p-6 text-sm text-[#475569]">
        Member not found.
      </div>
    );
  }

  const { member, summary, installments, payments, payoutTransactions } = data;

  return (
    <div className="space-y-6">
      {/* Top Bar */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <Link
            to="/members"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0d9488] hover:underline"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Back to Members</span>
          </Link>
          <div className="mt-1 flex flex-wrap items-center gap-2.5">
            <h1 className="text-2xl font-bold text-[#0f2942]">{member.fullName}</h1>
            <span className="num-tabular rounded-full border border-[#e2e8f0] bg-white px-2.5 py-0.5 text-xs font-semibold text-[#0f2942]">
              {member.memberCode}
            </span>
            {member.hasReceivedPayout ? (
              <StatusBadge
                variant="paid"
                label={`Payout Confirmed (Month ${member.confirmedPayoutMonth})`}
              />
            ) : member.assignedPayoutMonth ? (
              <StatusBadge
                variant="partial"
                label={`Assigned Payout: Month ${member.assignedPayoutMonth}`}
              />
            ) : (
              <StatusBadge variant="neutral" label="Awaiting Payout" />
            )}
          </div>
        </div>

        <Link
          to={`/payments?memberId=${member.id}`}
          className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-lg bg-[#0d9488] px-5 py-2.5 text-sm font-semibold text-white hover:bg-teal-700"
        >
          <IndianRupee className="h-4 w-4" />
          <span>Record Payment</span>
        </Link>
      </div>

      {/* Personal Details Card */}
      <div className="rounded-xl border border-[#e2e8f0] bg-white p-5">
        <div className="grid gap-4 sm:grid-cols-3">
          <div className="flex items-center gap-2.5 text-sm text-[#475569]">
            <Phone className="h-4 w-4 text-[#0f2942]" />
            <span className="num-tabular font-medium text-[#0f172a]">{member.mobile}</span>
          </div>
          <div className="flex items-center gap-2.5 text-sm text-[#475569]">
            <MapPin className="h-4 w-4 text-[#0f2942]" />
            <span>{member.address || 'No address recorded'}</span>
          </div>
          <div className="flex items-center gap-2.5 text-sm text-[#475569]">
            <Calendar className="h-4 w-4 text-[#0f2942]" />
            <span>
              Joined{' '}
              <span className="num-tabular font-medium text-[#0f172a]">
                {formatDateDDMMYYYY(member.joiningDate)}
              </span>
            </span>
          </div>
        </div>
        {member.notes && (
          <p className="mt-3 border-t border-slate-100 pt-3 text-xs text-[#475569]">
            Notes: {member.notes}
          </p>
        )}
      </div>

      {/* Financial Metric Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <div className="rounded-xl border border-[#e2e8f0] bg-white p-4">
          <div className="text-xs font-medium text-[#475569]">Current Installment</div>
          <div className="num-tabular mt-1 text-xl font-bold text-[#0f2942]">
            {formatINRFromPaise(summary.currentInstallmentPaise)}
          </div>
        </div>
        <div className="rounded-xl border border-[#e2e8f0] bg-white p-4">
          <div className="text-xs font-medium text-[#475569]">Total Contributed</div>
          <div className="num-tabular mt-1 text-xl font-bold text-[#059669]">
            {formatINRFromPaise(summary.totalContributedPaise)}
          </div>
        </div>
        <div className="rounded-xl border border-[#e2e8f0] bg-white p-4">
          <div className="text-xs font-medium text-[#475569]">Installments Completed</div>
          <div className="num-tabular mt-1 text-xl font-bold text-[#0f2942]">
            {summary.completedInstallmentsCount}
          </div>
        </div>
        <div className="rounded-xl border border-[#e2e8f0] bg-white p-4">
          <div className="text-xs font-medium text-[#475569]">Pending Balance</div>
          <div className="num-tabular mt-1 text-xl font-bold text-[#e11d48]">
            {formatINRFromPaise(summary.totalPendingBalancePaise)}
          </div>
        </div>
        <div className="rounded-xl border border-[#e2e8f0] bg-white p-4">
          <div className="text-xs font-medium text-[#475569]">Advance Balance</div>
          <div className="num-tabular mt-1 text-xl font-bold text-sky-700">
            {formatINRFromPaise(summary.advanceBalancePaise)}
          </div>
        </div>
      </div>

      {/* Ledger & History */}
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="rounded-xl border border-[#e2e8f0] bg-white p-5">
          <h2 className="text-base font-semibold text-[#0f2942]">Monthly Installment Ledger</h2>
          {installments.length === 0 ? (
            <p className="mt-4 text-sm text-[#475569]">No monthly installments generated yet.</p>
          ) : (
            <div className="mt-4 overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-[#e2e8f0] text-xs text-[#475569]">
                  <tr>
                    <th className="py-2">Month</th>
                    <th className="py-2">Required</th>
                    <th className="py-2">Paid</th>
                    <th className="py-2">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {installments.map((inst) => (
                    <tr key={inst.id}>
                      <td className="num-tabular py-2.5 font-medium">
                        Month {inst.groupMonth.monthNumber} (
                        {formatDateDDMMYYYY(inst.groupMonth.collectionDate)})
                      </td>
                      <td className="num-tabular py-2.5">
                        {formatINRFromPaise(inst.requiredAmountPaise)}
                      </td>
                      <td className="num-tabular py-2.5">
                        {formatINRFromPaise(inst.paidAmountPaise)}
                      </td>
                      <td className="py-2.5">
                        <StatusBadge
                          variant={
                            inst.status === 'PAID' || inst.status === 'ADVANCE_PAID'
                              ? 'paid'
                              : inst.status === 'PARTIAL'
                              ? 'partial'
                              : 'unpaid'
                          }
                          label={inst.status}
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="rounded-xl border border-[#e2e8f0] bg-white p-5">
          <h2 className="text-base font-semibold text-[#0f2942]">Payment & Payout History</h2>
          {payments.length === 0 && payoutTransactions.length === 0 ? (
            <p className="mt-4 text-sm text-[#475569]">No payments or payouts recorded yet.</p>
          ) : (
            <div className="mt-4 divide-y divide-slate-100">
              {payments.map((p) => (
                <div key={p.id} className="flex items-center justify-between py-3">
                  <div>
                    <div className="num-tabular text-sm font-semibold text-[#0f172a]">
                      {p.transactionRef}
                    </div>
                    <div className="text-xs text-[#475569]">
                      {p.method} • {formatDateDDMMYYYY(p.paymentDate)}
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    <div className="text-right">
                      <div className="num-tabular text-sm font-bold text-[#059669]">
                        {formatINRFromPaise(p.totalAmountPaise)}
                      </div>
                      <StatusBadge
                        variant={p.status === 'COMPLETED' ? 'paid' : 'unpaid'}
                        label={p.status}
                      />
                    </div>
                    <a
                      href={`/api/payments/${p.id}/receipt`}
                      className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-[#e2e8f0] px-2.5 py-1 text-xs font-semibold text-[#0f2942] hover:bg-slate-50"
                    >
                      <Download className="h-3.5 w-3.5" />
                      <span>Receipt</span>
                    </a>
                  </div>
                </div>
              ))}
              {payoutTransactions.map((pt) => (
                <div key={pt.id} className="flex items-center justify-between py-3">
                  <div>
                    <div className="num-tabular text-sm font-semibold text-[#0f2942]">
                      Payout • {pt.receiptNumber}
                    </div>
                    <div className="text-xs text-[#475569]">
                      Month {pt.payout.groupMonth.monthNumber} • {pt.method} •{' '}
                      {formatDateDDMMYYYY(pt.paidAt)}
                    </div>
                  </div>
                  <div className="num-tabular text-sm font-bold text-[#0f2942]">
                    {formatINRFromPaise(pt.amountPaise)}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
