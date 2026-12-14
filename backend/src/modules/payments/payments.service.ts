import crypto from 'crypto';
import PDFDocument from 'pdfkit';
import { PaymentMethod, Prisma } from '@prisma/client';
import { prisma } from '../../config/prisma';
import {
  calculateInstallmentBalance,
  calculateMemberInstallmentPaise,
  calculateMonthExpectedFinancials,
  splitIncomingPayment,
} from '../../engine/calculations';
import { AppError } from '../../middleware/errorHandler';
import { formatDDMMYYYY } from '../../utils/date';
import { formatINR, rupeesToPaise, serializeBigInts } from '../../utils/money';

export interface RecordPaymentInput {
  memberId: string;
  monthNumber: number;
  amountRupees: number;
  method: PaymentMethod;
  upiReference?: string;
  notes?: string;
  idempotencyKey: string;
  paymentDate?: string;
}

export interface AllocateAdvanceInput {
  memberId: string;
  monthNumber: number;
  amountRupees: number;
  idempotencyKey: string;
  notes?: string;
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

function generateTransactionRef(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  const rand = crypto.randomBytes(3).toString('hex').toUpperCase();
  return `SL-${y}${m}${d}-${rand}`;
}

async function ensureMonthAndInstallmentTx(
  tx: Prisma.TransactionClient,
  group: {
    id: string;
    basicInstallmentPaise: bigint;
    additionalContributionPaise: bigint;
    collectorCommissionPaise: bigint;
  },
  monthNumber: number,
  memberId: string
) {
  const groupMonth = await tx.groupMonth.findUnique({
    where: { groupId_monthNumber: { groupId: group.id, monthNumber } },
  });
  if (!groupMonth) {
    throw new AppError(`Month ${monthNumber} not found`, 404, 'MONTH_NOT_FOUND');
  }

  const existingCount = await tx.monthlyInstallment.count({
    where: { groupMonthId: groupMonth.id },
  });

  if (existingCount === 0) {
    const activeMembers = await tx.member.findMany({
      where: { groupId: group.id, isArchived: false },
      orderBy: { memberCode: 'asc' },
    });

    const confirmedPriorPayouts = await tx.payout.findMany({
      where: {
        groupId: group.id,
        status: 'CONFIRMED',
        groupMonth: { monthNumber: { lt: monthNumber } },
      },
      select: { confirmedMemberId: true },
    });
    const priorSet = new Set(
      confirmedPriorPayouts.map((p) => p.confirmedMemberId).filter((id): id is string => Boolean(id))
    );

    const financials = calculateMonthExpectedFinancials(
      {
        basicInstallmentPaise: group.basicInstallmentPaise,
        additionalContributionPaise: group.additionalContributionPaise,
        collectorCommissionPaise: group.collectorCommissionPaise,
      },
      activeMembers.length,
      priorSet.size
    );

    for (const m of activeMembers) {
      await tx.monthlyInstallment.create({
        data: {
          groupId: group.id,
          groupMonthId: groupMonth.id,
          memberId: m.id,
          requiredAmountPaise: calculateMemberInstallmentPaise(group, priorSet.has(m.id)),
          paidAmountPaise: 0n,
          status: 'UNPAID',
        },
      });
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
  }

  let installment = await tx.monthlyInstallment.findUnique({
    where: { groupMonthId_memberId: { groupMonthId: groupMonth.id, memberId } },
  });

  if (!installment) {
    const confirmedPrior = await tx.payout.findFirst({
      where: {
        groupId: group.id,
        status: 'CONFIRMED',
        confirmedMemberId: memberId,
        groupMonth: { monthNumber: { lt: monthNumber } },
      },
      select: { id: true },
    });

    installment = await tx.monthlyInstallment.create({
      data: {
        groupId: group.id,
        groupMonthId: groupMonth.id,
        memberId,
        requiredAmountPaise: calculateMemberInstallmentPaise(group, Boolean(confirmedPrior)),
        paidAmountPaise: 0n,
        status: 'UNPAID',
      },
    });
  }

  return { groupMonth, installment };
}

export async function getPaymentContext(ownerId: string, memberId: string, monthNumber: number) {
  const group = await getActiveGroupOrThrow(ownerId);
  const member = await prisma.member.findFirst({
    where: { id: memberId, groupId: group.id },
  });
  if (!member) {
    throw new AppError('Member not found', 404, 'MEMBER_NOT_FOUND');
  }

  const groupMonth = await prisma.groupMonth.findUnique({
    where: { groupId_monthNumber: { groupId: group.id, monthNumber } },
  });
  if (!groupMonth) {
    throw new AppError(`Month ${monthNumber} not found`, 404, 'MONTH_NOT_FOUND');
  }

  const existingInstallment = await prisma.monthlyInstallment.findUnique({
    where: { groupMonthId_memberId: { groupMonthId: groupMonth.id, memberId } },
    include: {
      allocations: {
        where: { isReversed: false },
        include: {
          payment: {
            select: {
              id: true,
              transactionRef: true,
              method: true,
              upiReference: true,
              paymentDate: true,
              status: true,
            },
          },
        },
        orderBy: { createdAt: 'asc' },
      },
    },
  });

  let requiredAmountPaise: bigint;
  let paidAmountPaise: bigint;
  let status: string;

  if (existingInstallment) {
    requiredAmountPaise = existingInstallment.requiredAmountPaise;
    paidAmountPaise = existingInstallment.paidAmountPaise;
    status = existingInstallment.status;
  } else {
    const confirmedPrior = await prisma.payout.findFirst({
      where: {
        groupId: group.id,
        status: 'CONFIRMED',
        confirmedMemberId: memberId,
        groupMonth: { monthNumber: { lt: monthNumber } },
      },
      select: { id: true },
    });
    requiredAmountPaise = calculateMemberInstallmentPaise(group, Boolean(confirmedPrior));
    paidAmountPaise = 0n;
    status = 'UNPAID';
  }

  const { pendingAmountPaise } = calculateInstallmentBalance(
    requiredAmountPaise,
    paidAmountPaise,
    status === 'ADVANCE_PAID'
  );

  return serializeBigInts({
    member: {
      id: member.id,
      memberCode: member.memberCode,
      fullName: member.fullName,
      mobile: member.mobile,
      advanceBalancePaise: member.advanceBalancePaise,
      hasReceivedPayout: member.hasReceivedPayout,
    },
    month: {
      monthNumber: groupMonth.monthNumber,
      collectionDate: groupMonth.collectionDate,
    },
    installment: {
      requiredAmountPaise,
      paidAmountPaise,
      pendingAmountPaise,
      status,
    },
    previousPayments: existingInstallment?.allocations ?? [],
  });
}

export async function recordPayment(
  ownerId: string,
  userId: string,
  input: RecordPaymentInput
) {
  const group = await getActiveGroupOrThrow(ownerId);

  const existingIdempotent = await prisma.payment.findUnique({
    where: { idempotencyKey: input.idempotencyKey },
    include: {
      member: { select: { id: true, memberCode: true, fullName: true, advanceBalancePaise: true } },
      allocations: true,
    },
  });
  if (existingIdempotent) {
    return serializeBigInts({ payment: existingIdempotent, duplicatePrevented: true });
  }

  const amountPaise = rupeesToPaise(input.amountRupees);
  if (amountPaise <= 0n) {
    throw new AppError('Payment amount must be greater than zero', 400, 'INVALID_AMOUNT');
  }

  const payment = await prisma.$transaction(async (tx) => {
    const member = await tx.member.findFirst({
      where: { id: input.memberId, groupId: group.id },
    });
    if (!member) {
      throw new AppError('Member not found', 404, 'MEMBER_NOT_FOUND');
    }
    if (member.isArchived) {
      throw new AppError('Cannot record payment for an archived member', 400, 'MEMBER_ARCHIVED');
    }

    const { groupMonth, installment } = await ensureMonthAndInstallmentTx(
      tx,
      group,
      input.monthNumber,
      member.id
    );

    const split = splitIncomingPayment(
      installment.requiredAmountPaise,
      installment.paidAmountPaise,
      amountPaise
    );

    const transactionRef = generateTransactionRef();
    const paymentDate = input.paymentDate ? new Date(input.paymentDate) : new Date();

    const createdPayment = await tx.payment.create({
      data: {
        groupId: group.id,
        memberId: member.id,
        transactionRef,
        idempotencyKey: input.idempotencyKey,
        totalAmountPaise: amountPaise,
        allocatedAmountPaise: split.allocatedToInstallmentPaise,
        advanceAmountPaise: split.unallocatedAdvancePaise,
        method: input.method,
        upiReference: input.upiReference?.trim() || null,
        notes: input.notes?.trim() || null,
        status: 'COMPLETED',
        paymentDate,
        isDemo: false,
        createdById: userId,
      },
    });

    if (split.allocatedToInstallmentPaise > 0n) {
      await tx.paymentAllocation.create({
        data: {
          groupId: group.id,
          paymentId: createdPayment.id,
          installmentId: installment.id,
          amountPaise: split.allocatedToInstallmentPaise,
          allocationType: 'DIRECT',
        },
      });

      await tx.monthlyInstallment.update({
        where: { id: installment.id },
        data: {
          paidAmountPaise: split.newPaidAmountPaise,
          status: split.newStatus,
        },
      });
    }

    if (split.unallocatedAdvancePaise > 0n) {
      await tx.member.update({
        where: { id: member.id },
        data: {
          advanceBalancePaise: { increment: split.unallocatedAdvancePaise },
        },
      });
    }

    await tx.transaction.create({
      data: {
        groupId: group.id,
        memberId: member.id,
        type: 'PAYMENT_IN',
        referenceId: transactionRef,
        amountPaise,
        direction: 'CREDIT',
        description: `Month ${groupMonth.monthNumber} payment (${input.method})${
          split.unallocatedAdvancePaise > 0n
            ? ` incl. ${formatINR(split.unallocatedAdvancePaise)} advance`
            : ''
        }`,
        occurredAt: paymentDate,
        createdById: userId,
      },
    });

    await tx.activityLog.create({
      data: {
        groupId: group.id,
        userId,
        action: 'PAYMENT_RECORDED',
        entityType: 'PAYMENT',
        entityId: createdPayment.id,
        metadata: {
          transactionRef,
          memberCode: member.memberCode,
          monthNumber: groupMonth.monthNumber,
          totalRupees: input.amountRupees,
          allocatedPaise: Number(split.allocatedToInstallmentPaise),
          advancePaise: Number(split.unallocatedAdvancePaise),
          method: input.method,
        },
      },
    });

    return tx.payment.findUnique({
      where: { id: createdPayment.id },
      include: {
        member: { select: { id: true, memberCode: true, fullName: true, advanceBalancePaise: true } },
        allocations: true,
      },
    });
  });

  return serializeBigInts({ payment, duplicatePrevented: false });
}

export async function allocateMemberAdvance(
  ownerId: string,
  userId: string,
  input: AllocateAdvanceInput
) {
  const group = await getActiveGroupOrThrow(ownerId);
  const allocatePaise = rupeesToPaise(input.amountRupees);
  if (allocatePaise <= 0n) {
    throw new AppError('Allocation amount must be greater than zero', 400, 'INVALID_AMOUNT');
  }

  const result = await prisma.$transaction(async (tx) => {
    const member = await tx.member.findFirst({
      where: { id: input.memberId, groupId: group.id },
    });
    if (!member) {
      throw new AppError('Member not found', 404, 'MEMBER_NOT_FOUND');
    }
    if (member.advanceBalancePaise < allocatePaise) {
      throw new AppError(
        `Insufficient advance balance. Available: ${formatINR(member.advanceBalancePaise)}`,
        400,
        'INSUFFICIENT_ADVANCE'
      );
    }

    const { groupMonth, installment } = await ensureMonthAndInstallmentTx(
      tx,
      group,
      input.monthNumber,
      member.id
    );

    const pendingPaise =
      installment.requiredAmountPaise > installment.paidAmountPaise
        ? installment.requiredAmountPaise - installment.paidAmountPaise
        : 0n;

    if (pendingPaise === 0n) {
      throw new AppError(
        `Month ${input.monthNumber} installment is already fully paid`,
        400,
        'INSTALLMENT_ALREADY_PAID'
      );
    }
    if (allocatePaise > pendingPaise) {
      throw new AppError(
        `Cannot allocate more than remaining balance (${formatINR(pendingPaise)})`,
        400,
        'EXCEEDS_PENDING_BALANCE'
      );
    }

    // FIFO-link allocations to completed payments with remaining unallocated advance
    const advancePayments = await tx.payment.findMany({
      where: {
        groupId: group.id,
        memberId: member.id,
        status: 'COMPLETED',
        advanceAmountPaise: { gt: 0n },
      },
      include: {
        allocations: {
          where: { allocationType: 'ADVANCE_ALLOCATION', isReversed: false },
          select: { amountPaise: true },
        },
      },
      orderBy: { paymentDate: 'asc' },
    });

    let remaining = allocatePaise;
    for (const p of advancePayments) {
      if (remaining === 0n) break;
      const alreadyUsed = p.allocations.reduce((s, a) => s + a.amountPaise, 0n);
      const avail = p.advanceAmountPaise > alreadyUsed ? p.advanceAmountPaise - alreadyUsed : 0n;
      if (avail <= 0n) continue;

      const take = remaining <= avail ? remaining : avail;
      await tx.paymentAllocation.create({
        data: {
          groupId: group.id,
          paymentId: p.id,
          installmentId: installment.id,
          amountPaise: take,
          allocationType: 'ADVANCE_ALLOCATION',
        },
      });
      remaining -= take;
    }

    if (remaining > 0n) {
      throw new AppError('Could not reconcile advance source payments', 409, 'ADVANCE_MISMATCH');
    }

    const newPaid = installment.paidAmountPaise + allocatePaise;
    const { pendingAmountPaise, status } = calculateInstallmentBalance(
      installment.requiredAmountPaise,
      newPaid,
      true
    );

    const updatedInstallment = await tx.monthlyInstallment.update({
      where: { id: installment.id },
      data: { paidAmountPaise: newPaid, status },
    });

    const updatedMember = await tx.member.update({
      where: { id: member.id },
      data: { advanceBalancePaise: { decrement: allocatePaise } },
    });

    await tx.activityLog.create({
      data: {
        groupId: group.id,
        userId,
        action: 'ADVANCE_ALLOCATED',
        entityType: 'MONTHLY_INSTALLMENT',
        entityId: installment.id,
        metadata: {
          memberCode: member.memberCode,
          monthNumber: groupMonth.monthNumber,
          allocatedPaise: Number(allocatePaise),
          notes: input.notes,
        },
      },
    });

    return {
      installment: updatedInstallment,
      pendingAmountPaise,
      remainingAdvancePaise: updatedMember.advanceBalancePaise,
    };
  });

  return serializeBigInts(result);
}

export async function reversePayment(
  ownerId: string,
  userId: string,
  paymentId: string,
  reason: string
) {
  const group = await getActiveGroupOrThrow(ownerId);

  const reversed = await prisma.$transaction(async (tx) => {
    const payment = await tx.payment.findFirst({
      where: { id: paymentId, groupId: group.id },
      include: {
        member: true,
        allocations: {
          where: { isReversed: false },
          include: { installment: true },
        },
      },
    });

    if (!payment) {
      throw new AppError('Payment not found', 404, 'PAYMENT_NOT_FOUND');
    }
    if (payment.status === 'REVERSED') {
      throw new AppError('Payment is already reversed', 400, 'ALREADY_REVERSED');
    }

    // Track how much of this payment's advance was already allocated vs still sitting in advanceBalancePaise
    const allocatedFromAdvance = payment.allocations
      .filter((a) => a.allocationType === 'ADVANCE_ALLOCATION')
      .reduce((s, a) => s + a.amountPaise, 0n);

    const unallocatedAdvanceFromThisPayment =
      payment.advanceAmountPaise > allocatedFromAdvance
        ? payment.advanceAmountPaise - allocatedFromAdvance
        : 0n;

    if (unallocatedAdvanceFromThisPayment > payment.member.advanceBalancePaise) {
      throw new AppError(
        'Cannot reverse payment because member advance balance is lower than unallocated advance',
        409,
        'ADVANCE_CONFLICT'
      );
    }

    // Mark payment reversed (preserving original record)
    const updatedPayment = await tx.payment.update({
      where: { id: payment.id },
      data: {
        status: 'REVERSED',
        reversalReason: reason.trim(),
      },
    });

    // Reverse all allocations belonging to this payment & recalculate each affected installment
    const affectedInstallmentIds = Array.from(
      new Set(payment.allocations.map((a) => a.installmentId))
    );

    await tx.paymentAllocation.updateMany({
      where: { paymentId: payment.id, isReversed: false },
      data: { isReversed: true },
    });

    for (const instId of affectedInstallmentIds) {
      const inst = await tx.monthlyInstallment.findUnique({ where: { id: instId } });
      if (!inst) continue;

      const validAllocations = await tx.paymentAllocation.findMany({
        where: { installmentId: instId, isReversed: false },
      });
      const validPaid = validAllocations.reduce((s, a) => s + a.amountPaise, 0n);
      const hadAdv = validAllocations.some((a) => a.allocationType === 'ADVANCE_ALLOCATION');
      const { status } = calculateInstallmentBalance(inst.requiredAmountPaise, validPaid, hadAdv);

      await tx.monthlyInstallment.update({
        where: { id: instId },
        data: { paidAmountPaise: validPaid, status },
      });
    }

    if (unallocatedAdvanceFromThisPayment > 0n) {
      await tx.member.update({
        where: { id: payment.memberId },
        data: {
          advanceBalancePaise: { decrement: unallocatedAdvanceFromThisPayment },
        },
      });
    }

    await tx.transaction.create({
      data: {
        groupId: group.id,
        memberId: payment.memberId,
        type: 'PAYMENT_REVERSAL',
        referenceId: `REV-${payment.transactionRef}`,
        amountPaise: payment.totalAmountPaise,
        direction: 'DEBIT',
        description: `Reversal of ${payment.transactionRef}: ${reason.trim()}`,
        createdById: userId,
      },
    });

    await tx.activityLog.create({
      data: {
        groupId: group.id,
        userId,
        action: 'PAYMENT_REVERSED',
        entityType: 'PAYMENT',
        entityId: payment.id,
        metadata: {
          transactionRef: payment.transactionRef,
          amountPaise: Number(payment.totalAmountPaise),
          reason: reason.trim(),
        },
      },
    });

    return updatedPayment;
  });

  return serializeBigInts(reversed);
}

export async function listPayments(
  ownerId: string,
  filters: { search?: string; status?: string; method?: string } = {}
) {
  const group = await getActiveGroupOrThrow(ownerId);

  const where: Prisma.PaymentWhereInput = { groupId: group.id };
  if (filters.status && filters.status !== 'ALL') {
    where.status = filters.status as 'COMPLETED' | 'REVERSED';
  }
  if (filters.method && filters.method !== 'ALL') {
    where.method = filters.method as PaymentMethod;
  }
  if (filters.search?.trim()) {
    const q = filters.search.trim();
    where.OR = [
      { transactionRef: { contains: q } },
      { upiReference: { contains: q } },
      { member: { fullName: { contains: q } } },
      { member: { memberCode: { contains: q } } },
    ];
  }

  const payments = await prisma.payment.findMany({
    where,
    include: {
      member: {
        select: { id: true, memberCode: true, fullName: true, mobile: true },
      },
      allocations: {
        include: {
          installment: {
            include: { groupMonth: { select: { monthNumber: true } } },
          },
        },
      },
    },
    orderBy: { paymentDate: 'desc' },
    take: 100,
  });

  return serializeBigInts({ payments });
}

export async function generatePaymentReceiptPdf(ownerId: string, paymentId: string): Promise<Buffer> {
  const group = await getActiveGroupOrThrow(ownerId);
  const payment = await prisma.payment.findFirst({
    where: { id: paymentId, groupId: group.id },
    include: {
      member: true,
      allocations: {
        include: {
          installment: {
            include: { groupMonth: true },
          },
        },
      },
    },
  });

  if (!payment) {
    throw new AppError('Payment not found', 404, 'PAYMENT_NOT_FOUND');
  }

  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: 'A5', margin: 36 });
    const chunks: Buffer[] = [];
    doc.on('data', (c: Buffer) => chunks.push(c));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    doc.fontSize(18).fillColor('#0f2942').text('SahajLedger', { align: 'left' });
    doc.fontSize(9).fillColor('#475569').text('Simple Collections. Transparent Records. Stronger Communities.');
    doc.moveDown(0.5);
    doc.moveTo(36, doc.y).lineTo(384, doc.y).strokeColor('#e2e8f0').stroke();
    doc.moveDown(0.8);

    doc.fontSize(13).fillColor('#0f2942').text('PAYMENT RECEIPT');
    doc.moveDown(0.4);

    const rows: Array<[string, string]> = [
      ['Transaction ID', payment.transactionRef],
      ['Status', payment.status],
      ['Date', formatDDMMYYYY(payment.paymentDate)],
      ['Collection Group', group.name],
      ['Member', `${payment.member.fullName} (${payment.member.memberCode})`],
      ['Mobile', payment.member.mobile],
      ['Total Amount Paid', formatINR(payment.totalAmountPaise)],
      ['Allocated to Installments', formatINR(payment.allocatedAmountPaise)],
      ['Unallocated Advance', formatINR(payment.advanceAmountPaise)],
      ['Payment Method', payment.method],
    ];

    if (payment.upiReference) rows.push(['Reference / UTR', payment.upiReference]);
    if (payment.notes) rows.push(['Notes', payment.notes]);
    if (payment.status === 'REVERSED' && payment.reversalReason) {
      rows.push(['Reversal Reason', payment.reversalReason]);
    }

    for (const [label, val] of rows) {
      doc.fontSize(9.5).fillColor('#475569').text(`${label}:`, { continued: true });
      doc.fillColor('#0f172a').text(`  ${val}`);
      doc.moveDown(0.25);
    }

    if (payment.allocations.length > 0) {
      doc.moveDown(0.5);
      doc.fontSize(10).fillColor('#0f2942').text('Installment Breakdown');
      doc.moveDown(0.25);
      for (const a of payment.allocations) {
        doc
          .fontSize(9)
          .fillColor('#0f172a')
          .text(
            `• Month ${a.installment.groupMonth.monthNumber} (${a.allocationType}): ${formatINR(
              a.amountPaise
            )}${a.isReversed ? ' [REVERSED]' : ''}`
          );
      }
    }

    doc.moveDown(1.2);
    doc.fontSize(8).fillColor('#475569').text('Generated by SahajLedger • Authorized Collector Record');
    doc.end();
  });
}
