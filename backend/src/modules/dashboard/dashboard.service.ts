import { prisma } from '../../config/prisma';
import {
  calculateMemberInstallmentPaise,
  calculateMonthExpectedFinancials,
} from '../../engine/calculations';
import { AppError } from '../../middleware/errorHandler';
import { serializeBigInts } from '../../utils/money';

export async function getDashboardSummary(ownerId: string) {
  const group = await prisma.bhishiGroup.findFirst({
    where: { ownerId, status: 'ACTIVE' },
    orderBy: { createdAt: 'desc' },
  });

  if (!group) {
    throw new AppError('No active collection group found', 404, 'GROUP_NOT_FOUND');
  }

  const activeMembers = await prisma.member.findMany({
    where: { groupId: group.id, isArchived: false },
    select: {
      id: true,
      memberCode: true,
      fullName: true,
      mobile: true,
      hasReceivedPayout: true,
    },
    orderBy: { memberCode: 'asc' },
  });

  const totalMembers = activeMembers.length;

  const currentMonth =
    (await prisma.groupMonth.findFirst({
      where: { groupId: group.id, status: 'OPEN' },
      include: {
        payout: {
          include: {
            assignedMember: { select: { id: true, memberCode: true, fullName: true } },
            confirmedMember: { select: { id: true, memberCode: true, fullName: true } },
          },
        },
        installments: {
          include: {
            member: { select: { id: true, memberCode: true, fullName: true, mobile: true } },
          },
        },
      },
      orderBy: { monthNumber: 'asc' },
    })) ??
    (await prisma.groupMonth.findFirst({
      where: { groupId: group.id },
      include: {
        payout: {
          include: {
            assignedMember: { select: { id: true, memberCode: true, fullName: true } },
            confirmedMember: { select: { id: true, memberCode: true, fullName: true } },
          },
        },
        installments: {
          include: {
            member: { select: { id: true, memberCode: true, fullName: true, mobile: true } },
          },
        },
      },
      orderBy: { monthNumber: 'asc' },
    }));

  const confirmedPayouts = await prisma.payout.findMany({
    where: { groupId: group.id, status: 'CONFIRMED' },
    include: {
      groupMonth: { select: { monthNumber: true, commissionPaise: true } },
    },
  });

  const currentMonthNumber = currentMonth?.monthNumber ?? 1;
  const previousRecipientsCount = confirmedPayouts.filter(
    (p) => p.groupMonth.monthNumber < currentMonthNumber
  ).length;

  const { expectedCollectionPaise, expectedPayoutPaise } = calculateMonthExpectedFinancials(
    {
      basicInstallmentPaise: group.basicInstallmentPaise,
      additionalContributionPaise: group.additionalContributionPaise,
      collectorCommissionPaise: group.collectorCommissionPaise,
    },
    totalMembers,
    previousRecipientsCount
  );

  let actualCollectionPaise = 0n;
  let fullyPaidMembers = 0;
  let partiallyPaidMembers = 0;
  let unpaidMembers = 0;

  const membersRequiringReminders: Array<{
    memberId: string;
    memberCode: string;
    fullName: string;
    mobile: string;
    requiredAmountPaise: bigint;
    paidAmountPaise: bigint;
    pendingAmountPaise: bigint;
    status: string;
  }> = [];

  if (currentMonth && currentMonth.installments.length > 0) {
    for (const inst of currentMonth.installments) {
      actualCollectionPaise += inst.paidAmountPaise;
      if (inst.status === 'PAID' || inst.status === 'ADVANCE_PAID') {
        fullyPaidMembers++;
      } else if (inst.status === 'PARTIAL') {
        partiallyPaidMembers++;
        membersRequiringReminders.push({
          memberId: inst.member.id,
          memberCode: inst.member.memberCode,
          fullName: inst.member.fullName,
          mobile: inst.member.mobile,
          requiredAmountPaise: inst.requiredAmountPaise,
          paidAmountPaise: inst.paidAmountPaise,
          pendingAmountPaise: inst.requiredAmountPaise - inst.paidAmountPaise,
          status: inst.status,
        });
      } else {
        unpaidMembers++;
        membersRequiringReminders.push({
          memberId: inst.member.id,
          memberCode: inst.member.memberCode,
          fullName: inst.member.fullName,
          mobile: inst.member.mobile,
          requiredAmountPaise: inst.requiredAmountPaise,
          paidAmountPaise: inst.paidAmountPaise,
          pendingAmountPaise: inst.requiredAmountPaise - inst.paidAmountPaise,
          status: inst.status,
        });
      }
    }
  } else {
    unpaidMembers = totalMembers;
    for (const m of activeMembers.slice(0, 8)) {
      const reqAmt = calculateMemberInstallmentPaise(group, m.hasReceivedPayout);
      membersRequiringReminders.push({
        memberId: m.id,
        memberCode: m.memberCode,
        fullName: m.fullName,
        mobile: m.mobile,
        requiredAmountPaise: reqAmt,
        paidAmountPaise: 0n,
        pendingAmountPaise: reqAmt,
        status: 'UNPAID',
      });
    }
  }

  const totalPendingPaise =
    expectedCollectionPaise > actualCollectionPaise
      ? expectedCollectionPaise - actualCollectionPaise
      : 0n;

  const totalCommissionEarnedPaise = confirmedPayouts.reduce(
    (sum, p) => sum + p.groupMonth.commissionPaise,
    0n
  );

  const recentTransactions = await prisma.transaction.findMany({
    where: { groupId: group.id },
    include: {
      member: { select: { id: true, memberCode: true, fullName: true } },
    },
    orderBy: { occurredAt: 'desc' },
    take: 8,
  });

  return serializeBigInts({
    group: {
      id: group.id,
      name: group.name,
      durationMonths: group.durationMonths,
      basicInstallmentPaise: group.basicInstallmentPaise,
      additionalContributionPaise: group.additionalContributionPaise,
      collectorCommissionPaise: group.collectorCommissionPaise,
    },
    cards: {
      totalMembers,
      currentMonthNumber,
      currentCollectionDate: currentMonth?.collectionDate ?? group.startDate,
      expectedCollectionPaise,
      actualCollectionPaise,
      totalPendingPaise,
      fullyPaidMembers,
      partiallyPaidMembers,
      unpaidMembers,
      confirmedRecipients: confirmedPayouts.length,
      upcomingPayoutPaise: expectedPayoutPaise,
      totalCommissionEarnedPaise,
    },
    upcomingPayout: {
      monthNumber: currentMonthNumber,
      expectedAmountPaise: expectedPayoutPaise,
      status: currentMonth?.payout?.status ?? 'UNASSIGNED',
      recipient:
        currentMonth?.payout?.confirmedMember ?? currentMonth?.payout?.assignedMember ?? null,
    },
    membersRequiringReminders: membersRequiringReminders.slice(0, 6),
    recentTransactions,
  });
}
