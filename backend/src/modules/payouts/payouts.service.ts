import crypto from 'crypto';
import PDFDocument from 'pdfkit';
import { PaymentMethod } from '@prisma/client';
import { prisma } from '../../config/prisma';
import {
  calculateInstallmentBalance,
  calculateMemberInstallmentPaise,
  calculateMonthExpectedFinancials,
} from '../../engine/calculations';
import { AppError } from '../../middleware/errorHandler';
import { formatDDMMYYYY } from '../../utils/date';
import { formatINR, rupeesToPaise, serializeBigInts } from '../../utils/money';

export interface ConfirmPayoutInput {
  memberId: string;
  actualAmountRupees: number;
  method: PaymentMethod;
  reference?: string;
  notes?: string;
  idempotencyKey: string;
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

function generateReceiptNumber(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  const rand = crypto.randomBytes(3).toString('hex').toUpperCase();
  return `PAY-${y}${m}${d}-${rand}`;
}

export async function listPayouts(ownerId: string) {
  const group = await getActiveGroupOrThrow(ownerId);

  const [payouts, members] = await Promise.all([
    prisma.payout.findMany({
      where: { groupId: group.id },
      include: {
        groupMonth: {
          select: { monthNumber: true, collectionDate: true, status: true },
        },
        assignedMember: {
          select: { id: true, memberCode: true, fullName: true, mobile: true },
        },
        confirmedMember: {
          select: { id: true, memberCode: true, fullName: true, mobile: true },
        },
        payoutTransaction: true,
      },
      orderBy: { groupMonth: { monthNumber: 'asc' } },
    }),
    prisma.member.findMany({
      where: { groupId: group.id, isArchived: false },
      select: {
        id: true,
        memberCode: true,
        fullName: true,
        mobile: true,
        assignedPayoutMonth: true,
        hasReceivedPayout: true,
        confirmedPayoutMonth: true,
      },
      orderBy: { memberCode: 'asc' },
    }),
  ]);

  return serializeBigInts({
    group: {
      id: group.id,
      name: group.name,
      durationMonths: group.durationMonths,
    },
    payouts,
    members,
  });
}

export async function assignPayoutRecipient(
  ownerId: string,
  userId: string,
  monthNumber: number,
  memberId: string | null
) {
  const group = await getActiveGroupOrThrow(ownerId);

  const result = await prisma.$transaction(async (tx) => {
    const groupMonth = await tx.groupMonth.findUnique({
      where: { groupId_monthNumber: { groupId: group.id, monthNumber } },
      include: { payout: true },
    });
    if (!groupMonth || !groupMonth.payout) {
      throw new AppError(`Month ${monthNumber} payout not found`, 404, 'PAYOUT_NOT_FOUND');
    }
    if (groupMonth.payout.status === 'CONFIRMED') {
      throw new AppError(
        'Cannot change recipient after payout has been confirmed',
        400,
        'PAYOUT_ALREADY_CONFIRMED'
      );
    }

    if (memberId) {
      const member = await tx.member.findFirst({
        where: { id: memberId, groupId: group.id, isArchived: false },
      });
      if (!member) {
        throw new AppError('Active member not found', 404, 'MEMBER_NOT_FOUND');
      }
      if (member.hasReceivedPayout) {
        throw new AppError(
          `${member.fullName} has already received a confirmed payout`,
          409,
          'DUPLICATE_PAYOUT_MEMBER'
        );
      }

      const otherAssigned = await tx.payout.findFirst({
        where: {
          groupId: group.id,
          assignedMemberId: member.id,
          id: { not: groupMonth.payout.id },
        },
        include: { groupMonth: { select: { monthNumber: true } } },
      });
      if (otherAssigned) {
        throw new AppError(
          `${member.fullName} is already assigned to Month ${otherAssigned.groupMonth.monthNumber}`,
          409,
          'DUPLICATE_ASSIGNMENT'
        );
      }
    }

    // Clear previous assignedMember's assignedPayoutMonth if any
    if (groupMonth.payout.assignedMemberId && groupMonth.payout.assignedMemberId !== memberId) {
      await tx.member.update({
        where: { id: groupMonth.payout.assignedMemberId },
        data: { assignedPayoutMonth: null },
      });
    }

    const updatedPayout = await tx.payout.update({
      where: { id: groupMonth.payout.id },
      data: {
        assignedMemberId: memberId,
        status: memberId ? 'ASSIGNED' : 'UNASSIGNED',
        assignedAt: memberId ? new Date() : null,
      },
      include: {
        assignedMember: { select: { id: true, memberCode: true, fullName: true } },
      },
    });

    if (memberId) {
      await tx.member.update({
        where: { id: memberId },
        data: { assignedPayoutMonth: monthNumber },
      });
    }

    await tx.activityLog.create({
      data: {
        groupId: group.id,
        userId,
        action: memberId ? 'PAYOUT_ASSIGNED' : 'PAYOUT_UNASSIGNED',
        entityType: 'PAYOUT',
        entityId: updatedPayout.id,
        metadata: { monthNumber, memberId },
      },
    });

    return updatedPayout;
  });

  return serializeBigInts({ payout: result });
}

export async function confirmPayout(
  ownerId: string,
  userId: string,
  monthNumber: number,
  input: ConfirmPayoutInput
) {
  const group = await getActiveGroupOrThrow(ownerId);

  const existingIdempotent = await prisma.payoutTransaction.findUnique({
    where: { idempotencyKey: input.idempotencyKey },
    include: {
      payout: true,
      member: { select: { id: true, memberCode: true, fullName: true } },
    },
  });
  if (existingIdempotent) {
    return serializeBigInts({ payoutTransaction: existingIdempotent, duplicatePrevented: true });
  }

  const actualAmountPaise = rupeesToPaise(input.actualAmountRupees);
  if (actualAmountPaise <= 0n) {
    throw new AppError('Actual payout amount must be greater than zero', 400, 'INVALID_AMOUNT');
  }

  const confirmed = await prisma.$transaction(async (tx) => {
    const groupMonth = await tx.groupMonth.findUnique({
      where: { groupId_monthNumber: { groupId: group.id, monthNumber } },
      include: { payout: true },
    });
    if (!groupMonth || !groupMonth.payout) {
      throw new AppError(`Month ${monthNumber} payout not found`, 404, 'PAYOUT_NOT_FOUND');
    }
    if (groupMonth.payout.status === 'CONFIRMED') {
      throw new AppError(
        `Payout for Month ${monthNumber} is already confirmed`,
        409,
        'PAYOUT_ALREADY_CONFIRMED'
      );
    }

    const member = await tx.member.findFirst({
      where: { id: input.memberId, groupId: group.id, isArchived: false },
    });
    if (!member) {
      throw new AppError('Active member not found', 404, 'MEMBER_NOT_FOUND');
    }
    if (member.hasReceivedPayout) {
      throw new AppError(
        `${member.fullName} has already received a confirmed payout in Month ${member.confirmedPayoutMonth}`,
        409,
        'DUPLICATE_PAYOUT_MEMBER'
      );
    }

    const now = new Date();
    const receiptNumber = generateReceiptNumber();

    // Update payout record
    const updatedPayout = await tx.payout.update({
      where: { id: groupMonth.payout.id },
      data: {
        assignedMemberId: member.id,
        confirmedMemberId: member.id,
        actualAmountPaise,
        status: 'CONFIRMED',
        confirmedAt: now,
      },
    });

    const payoutTx = await tx.payoutTransaction.create({
      data: {
        groupId: group.id,
        payoutId: updatedPayout.id,
        memberId: member.id,
        receiptNumber,
        idempotencyKey: input.idempotencyKey,
        amountPaise: actualAmountPaise,
        method: input.method,
        reference: input.reference?.trim() || null,
        notes: input.notes?.trim() || null,
        confirmedById: userId,
        paidAt: now,
      },
      include: {
        member: { select: { id: true, memberCode: true, fullName: true } },
      },
    });

    // Mark member as confirmed recipient
    await tx.member.update({
      where: { id: member.id },
      data: {
        hasReceivedPayout: true,
        confirmedPayoutMonth: monthNumber,
        assignedPayoutMonth: monthNumber,
      },
    });

    // Close current month & open next month if upcoming
    await tx.groupMonth.update({
      where: { id: groupMonth.id },
      data: { status: 'CLOSED' },
    });

    const nextMonth = await tx.groupMonth.findUnique({
      where: { groupId_monthNumber: { groupId: group.id, monthNumber: monthNumber + 1 } },
    });
    if (nextMonth && nextMonth.status === 'UPCOMING') {
      await tx.groupMonth.update({
        where: { id: nextMonth.id },
        data: { status: 'OPEN' },
      });
    }

    // Recalculate all subsequent months (R increases by 1) and update any existing future installments for this member
    const activeMembersCount = await tx.member.count({
      where: { groupId: group.id, isArchived: false },
    });
    const confirmedPayoutsAll = await tx.payout.findMany({
      where: { groupId: group.id, status: 'CONFIRMED' },
      include: { groupMonth: { select: { monthNumber: true } } },
    });

    const futureMonths = await tx.groupMonth.findMany({
      where: { groupId: group.id, monthNumber: { gt: monthNumber } },
      orderBy: { monthNumber: 'asc' },
    });

    const newInstallmentPaise = calculateMemberInstallmentPaise(group, true);

    for (const fm of futureMonths) {
      const priorCount = confirmedPayoutsAll.filter(
        (p) => p.groupMonth.monthNumber < fm.monthNumber
      ).length;

      const financials = calculateMonthExpectedFinancials(
        {
          basicInstallmentPaise: group.basicInstallmentPaise,
          additionalContributionPaise: group.additionalContributionPaise,
          collectorCommissionPaise: group.collectorCommissionPaise,
        },
        activeMembersCount,
        priorCount
      );

      await tx.groupMonth.update({
        where: { id: fm.id },
        data: {
          activeMembersCount: financials.activeMembersCount,
          previousRecipientsCount: financials.previousRecipientsCount,
          expectedCollectionPaise: financials.expectedCollectionPaise,
          expectedPayoutPaise: financials.expectedPayoutPaise,
        },
      });

      await tx.payout.updateMany({
        where: { groupMonthId: fm.id, status: { not: 'CONFIRMED' } },
        data: { expectedAmountPaise: financials.expectedPayoutPaise },
      });

      const existingMemberInst = await tx.monthlyInstallment.findUnique({
        where: { groupMonthId_memberId: { groupMonthId: fm.id, memberId: member.id } },
      });
      if (existingMemberInst) {
        const { status } = calculateInstallmentBalance(
          newInstallmentPaise,
          existingMemberInst.paidAmountPaise,
          existingMemberInst.status === 'ADVANCE_PAID'
        );
        await tx.monthlyInstallment.update({
          where: { id: existingMemberInst.id },
          data: { requiredAmountPaise: newInstallmentPaise, status },
        });
      }
    }

    await tx.transaction.create({
      data: {
        groupId: group.id,
        memberId: member.id,
        type: 'PAYOUT_OUT',
        referenceId: receiptNumber,
        amountPaise: actualAmountPaise,
        direction: 'DEBIT',
        description: `Month ${monthNumber} payout confirmed (${input.method})`,
        occurredAt: now,
        createdById: userId,
      },
    });

    await tx.activityLog.create({
      data: {
        groupId: group.id,
        userId,
        action: 'PAYOUT_CONFIRMED',
        entityType: 'PAYOUT',
        entityId: updatedPayout.id,
        metadata: {
          monthNumber,
          memberCode: member.memberCode,
          receiptNumber,
          expectedPaise: Number(groupMonth.payout.expectedAmountPaise),
          actualPaise: Number(actualAmountPaise),
          method: input.method,
        },
      },
    });

    return payoutTx;
  });

  return serializeBigInts({ payoutTransaction: confirmed, duplicatePrevented: false });
}

export async function generatePayoutReceiptPdf(
  ownerId: string,
  monthNumber: number
): Promise<Buffer> {
  const group = await getActiveGroupOrThrow(ownerId);
  const groupMonth = await prisma.groupMonth.findUnique({
    where: { groupId_monthNumber: { groupId: group.id, monthNumber } },
    include: {
      payout: {
        include: {
          confirmedMember: true,
          payoutTransaction: true,
        },
      },
    },
  });

  const payout = groupMonth?.payout;
  if (!payout || payout.status !== 'CONFIRMED' || !payout.payoutTransaction || !payout.confirmedMember) {
    throw new AppError('Confirmed payout receipt not found', 404, 'RECEIPT_NOT_FOUND');
  }

  const pt = payout.payoutTransaction;
  const member = payout.confirmedMember;

  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: 'A5', margin: 36 });
    const chunks: Buffer[] = [];
    doc.on('data', (c: Buffer) => chunks.push(c));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    doc.fontSize(18).fillColor('#0f2942').text('SahajLedger');
    doc.fontSize(9).fillColor('#475569').text('Simple Collections. Transparent Records. Stronger Communities.');
    doc.moveDown(0.5);
    doc.moveTo(36, doc.y).lineTo(384, doc.y).strokeColor('#e2e8f0').stroke();
    doc.moveDown(0.8);

    doc.fontSize(13).fillColor('#0f2942').text('PAYOUT RECEIPT');
    doc.moveDown(0.4);

    const rows: Array<[string, string]> = [
      ['Receipt Number', pt.receiptNumber],
      ['Month', `Month ${monthNumber} (${formatDDMMYYYY(groupMonth.collectionDate)})`],
      ['Payout Date', formatDDMMYYYY(pt.paidAt)],
      ['Collection Group', group.name],
      ['Recipient', `${member.fullName} (${member.memberCode})`],
      ['Mobile', member.mobile],
      ['Expected Payout', formatINR(payout.expectedAmountPaise)],
      ['Actual Payout Paid', formatINR(pt.amountPaise)],
      ['Payment Method', pt.method],
    ];

    if (pt.reference) rows.push(['Reference / UTR', pt.reference]);
    if (pt.notes) rows.push(['Notes', pt.notes]);

    for (const [label, val] of rows) {
      doc.fontSize(9.5).fillColor('#475569').text(`${label}:`, { continued: true });
      doc.fillColor('#0f172a').text(`  ${val}`);
      doc.moveDown(0.25);
    }

    doc.moveDown(1);
    doc
      .fontSize(8.5)
      .fillColor('#059669')
      .text(
        `Note: Member's monthly installment increases by ${formatINR(
          group.additionalContributionPaise
        )} from Month ${monthNumber + 1} onward.`
      );
    doc.moveDown(0.8);
    doc.fontSize(8).fillColor('#475569').text('Generated by SahajLedger • Authorized Collector Record');
    doc.end();
  });
}
