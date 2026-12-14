import { ReminderStatus } from '@prisma/client';
import { prisma } from '../../config/prisma';
import { calculateInstallmentBalance } from '../../engine/calculations';
import { AppError } from '../../middleware/errorHandler';
import { formatDDMMYYYY } from '../../utils/date';
import { formatINR, serializeBigInts } from '../../utils/money';

export interface GenerateRemindersInput {
  monthNumber: number;
  memberIds?: string[];
  selectAllPending?: boolean;
  scheduledDate?: string;
  customTemplate?: string;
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

function buildDefaultReminderMessage(params: {
  memberName: string;
  groupName: string;
  monthNumber: number;
  pendingFormatted: string;
  collectionDateFormatted: string;
}): string {
  return (
    `Namaste ${params.memberName}, reminder from ${params.groupName}. ` +
    `Your Month ${params.monthNumber} installment pending balance is ${params.pendingFormatted} ` +
    `(Collection Date: ${params.collectionDateFormatted}). Kindly pay via Cash/UPI. Thank you.`
  );
}

function renderTemplate(
  template: string,
  params: {
    memberName: string;
    groupName: string;
    monthNumber: number;
    pendingFormatted: string;
    collectionDateFormatted: string;
  }
): string {
  return template
    .replace(/\{name\}/gi, params.memberName)
    .replace(/\{group\}/gi, params.groupName)
    .replace(/\{month\}/gi, String(params.monthNumber))
    .replace(/\{pending\}/gi, params.pendingFormatted)
    .replace(/\{date\}/gi, params.collectionDateFormatted);
}

function normalizeIndianWhatsAppUrl(mobile: string, message: string): string {
  const digits = mobile.replace(/\D/g, '');
  const phone = digits.length === 10 ? `91${digits}` : digits;
  return `https://wa.me/${phone}?text=${encodeURIComponent(message)}`;
}

export async function listPendingMembersForReminders(ownerId: string, monthNumber: number) {
  const group = await getActiveGroupOrThrow(ownerId);
  const groupMonth = await prisma.groupMonth.findUnique({
    where: { groupId_monthNumber: { groupId: group.id, monthNumber } },
    include: {
      installments: {
        where: {
          status: { in: ['UNPAID', 'PARTIAL'] },
          member: { isArchived: false },
        },
        include: {
          member: {
            select: { id: true, memberCode: true, fullName: true, mobile: true },
          },
        },
        orderBy: { member: { memberCode: 'asc' } },
      },
    },
  });

  if (!groupMonth) {
    throw new AppError(`Month ${monthNumber} not found`, 404, 'MONTH_NOT_FOUND');
  }

  const pendingMembers = groupMonth.installments
    .map((inst) => {
      const { pendingAmountPaise } = calculateInstallmentBalance(
        inst.requiredAmountPaise,
        inst.paidAmountPaise
      );
      return {
        memberId: inst.member.id,
        memberCode: inst.member.memberCode,
        fullName: inst.member.fullName,
        mobile: inst.member.mobile,
        requiredAmountPaise: inst.requiredAmountPaise,
        paidAmountPaise: inst.paidAmountPaise,
        pendingAmountPaise,
        status: inst.status,
      };
    })
    .filter((m) => m.pendingAmountPaise > 0n);

  return serializeBigInts({
    group: { id: group.id, name: group.name },
    month: {
      id: groupMonth.id,
      monthNumber: groupMonth.monthNumber,
      collectionDate: groupMonth.collectionDate,
    },
    pendingMembers,
  });
}

export async function listReminders(
  ownerId: string,
  filters: { status?: string; monthNumber?: number } = {}
) {
  const group = await getActiveGroupOrThrow(ownerId);

  const where: {
    groupId: string;
    status?: ReminderStatus;
    groupMonth?: { monthNumber: number };
  } = { groupId: group.id };

  if (filters.status && filters.status !== 'ALL') {
    where.status = filters.status as ReminderStatus;
  }
  if (filters.monthNumber) {
    where.groupMonth = { monthNumber: filters.monthNumber };
  }

  const reminders = await prisma.reminder.findMany({
    where,
    include: {
      member: {
        select: { id: true, memberCode: true, fullName: true, mobile: true },
      },
      groupMonth: {
        select: { monthNumber: true, collectionDate: true },
      },
      approvedBy: {
        select: { id: true, name: true },
      },
    },
    orderBy: [{ createdAt: 'desc' }],
  });

  return serializeBigInts({ reminders });
}

export async function generateReminders(
  ownerId: string,
  userId: string,
  input: GenerateRemindersInput
) {
  const group = await getActiveGroupOrThrow(ownerId);
  const groupMonth = await prisma.groupMonth.findUnique({
    where: { groupId_monthNumber: { groupId: group.id, monthNumber: input.monthNumber } },
    include: {
      installments: {
        where: {
          status: { in: ['UNPAID', 'PARTIAL'] },
          member: { isArchived: false },
        },
        include: {
          member: true,
        },
      },
    },
  });

  if (!groupMonth) {
    throw new AppError(`Month ${input.monthNumber} not found`, 404, 'MONTH_NOT_FOUND');
  }

  let targets = groupMonth.installments;
  if (!input.selectAllPending) {
    const idSet = new Set(input.memberIds ?? []);
    if (idSet.size === 0) {
      throw new AppError('Select at least one pending member', 400, 'NO_MEMBERS_SELECTED');
    }
    targets = targets.filter((t) => idSet.has(t.memberId));
  }

  if (targets.length === 0) {
    throw new AppError('No pending balances found for selected members', 400, 'NO_PENDING_MEMBERS');
  }

  const scheduledDate = input.scheduledDate ? new Date(input.scheduledDate) : new Date();
  const collectionDateFormatted = formatDDMMYYYY(groupMonth.collectionDate);

  const created = await prisma.$transaction(async (tx) => {
    const list = [];
    for (const inst of targets) {
      const { pendingAmountPaise } = calculateInstallmentBalance(
        inst.requiredAmountPaise,
        inst.paidAmountPaise
      );
      if (pendingAmountPaise <= 0n) continue;

      const templateParams = {
        memberName: inst.member.fullName,
        groupName: group.name,
        monthNumber: groupMonth.monthNumber,
        pendingFormatted: formatINR(pendingAmountPaise),
        collectionDateFormatted,
      };

      const messageText = input.customTemplate?.trim()
        ? renderTemplate(input.customTemplate.trim(), templateParams)
        : buildDefaultReminderMessage(templateParams);

      const reminder = await tx.reminder.create({
        data: {
          groupId: group.id,
          memberId: inst.memberId,
          groupMonthId: groupMonth.id,
          pendingAmountPaise,
          messageText,
          status: 'DRAFT',
          scheduledDate,
        },
        include: {
          member: { select: { id: true, memberCode: true, fullName: true, mobile: true } },
          groupMonth: { select: { monthNumber: true, collectionDate: true } },
        },
      });
      list.push(reminder);
    }

    await tx.activityLog.create({
      data: {
        groupId: group.id,
        userId,
        action: 'REMINDERS_DRAFTED',
        entityType: 'REMINDER',
        entityId: groupMonth.id,
        metadata: { monthNumber: input.monthNumber, count: list.length },
      },
    });

    return list;
  });

  return serializeBigInts({ reminders: created });
}

export async function updateReminder(
  ownerId: string,
  userId: string,
  reminderId: string,
  data: { messageText?: string; scheduledDate?: string; markReviewed?: boolean }
) {
  const group = await getActiveGroupOrThrow(ownerId);
  const existing = await prisma.reminder.findFirst({
    where: { id: reminderId, groupId: group.id },
  });
  if (!existing) {
    throw new AppError('Reminder not found', 404, 'REMINDER_NOT_FOUND');
  }
  if (existing.status === 'CANCELLED' || existing.status === 'WHATSAPP_OPENED') {
    throw new AppError(
      'Cannot edit a reminder that is cancelled or already opened in WhatsApp',
      400,
      'REMINDER_LOCKED'
    );
  }

  const nextStatus: ReminderStatus = data.markReviewed
    ? 'REVIEWED'
    : existing.status === 'APPROVED'
    ? 'REVIEWED'
    : existing.status;

  const updated = await prisma.$transaction(async (tx) => {
    const reminder = await tx.reminder.update({
      where: { id: reminderId },
      data: {
        ...(data.messageText !== undefined ? { messageText: data.messageText.trim() } : {}),
        ...(data.scheduledDate !== undefined
          ? { scheduledDate: new Date(data.scheduledDate) }
          : {}),
        status: nextStatus,
        approvedById: null,
        approvedAt: null,
      },
      include: {
        member: { select: { id: true, memberCode: true, fullName: true, mobile: true } },
        groupMonth: { select: { monthNumber: true, collectionDate: true } },
      },
    });

    await tx.activityLog.create({
      data: {
        groupId: group.id,
        userId,
        action: 'REMINDER_UPDATED',
        entityType: 'REMINDER',
        entityId: reminder.id,
        metadata: { status: reminder.status },
      },
    });

    return reminder;
  });

  return serializeBigInts({ reminder: updated });
}

export async function approveReminder(ownerId: string, userId: string, reminderId: string) {
  const group = await getActiveGroupOrThrow(ownerId);
  const existing = await prisma.reminder.findFirst({
    where: { id: reminderId, groupId: group.id },
  });
  if (!existing) {
    throw new AppError('Reminder not found', 404, 'REMINDER_NOT_FOUND');
  }
  if (existing.status === 'CANCELLED') {
    throw new AppError('Cannot approve a cancelled reminder', 400, 'REMINDER_CANCELLED');
  }

  const now = new Date();
  const approved = await prisma.$transaction(async (tx) => {
    const reminder = await tx.reminder.update({
      where: { id: reminderId },
      data: {
        status: 'APPROVED',
        approvedById: userId,
        approvedAt: now,
      },
      include: {
        member: { select: { id: true, memberCode: true, fullName: true, mobile: true } },
        groupMonth: { select: { monthNumber: true, collectionDate: true } },
      },
    });

    await tx.activityLog.create({
      data: {
        groupId: group.id,
        userId,
        action: 'REMINDER_APPROVED',
        entityType: 'REMINDER',
        entityId: reminder.id,
        metadata: { memberId: reminder.memberId },
      },
    });

    return reminder;
  });

  return serializeBigInts({ reminder: approved });
}

export async function approveRemindersBulk(
  ownerId: string,
  userId: string,
  reminderIds: string[]
) {
  const group = await getActiveGroupOrThrow(ownerId);
  const now = new Date();

  const count = await prisma.$transaction(async (tx) => {
    const res = await tx.reminder.updateMany({
      where: {
        groupId: group.id,
        id: { in: reminderIds },
        status: { in: ['DRAFT', 'REVIEWED'] },
      },
      data: {
        status: 'APPROVED',
        approvedById: userId,
        approvedAt: now,
      },
    });

    await tx.activityLog.create({
      data: {
        groupId: group.id,
        userId,
        action: 'REMINDERS_BULK_APPROVED',
        entityType: 'REMINDER',
        entityId: group.id,
        metadata: { count: res.count, reminderIds },
      },
    });

    return res.count;
  });

  return { approvedCount: count };
}

export async function cancelReminder(ownerId: string, userId: string, reminderId: string) {
  const group = await getActiveGroupOrThrow(ownerId);
  const existing = await prisma.reminder.findFirst({
    where: { id: reminderId, groupId: group.id },
  });
  if (!existing) {
    throw new AppError('Reminder not found', 404, 'REMINDER_NOT_FOUND');
  }

  const cancelled = await prisma.$transaction(async (tx) => {
    const reminder = await tx.reminder.update({
      where: { id: reminderId },
      data: { status: 'CANCELLED' },
      include: {
        member: { select: { id: true, memberCode: true, fullName: true, mobile: true } },
        groupMonth: { select: { monthNumber: true, collectionDate: true } },
      },
    });

    await tx.activityLog.create({
      data: {
        groupId: group.id,
        userId,
        action: 'REMINDER_CANCELLED',
        entityType: 'REMINDER',
        entityId: reminder.id,
      },
    });

    return reminder;
  });

  return serializeBigInts({ reminder: cancelled });
}

/**
 * Generates click-to-WhatsApp URL ONLY if the reminder has explicit collector approval.
 * Marks status as WHATSAPP_OPENED (never falsely claiming automated delivery).
 */
export async function openReminderInWhatsApp(
  ownerId: string,
  userId: string,
  reminderId: string
) {
  const group = await getActiveGroupOrThrow(ownerId);
  const existing = await prisma.reminder.findFirst({
    where: { id: reminderId, groupId: group.id },
    include: { member: true, groupMonth: true },
  });
  if (!existing) {
    throw new AppError('Reminder not found', 404, 'REMINDER_NOT_FOUND');
  }

  if (existing.status !== 'APPROVED' && existing.status !== 'WHATSAPP_OPENED') {
    throw new AppError(
      'Reminder must be explicitly approved by the collector before sharing via WhatsApp',
      400,
      'REMINDER_NOT_APPROVED'
    );
  }

  const whatsappUrl = normalizeIndianWhatsAppUrl(existing.member.mobile, existing.messageText);

  const updated = await prisma.$transaction(async (tx) => {
    const reminder = await tx.reminder.update({
      where: { id: reminderId },
      data: {
        status: 'WHATSAPP_OPENED',
        openedAt: existing.openedAt ?? new Date(),
      },
      include: {
        member: { select: { id: true, memberCode: true, fullName: true, mobile: true } },
        groupMonth: { select: { monthNumber: true, collectionDate: true } },
      },
    });

    await tx.activityLog.create({
      data: {
        groupId: group.id,
        userId,
        action: 'REMINDER_WHATSAPP_OPENED',
        entityType: 'REMINDER',
        entityId: reminder.id,
        metadata: {
          memberCode: existing.member.memberCode,
          note: 'WhatsApp opened for manual collector send (delivery not auto-confirmed)',
        },
      },
    });

    return reminder;
  });

  return serializeBigInts({
    reminder: updated,
    whatsappUrl,
    deliveryNote: 'WhatsApp opened with pre-filled message. Delivery is manual by the collector.',
  });
}
