import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Search, UserPlus, Eye, Edit2, Archive, RotateCcw, IndianRupee, X } from 'lucide-react';
import { apiRequest } from '../api/client';
import { StatusBadge } from '../components/StatusBadge';
import { formatDateDDMMYYYY, formatINRFromPaise } from '../utils/format';

interface MemberItem {
  id: string;
  memberCode: string;
  fullName: string;
  mobile: string;
  address: string | null;
  joiningDate: string;
  assignedPayoutMonth: number | null;
  hasReceivedPayout: boolean;
  confirmedPayoutMonth: number | null;
  advanceBalancePaise: number;
  currentInstallmentPaise: number;
  pendingBalancePaise: number;
  notes: string | null;
  isArchived: boolean;
  isDemo: boolean;
}

interface MembersResponse {
  group: {
    id: string;
    name: string;
    durationMonths: number;
  };
  members: MemberItem[];
}

type FilterType = 'active' | 'all' | 'payout_received' | 'awaiting_payout' | 'archived';

const FILTERS: Array<{ key: FilterType; label: string }> = [
  { key: 'active', label: 'Active' },
  { key: 'awaiting_payout', label: 'Awaiting Payout' },
  { key: 'payout_received', label: 'Payout Received' },
  { key: 'archived', label: 'Archived' },
  { key: 'all', label: 'All' },
];

export function MembersPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<FilterType>('active');
  const [data, setData] = useState<MembersResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(searchParams.get('action') === 'add');
  const [editingMember, setEditingMember] = useState<MemberItem | null>(null);

  const [fullName, setFullName] = useState('');
  const [mobile, setMobile] = useState('');
  const [address, setAddress] = useState('');
  const [joiningDate, setJoiningDate] = useState('2026-08-15');
  const [assignedPayoutMonth, setAssignedPayoutMonth] = useState('');
  const [notes, setNotes] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const loadMembers = async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({ filter });
      if (search.trim()) qs.set('search', search.trim());
      const res = await apiRequest<MembersResponse>(`/members?${qs.toString()}`);
      setData(res);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const timer = setTimeout(() => {
      void loadMembers();
    }, 150);
    return () => clearTimeout(timer);
  }, [search, filter]);

  const openAddModal = () => {
    setEditingMember(null);
    setFullName('');
    setMobile('');
    setAddress('');
    setJoiningDate('2026-08-15');
    setAssignedPayoutMonth('');
    setNotes('');
    setFormError(null);
    setModalOpen(true);
  };

  const openEditModal = (m: MemberItem) => {
    setEditingMember(m);
    setFullName(m.fullName);
    setMobile(m.mobile);
    setAddress(m.address ?? '');
    setJoiningDate(m.joiningDate.slice(0, 10));
    setAssignedPayoutMonth(m.assignedPayoutMonth ? String(m.assignedPayoutMonth) : '');
    setNotes(m.notes ?? '');
    setFormError(null);
    setModalOpen(true);
  };

  const closeModal = () => {
    setModalOpen(false);
    if (searchParams.get('action')) {
      setSearchParams({});
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setSaving(true);
    try {
      const payload = {
        fullName,
        mobile,
        address: address || undefined,
        joiningDate,
        assignedPayoutMonth: assignedPayoutMonth ? Number(assignedPayoutMonth) : null,
        notes: notes || undefined,
      };
      if (editingMember) {
        await apiRequest(`/members/${editingMember.id}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
      } else {
        await apiRequest('/members', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
      }
      closeModal();
      await loadMembers();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to save member');
    } finally {
      setSaving(false);
    }
  };

  const handleArchiveToggle = async (m: MemberItem) => {
    const action = m.isArchived ? 'restore' : 'archive';
    await apiRequest(`/members/${m.id}/${action}`, { method: 'POST' });
    await loadMembers();
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-[#0f2942]">Members</h1>
          <p className="mt-1 text-sm text-[#475569]">
            {data ? `${data.members.length} members shown • ${data.group.name}` : 'Manage group members'}
          </p>
        </div>

        <button
          onClick={openAddModal}
          className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-lg bg-[#0d9488] px-5 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-teal-700"
        >
          <UserPlus className="h-4 w-4" />
          <span>Add Member</span>
        </button>
      </div>

      {/* Search & Filters */}
      <div className="flex flex-col gap-3 rounded-xl border border-[#e2e8f0] bg-white p-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="relative flex-1">
          <Search className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#475569]" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by name, mobile, or MEM ID..."
            className="min-h-[44px] w-full rounded-lg border border-slate-300 pl-10 pr-4 text-sm focus:border-[#0d9488] focus:outline-none focus:ring-2 focus:ring-[#0d9488]/20"
          />
        </div>

        <div className="flex flex-wrap gap-2">
          {FILTERS.map((f) => (
            <button
              key={f.key}
              onClick={() => setFilter(f.key)}
              className={`min-h-[44px] rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors ${
                filter === f.key
                  ? 'bg-[#0f2942] text-white'
                  : 'border border-[#e2e8f0] bg-white text-[#475569] hover:bg-slate-50'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      {/* Table */}
      <div className="overflow-hidden rounded-xl border border-[#e2e8f0] bg-white">
        {loading ? (
          <div className="p-8 text-center text-sm text-[#475569]">Loading members...</div>
        ) : !data || data.members.length === 0 ? (
          <div className="p-10 text-center">
            <p className="text-sm font-medium text-[#0f172a]">No members match your filter.</p>
            <p className="mt-1 text-xs text-[#475569]">Try clearing the search or add a new member.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-[#e2e8f0] bg-[#f8fafc] text-xs font-semibold uppercase text-[#475569]">
                <tr>
                  <th className="px-4 py-3.5">Member ID</th>
                  <th className="px-4 py-3.5">Name</th>
                  <th className="px-4 py-3.5">Mobile</th>
                  <th className="px-4 py-3.5">Installment</th>
                  <th className="px-4 py-3.5">Payout Status</th>
                  <th className="px-4 py-3.5">Pending Balance</th>
                  <th className="px-4 py-3.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.members.map((m) => (
                  <tr key={m.id} className="hover:bg-slate-50/70">
                    <td className="num-tabular px-4 py-3.5 font-semibold text-[#0f2942]">
                      {m.memberCode}
                      {m.isDemo && (
                        <span className="ml-2 rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-[#475569]">
                          DEMO
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3.5">
                      <Link
                        to={`/members/${m.id}`}
                        className="font-semibold text-[#0f172a] hover:text-[#0d9488]"
                      >
                        {m.fullName}
                      </Link>
                      <div className="text-xs text-[#475569]">
                        Joined {formatDateDDMMYYYY(m.joiningDate)}
                      </div>
                    </td>
                    <td className="num-tabular px-4 py-3.5 text-[#475569]">{m.mobile}</td>
                    <td className="num-tabular px-4 py-3.5 font-semibold text-[#0f172a]">
                      {formatINRFromPaise(m.currentInstallmentPaise)}
                    </td>
                    <td className="px-4 py-3.5">
                      {m.hasReceivedPayout ? (
                        <StatusBadge
                          variant="paid"
                          label={`Confirmed (Month ${m.confirmedPayoutMonth})`}
                        />
                      ) : m.assignedPayoutMonth ? (
                        <StatusBadge
                          variant="partial"
                          label={`Assigned Month ${m.assignedPayoutMonth}`}
                        />
                      ) : (
                        <StatusBadge variant="neutral" label="Awaiting Payout" />
                      )}
                    </td>
                    <td className="num-tabular px-4 py-3.5 font-semibold">
                      {m.pendingBalancePaise > 0 ? (
                        <span className="text-[#e11d48]">
                          {formatINRFromPaise(m.pendingBalancePaise)}
                        </span>
                      ) : (
                        <span className="text-[#059669]">₹0</span>
                      )}
                    </td>
                    <td className="px-4 py-3.5">
                      <div className="flex items-center justify-end gap-2">
                        <Link
                          to={`/payments?memberId=${m.id}`}
                          className="inline-flex min-h-[36px] items-center gap-1 rounded-lg bg-[#0d9488] px-3 py-1.5 text-xs font-semibold text-white hover:bg-teal-700"
                        >
                          <IndianRupee className="h-3.5 w-3.5" />
                          <span>Collect</span>
                        </Link>
                        <Link
                          to={`/members/${m.id}`}
                          className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-[#e2e8f0] px-2.5 py-1.5 text-xs font-semibold text-[#0f2942] hover:bg-slate-50"
                        >
                          <Eye className="h-3.5 w-3.5" />
                          <span>Profile</span>
                        </Link>
                        <button
                          onClick={() => openEditModal(m)}
                          className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-[#e2e8f0] px-2.5 py-1.5 text-xs font-semibold text-[#475569] hover:bg-slate-50"
                        >
                          <Edit2 className="h-3.5 w-3.5" />
                          <span>Edit</span>
                        </button>
                        <button
                          onClick={() => handleArchiveToggle(m)}
                          className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-[#e2e8f0] px-2.5 py-1.5 text-xs font-semibold text-[#475569] hover:bg-slate-50"
                        >
                          {m.isArchived ? (
                            <>
                              <RotateCcw className="h-3.5 w-3.5" />
                              <span>Restore</span>
                            </>
                          ) : (
                            <>
                              <Archive className="h-3.5 w-3.5" />
                              <span>Archive</span>
                            </>
                          )}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Add/Edit Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h2 className="text-lg font-bold text-[#0f2942]">
                {editingMember ? `Edit ${editingMember.fullName}` : 'Add New Member'}
              </h2>
              <button
                onClick={closeModal}
                className="rounded-lg p-1.5 text-[#475569] hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {formError && (
              <div className="mt-4 rounded-lg bg-[#fff1f2] px-3 py-2 text-sm text-[#e11d48]">
                {formError}
              </div>
            )}

            <form onSubmit={handleSubmit} className="mt-4 space-y-4">
              <div>
                <label className="block text-sm font-medium text-[#0f172a]">Full Name *</label>
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="mt-1 min-h-[44px] w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-sm font-medium text-[#0f172a]">
                    Mobile Number (10 digits) *
                  </label>
                  <input
                    type="tel"
                    required
                    pattern="[0-9]{10}"
                    value={mobile}
                    onChange={(e) => setMobile(e.target.value)}
                    className="mt-1 min-h-[44px] w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-[#0f172a]">Joining Date *</label>
                  <input
                    type="date"
                    required
                    value={joiningDate}
                    onChange={(e) => setJoiningDate(e.target.value)}
                    className="mt-1 min-h-[44px] w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-sm font-medium text-[#0f172a]">
                    Assigned Payout Month
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={data?.group.durationMonths ?? 20}
                    placeholder="Optional (1-20)"
                    value={assignedPayoutMonth}
                    onChange={(e) => setAssignedPayoutMonth(e.target.value)}
                    className="mt-1 min-h-[44px] w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-[#0f172a]">Address</label>
                  <input
                    type="text"
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                    className="mt-1 min-h-[44px] w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-[#0f172a]">Notes</label>
                <textarea
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>

              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={closeModal}
                  className="min-h-[44px] rounded-lg border border-[#e2e8f0] px-4 py-2 text-sm font-semibold text-[#475569]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="min-h-[44px] rounded-lg bg-[#0d9488] px-5 py-2 text-sm font-semibold text-white hover:bg-teal-700 disabled:opacity-50"
                >
                  {saving ? 'Saving...' : editingMember ? 'Save Changes' : 'Create Member'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
