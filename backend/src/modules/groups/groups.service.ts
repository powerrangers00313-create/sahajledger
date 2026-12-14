import { prisma } from '../../config/prisma';
import { AppError } from '../../middleware/errorHandler';
import { getMonthCollectionDate } from '../../utils/date';
import { rupeesToPaise, serializeBigInts } from '../../utils/money';

export interface GroupConfigInput {
  name: string;
  totalMembers: number;
  durationMonths: number;
  basicInstallmentRupees: number;
  additionalContributionRupees: number;
  collectorCommissionRupees: number;
  startDate: string;
  collectionDay: number;
}

export async function getActiveGroup(ownerId: string) {
  const group = await prisma.bhishiGroup.findFirst({
    where: { ownerId, status: 'ACTIVE' },
    include: {
      _count: {
        select: {
          members: { where: { isArchived: false } },
          months: true,
        },
      },
    },
    orderBy: { createdAt: 'desc' },
  });

  return serializeBigInts(group);
}

export async function createGroup(ownerId: string, input: GroupConfigInput) {
  const basicPaise = rupeesToPaise(input.basicInstallmentRupees);
  const additionalPaise = rupeesToPaise(input.additionalContributionRupees);
  const commissionPaise = rupeesToPaise(input.collectorCommissionRupees);
  const startDate = new Date(input.startDate);

  const created = await prisma.$transaction(async (tx) => {
    const group = await tx.bhishiGroup.create({
      data: {
        ownerId,
        name: input.name.trim(),
        totalMembers: input.totalMembers,
        durationMonths: input.durationMonths,
        basicInstallmentPaise: basicPaise,
        additionalContributionPaise: additionalPaise,
        collectorCommissionPaise: commissionPaise,
        startDate,
        collectionDay: input.collectionDay,
      },
    });

    for (let m = 1; m <= input.durationMonths; m++) {
      const collectionDate = getMonthCollectionDate(startDate, m, input.collectionDay);
      const expectedCollectionPaise = BigInt(input.totalMembers) * basicPaise;
      const expectedPayoutPaise = expectedCollectionPaise - commissionPaise;

      const month = await tx.groupMonth.create({
        data: {
          groupId: group.id,
          monthNumber: m,
          collectionDate,
          activeMembersCount: 0,
          previousRecipientsCount: 0,
          expectedCollectionPaise,
          commissionPaise,
          expectedPayoutPaise,
          status: m === 1 ? 'OPEN' : 'UPCOMING',
        },
      });

      await tx.payout.create({
        data: {
          groupId: group.id,
          groupMonthId: month.id,
          expectedAmountPaise: expectedPayoutPaise,
          status: 'UNASSIGNED',
        },
      });
    }

    await tx.activityLog.create({
      data: {
        groupId: group.id,
        userId: ownerId,
        action: 'GROUP_CREATED',
        entityType: 'BHISHI_GROUP',
        entityId: group.id,
        metadata: { name: group.name, totalMembers: group.totalMembers },
      },
    });

    return group;
  });

  return serializeBigInts(created);
}

export async function updateGroupSettings(
  ownerId: string,
  groupId: string,
  input: Partial<GroupConfigInput>
) {
  const existing = await prisma.bhishiGroup.findFirst({
    where: { id: groupId, ownerId },
  });

  if (!existing) {
    throw new AppError('Collection group not found', 404, 'GROUP_NOT_FOUND');
  }

  const updated = await prisma.$transaction(async (tx) => {
    const group = await tx.bhishiGroup.update({
      where: { id: groupId },
      data: {
        ...(input.name !== undefined ? { name: input.name.trim() } : {}),
        ...(input.totalMembers !== undefined ? { totalMembers: input.totalMembers } : {}),
        ...(input.durationMonths !== undefined ? { durationMonths: input.durationMonths } : {}),
        ...(input.basicInstallmentRupees !== undefined
          ? { basicInstallmentPaise: rupeesToPaise(input.basicInstallmentRupees) }
          : {}),
        ...(input.additionalContributionRupees !== undefined
          ? { additionalContributionPaise: rupeesToPaise(input.additionalContributionRupees) }
          : {}),
        ...(input.collectorCommissionRupees !== undefined
          ? { collectorCommissionPaise: rupeesToPaise(input.collectorCommissionRupees) }
          : {}),
        ...(input.collectionDay !== undefined ? { collectionDay: input.collectionDay } : {}),
      },
    });

    await tx.activityLog.create({
      data: {
        groupId: group.id,
        userId: ownerId,
        action: 'GROUP_SETTINGS_UPDATED',
        entityType: 'BHISHI_GROUP',
        entityId: group.id,
        metadata: input as unknown as object,
      },
    });

    return group;
  });

  return serializeBigInts(updated);
}
