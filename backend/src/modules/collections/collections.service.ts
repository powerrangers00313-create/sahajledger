import { prisma } from '../../config/prisma';
import {
  calculateInstallmentBalance,
  calculateMemberInstallmentPaise,
  calculateMonthExpectedFinancials,
} from '../../engine/calculations';
import { AppError } from '../../middleware/errorHandler';
import { serializeBigInts } from '../../utils/money';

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

/**
 * Generates missing monthly_installments for a given monthNumber and updates
 * expectedCollectionPaise / expectedPayoutPaise on group_months & payouts.
 */
export async function generateMonthInstallments(
  ownerId: string,
  userId: string,
  monthNumber: number
): Promise<unknown> {
  const group = await getActiveGroupOrThrow(ownerId);
  const groupMonth = await prisma.groupMonth.findUnique({
    where: { groupId_monthNumber: { groupId: group.id, monthNumber } },
  });

  if (!groupMonth) {
    throw new AppError(`Month ${monthNumber} not found`, 404, 'MONTH_NOT_FOUND');
  }

  const activeMembers = await prisma.member.findMany({
    where: { groupId: group.id, isArchived: false },
    orderBy: { memberCode: 'asc' },
  });

  const confirmedPriorPayouts = await prisma.payout.findMany({
    where: {
      groupId: group.id,
      status: 'CONFIRMED',
      groupMonth: { monthNumber: { lt: monthNumber } },
    },
    select: { confirmedMemberId: true },
  });

  const confirmedPriorMemberIds = new Set(
    confirmedPriorPayouts
      .map((p) => p.confirmedMemberId)
      .filter((id): id is string => Boolean(id))
  );

  const financials = calculateMonthExpectedFinancials(
    {
      basicInstallmentPaise: group.basicInstallmentPaise,
      additionalContributionPaise: group.additionalContributionPaise,
      collectorCommissionPaise: group.collectorCommissionPaise,
    },
    activeMembers.length,
    confirmedPriorMemberIds.size
  );

  await prisma.$transaction(async (tx) => {
    for (const member of activeMembers) {
      const hasPriorPayout = confirmedPriorMemberIds.has(member.id);
      const requiredAmountPaise = calculateMemberInstallmentPaise(group, hasPriorPayout);

      const existing = await tx.monthlyInstallment.findUnique({
        where: {
          groupMonthId_memberId: { groupMonthId: groupMonth.id, memberId: member.id },
        },
      });

      if (!existing) {
        await tx.monthlyInstallment.create({
          data: {
            groupId: group.id,
            groupMonthId: groupMonth.id,
            memberId: member.id,
            requiredAmountPaise,
            paidAmountPaise: 0n,
            status: 'UNPAID',
          },
        });
      }
    }

    await tx.groupMonth.update({
      where: { id: groupMonth.id },
      data: {
        activeMembersCount: financials.activeMembersCount,
        previousRecipientsCount: financials.previousRecipientsCount,
        expectedCollectionPaise: financials.expectedCollectionPaise,
        commissionPaise: financials.commissionPaise,
        expectedPayoutPaise: financials.expectedPayoutPaise,
        status: groupMonth.status === 'UPCOMING' ? 'OPEN' : groupMonth.status,
      },
    });

    await tx.payout.updateMany({
      where: { groupMonthId: groupMonth.id, status: { not: 'CONFIRMED' } },
      data: { expectedAmountPaise: financials.expectedPayoutPaise },
    });

    await tx.activityLog.create({
      data: {
        groupId: group.id,
        userId,
        action: 'MONTH_INSTALLMENTS_GENERATED',
        entityType: 'GROUP_MONTH',
        entityId: groupMonth.id,
        metadata: { monthNumber, membersCount: activeMembers.length },
      },
    });
  });

  return getMonthRegister(ownerId, userId, monthNumber);
}

export async function listGroupMonths(ownerId: string) {
  const group = await getActiveGroupOrThrow(ownerId);

  const months = await prisma.groupMonth.findMany({
    where: { groupId: group.id },
    include: {
      payout: {
        include: {
          assignedMember: { select: { id: true, memberCode: true, fullName: true } },
          confirmedMember: { select: { id: true, memberCode: true, fullName: true } },
        },
      },
      installments: {
        select: { paidAmountPaise: true, requiredAmountPaise: true, status: true },
      },
    },
    orderBy: { monthNumber: 'asc' },
  });

  const enriched = months.map((m) => {
    let actualCollectionPaise = 0n;
    let paidCount = 0;
    let partialCount = 0;
    let unpaidCount = 0;

    for (const inst of m.installments) {
      actualCollectionPaise += inst.paidAmountPaise;
      if (inst.status === 'PAID' || inst.status === 'ADVANCE_PAID') paidCount++;
      else if (inst.status === 'PARTIAL') partialCount++;
      else unpaidCount++;
    }

    const pendingPaise =
      m.expectedCollectionPaise > actualCollectionPaise
        ? m.expectedCollectionPaise - actualCollectionPaise
        : 0n;

    return {
      id: m.id,
      monthNumber: m.monthNumber,
      collectionDate: m.collectionDate,
      status: m.status,
      expectedCollectionPaise: m.expectedCollectionPaise,
      actualCollectionPaise,
      pendingPaise,
      shortfallPaise: pendingPaise,
      commissionPaise: m.commissionPaise,
      expectedPayoutPaise: m.expectedPayoutPaise,
      actualPayoutPaise: m.payout?.actualAmountPaise ?? null,
      payoutStatus: m.payout?.status ?? 'UNASSIGNED',
      recipient: m.payout?.confirmedMember ?? m.payout?.assignedMember ?? null,
      installmentsCount: m.installments.length,
      paidCount,
      partialCount,
      unpaidCount,
    };
  });

  return serializeBigInts({
    group: {
      id: group.id,
      name: group.name,
      durationMonths: group.durationMonths,
    },
    months: enriched,
  });
}

export async function getMonthRegister(
  ownerId: string,
  userId: string,
  monthNumber: number,
  filters: { search?: string; status?: string } = {}
): Promise<unknown> {
  const group = await getActiveGroupOrThrow(ownerId);
  const groupMonth = await prisma.groupMonth.findUnique({
    where: { groupId_monthNumber: { groupId: group.id, monthNumber } },
    include: {
      payout: {
        include: {
          assignedMember: { select: { id: true, memberCode: true, fullName: true } },
          confirmedMember: { select: { id: true, memberCode: true, fullName: true } },
        },
      },
      installments: {
        include: {
          member: {
            select: {
              id: true,
              memberCode: true,
              fullName: true,
              mobile: true,
              hasReceivedPayout: true,
              isArchived: true,
            },
          },
        },
        orderBy: { member: { memberCode: 'asc' } },
      },
    },
  });

  if (!groupMonth) {
    throw new AppError(`Month ${monthNumber} not found`, 404, 'MONTH_NOT_FOUND');
  }

  // Auto-generate installments for OPEN months if none exist yet
  if (groupMonth.installments.length === 0 && groupMonth.status === 'OPEN') {
    return generateMonthInstallments(ownerId, userId, monthNumber);
  }

  let actualCollectionPaise = 0n;
  for (const inst of groupMonth.installments) {
    actualCollectionPaise += inst.paidAmountPaise;
  }

  const pendingPaise =
    groupMonth.expectedCollectionPaise > actualCollectionPaise
      ? groupMonth.expectedCollectionPaise - actualCollectionPaise
      : 0n;

  const searchQ = filters.search?.trim().toLowerCase() || '';
  const statusFilter = filters.status?.toUpperCase() || 'ALL';

  const registerRows = groupMonth.installments
    .map((inst) => {
      const { pendingAmountPaise } = calculateInstallmentBalance(
        inst.requiredAmountPaise,
        inst.paidAmountPaise,
        inst.status === 'ADVANCE_PAID'
      );
      return {
        installmentId: inst.id,
        memberId: inst.member.id,
        memberCode: inst.member.memberCode,
        fullName: inst.member.fullName,
        mobile: inst.member.mobile,
        hasReceivedPayout: inst.member.hasReceivedPayout,
        requiredAmountPaise: inst.requiredAmountPaise,
        paidAmountPaise: inst.paidAmountPaise,
        pendingAmountPaise,
        status: inst.status,
      };
    })
    .filter((row) => {
      if (statusFilter !== 'ALL' && row.status !== statusFilter) return false;
      if (searchQ) {
        return (
          row.fullName.toLowerCase().includes(searchQ) ||
          row.mobile.toLowerCase().includes(searchQ) ||
          row.memberCode.toLowerCase().includes(searchQ)
        );
      }
      return true;
    });

  return serializeBigInts({
    group: {
      id: group.id,
      name: group.name,
      durationMonths: group.durationMonths,
    },
    month: {
      id: groupMonth.id,
      monthNumber: groupMonth.monthNumber,
      collectionDate: groupMonth.collectionDate,
      status: groupMonth.status,
      expectedCollectionPaise: groupMonth.expectedCollectionPaise,
      actualCollectionPaise,
      pendingPaise,
      shortfallPaise: pendingPaise,
      commissionPaise: groupMonth.commissionPaise,
      expectedPayoutPaise: groupMonth.expectedPayoutPaise,
      actualPayoutPaise: groupMonth.payout?.actualAmountPaise ?? null,
      payoutStatus: groupMonth.payout?.status ?? 'UNASSIGNED',
      recipient: groupMonth.payout?.confirmedMember ?? groupMonth.payout?.assignedMember ?? null,
      installmentsGenerated: groupMonth.installments.length > 0,
    },
    register: registerRows,
  });
}
