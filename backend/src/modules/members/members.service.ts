import { Prisma } from '@prisma/client';
import { prisma } from '../../config/prisma';
import { AppError } from '../../middleware/errorHandler';
import { serializeBigInts } from '../../utils/money';

export interface MemberInput {
  fullName: string;
  mobile: string;
  address?: string;
  joiningDate: string;
  assignedPayoutMonth?: number | null;
  notes?: string;
}

export interface MemberListFilters {
  search?: string;
  filter?: 'all' | 'active' | 'archived' | 'payout_received' | 'awaiting_payout';
}

async function getActiveGroupOrThrow(ownerId: string) {
  const group = await prisma.bhishiGroup.findFirst({
    where: { ownerId, status: 'ACTIVE' },
    orderBy: { createdAt: 'desc' },
  });
  if (!group) {
    throw new AppError('No active collection group found', 404, 'GROUP_NOT_FOUND');
  }
  return group;
}

async function generateNextMemberCode(groupId: string): Promise<string> {
  const count = await prisma.member.count({ where: { groupId } });
  let nextNum = count + 1;
  while (true) {
    const candidate = `MEM-${String(nextNum).padStart(3, '0')}`;
    const existing = await prisma.member.findUnique({
      where: { groupId_memberCode: { groupId, memberCode: candidate } },
      select: { id: true },
    });
    if (!existing) return candidate;
    nextNum++;
  }
}

export async function listMembers(ownerId: string, filters: MemberListFilters = {}) {
  const group = await getActiveGroupOrThrow(ownerId);

  const where: Prisma.MemberWhereInput = { groupId: group.id };

  if (filters.filter === 'archived') {
    where.isArchived = true;
  } else if (filters.filter === 'payout_received') {
    where.isArchived = false;
    where.hasReceivedPayout = true;
  } else if (filters.filter === 'awaiting_payout') {
    where.isArchived = false;
    where.hasReceivedPayout = false;
  } else if (filters.filter !== 'all') {
    where.isArchived = false;
  }

  if (filters.search?.trim()) {
    const q = filters.search.trim();
    where.OR = [
      { fullName: { contains: q } },
      { mobile: { contains: q } },
      { memberCode: { contains: q } },
    ];
  }

  const members = await prisma.member.findMany({
    where,
    include: {
      installments: {
        select: {
          requiredAmountPaise: true,
          paidAmountPaise: true,
          status: true,
        },
      },
      _count: {
        select: {
          payments: { where: { status: 'COMPLETED' } },
        },
      },
    },
    orderBy: [{ isArchived: 'asc' }, { memberCode: 'asc' }],
  });

  const enriched = members.map((m) => {
    const currentInstallmentPaise = m.hasReceivedPayout
      ? group.basicInstallmentPaise + group.additionalContributionPaise
      : group.basicInstallmentPaise;

    let pendingBalancePaise = 0n;
    let totalPaidInInstallmentsPaise = 0n;
    for (const inst of m.installments) {
      totalPaidInInstallmentsPaise += inst.paidAmountPaise;
      const diff = inst.requiredAmountPaise - inst.paidAmountPaise;
      if (diff > 0n) pendingBalancePaise += diff;
    }

    return {
      id: m.id,
      groupId: m.groupId,
      memberCode: m.memberCode,
      fullName: m.fullName,
      mobile: m.mobile,
      address: m.address,
      joiningDate: m.joiningDate,
      assignedPayoutMonth: m.assignedPayoutMonth,
      hasReceivedPayout: m.hasReceivedPayout,
      confirmedPayoutMonth: m.confirmedPayoutMonth,
      advanceBalancePaise: m.advanceBalancePaise,
      currentInstallmentPaise,
      pendingBalancePaise,
      totalPaidInInstallmentsPaise,
      completedPaymentsCount: m._count.payments,
      notes: m.notes,
      isArchived: m.isArchived,
      isDemo: m.isDemo,
    };
  });

  return serializeBigInts({
    group: {
      id: group.id,
      name: group.name,
      durationMonths: group.durationMonths,
      basicInstallmentPaise: group.basicInstallmentPaise,
      additionalContributionPaise: group.additionalContributionPaise,
    },
    members: enriched,
  });
}

export async function createMember(ownerId: string, userId: string, input: MemberInput) {
  const group = await getActiveGroupOrThrow(ownerId);

  if (input.assignedPayoutMonth !== undefined && input.assignedPayoutMonth !== null) {
    if (input.assignedPayoutMonth < 1 || input.assignedPayoutMonth > group.durationMonths) {
      throw new AppError(
        `Assigned payout month must be between 1 and ${group.durationMonths}`,
        400,
        'INVALID_PAYOUT_MONTH'
      );
    }

    const conflict = await prisma.member.findFirst({
      where: {
        groupId: group.id,
        assignedPayoutMonth: input.assignedPayoutMonth,
        isArchived: false,
      },
    });
    if (conflict) {
      throw new AppError(
        `Month ${input.assignedPayoutMonth} is already assigned to ${conflict.fullName}`,
        409,
        'PAYOUT_MONTH_CONFLICT'
      );
    }
  }

  const memberCode = await generateNextMemberCode(group.id);

  const created = await prisma.$transaction(async (tx) => {
    const member = await tx.member.create({
      data: {
        groupId: group.id,
        memberCode,
        fullName: input.fullName.trim(),
        mobile: input.mobile.trim(),
        address: input.address?.trim() || null,
        joiningDate: new Date(input.joiningDate),
        assignedPayoutMonth: input.assignedPayoutMonth ?? null,
        notes: input.notes?.trim() || null,
        isDemo: false,
      },
    });

    if (input.assignedPayoutMonth) {
      const targetMonth = await tx.groupMonth.findUnique({
        where: {
          groupId_monthNumber: { groupId: group.id, monthNumber: input.assignedPayoutMonth },
        },
      });
      if (targetMonth) {
        await tx.payout.updateMany({
          where: {
            groupId: group.id,
            groupMonthId: targetMonth.id,
            status: 'UNASSIGNED',
          },
          data: {
            assignedMemberId: member.id,
            status: 'ASSIGNED',
            assignedAt: new Date(),
          },
        });
      }
    }

    await tx.activityLog.create({
      data: {
        groupId: group.id,
        userId,
        action: 'MEMBER_CREATED',
        entityType: 'MEMBER',
        entityId: member.id,
        metadata: { memberCode: member.memberCode, fullName: member.fullName },
      },
    });

    return member;
  });

  return serializeBigInts(created);
}

export async function updateMember(
  ownerId: string,
  userId: string,
  memberId: string,
  input: Partial<MemberInput>
) {
  const group = await getActiveGroupOrThrow(ownerId);
  const existing = await prisma.member.findFirst({
    where: { id: memberId, groupId: group.id },
  });
  if (!existing) {
    throw new AppError('Member not found', 404, 'MEMBER_NOT_FOUND');
  }

  if (
    input.assignedPayoutMonth !== undefined &&
    input.assignedPayoutMonth !== null &&
    input.assignedPayoutMonth !== existing.assignedPayoutMonth
  ) {
    if (existing.hasReceivedPayout) {
      throw new AppError(
        'Cannot change payout month after payout has been confirmed',
        400,
        'PAYOUT_ALREADY_CONFIRMED'
      );
    }
    if (input.assignedPayoutMonth < 1 || input.assignedPayoutMonth > group.durationMonths) {
      throw new AppError(
        `Assigned payout month must be between 1 and ${group.durationMonths}`,
        400,
        'INVALID_PAYOUT_MONTH'
      );
    }
    const conflict = await prisma.member.findFirst({
      where: {
        groupId: group.id,
        assignedPayoutMonth: input.assignedPayoutMonth,
        id: { not: memberId },
        isArchived: false,
      },
    });
    if (conflict) {
      throw new AppError(
        `Month ${input.assignedPayoutMonth} is already assigned to ${conflict.fullName}`,
        409,
        'PAYOUT_MONTH_CONFLICT'
      );
    }
  }

  const updated = await prisma.$transaction(async (tx) => {
    const member = await tx.member.update({
      where: { id: memberId },
      data: {
        ...(input.fullName !== undefined ? { fullName: input.fullName.trim() } : {}),
        ...(input.mobile !== undefined ? { mobile: input.mobile.trim() } : {}),
        ...(input.address !== undefined ? { address: input.address?.trim() || null } : {}),
        ...(input.joiningDate !== undefined ? { joiningDate: new Date(input.joiningDate) } : {}),
        ...(input.assignedPayoutMonth !== undefined
          ? { assignedPayoutMonth: input.assignedPayoutMonth }
          : {}),
        ...(input.notes !== undefined ? { notes: input.notes?.trim() || null } : {}),
      },
    });

    await tx.activityLog.create({
      data: {
        groupId: group.id,
        userId,
        action: 'MEMBER_UPDATED',
        entityType: 'MEMBER',
        entityId: member.id,
        metadata: input as unknown as object,
      },
    });

    return member;
  });

  return serializeBigInts(updated);
}

export async function setMemberArchiveState(
  ownerId: string,
  userId: string,
  memberId: string,
  isArchived: boolean
) {
  const group = await getActiveGroupOrThrow(ownerId);
  const existing = await prisma.member.findFirst({
    where: { id: memberId, groupId: group.id },
  });
  if (!existing) {
    throw new AppError('Member not found', 404, 'MEMBER_NOT_FOUND');
  }

  const updated = await prisma.$transaction(async (tx) => {
    const member = await tx.member.update({
      where: { id: memberId },
      data: { isArchived },
    });

    await tx.activityLog.create({
      data: {
        groupId: group.id,
        userId,
        action: isArchived ? 'MEMBER_ARCHIVED' : 'MEMBER_RESTORED',
        entityType: 'MEMBER',
        entityId: member.id,
        metadata: { memberCode: member.memberCode, fullName: member.fullName },
      },
    });

    return member;
  });

  return serializeBigInts(updated);
}

export async function getMemberProfile(ownerId: string, memberId: string) {
  const group = await getActiveGroupOrThrow(ownerId);
  const member = await prisma.member.findFirst({
    where: { id: memberId, groupId: group.id },
    include: {
      installments: {
        include: {
          groupMonth: {
            select: { monthNumber: true, collectionDate: true, status: true },
          },
          allocations: {
            where: { isReversed: false },
            include: {
              payment: {
                select: {
                  id: true,
                  transactionRef: true,
                  method: true,
                  paymentDate: true,
                  status: true,
                },
              },
            },
          },
        },
        orderBy: { groupMonth: { monthNumber: 'asc' } },
      },
      payments: {
        orderBy: { paymentDate: 'desc' },
      },
      payoutTransactions: {
        include: {
          payout: {
            include: {
              groupMonth: { select: { monthNumber: true, collectionDate: true } },
            },
          },
        },
      },
      transactions: {
        orderBy: { occurredAt: 'desc' },
      },
    },
  });

  if (!member) {
    throw new AppError('Member not found', 404, 'MEMBER_NOT_FOUND');
  }

  const currentInstallmentPaise = member.hasReceivedPayout
    ? group.basicInstallmentPaise + group.additionalContributionPaise
    : group.basicInstallmentPaise;

  let totalContributedPaise = 0n;
  for (const p of member.payments) {
    if (p.status === 'COMPLETED') {
      totalContributedPaise += p.totalAmountPaise;
    }
  }

  let totalPendingBalancePaise = 0n;
  let completedInstallmentsCount = 0;
  for (const inst of member.installments) {
    if (inst.status === 'PAID' || inst.status === 'ADVANCE_PAID') {
      completedInstallmentsCount++;
    }
    const diff = inst.requiredAmountPaise - inst.paidAmountPaise;
    if (diff > 0n) {
      totalPendingBalancePaise += diff;
    }
  }

  return serializeBigInts({
    member: {
      id: member.id,
      groupId: member.groupId,
      memberCode: member.memberCode,
      fullName: member.fullName,
      mobile: member.mobile,
      address: member.address,
      joiningDate: member.joiningDate,
      assignedPayoutMonth: member.assignedPayoutMonth,
      hasReceivedPayout: member.hasReceivedPayout,
      confirmedPayoutMonth: member.confirmedPayoutMonth,
      advanceBalancePaise: member.advanceBalancePaise,
      notes: member.notes,
      isArchived: member.isArchived,
      isDemo: member.isDemo,
      currentInstallmentPaise,
    },
    summary: {
      currentInstallmentPaise,
      totalContributedPaise,
      completedInstallmentsCount,
      totalPendingBalancePaise,
      advanceBalancePaise: member.advanceBalancePaise,
    },
    installments: member.installments,
    payments: member.payments,
    payoutTransactions: member.payoutTransactions,
    transactions: member.transactions,
  });
}
