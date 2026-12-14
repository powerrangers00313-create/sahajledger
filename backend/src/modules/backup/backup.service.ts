import crypto from 'crypto';
import { prisma } from '../../config/prisma';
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

function computeChecksum(payloadString: string): string {
  return crypto.createHash('sha256').update(payloadString, 'utf8').digest('hex');
}

export async function listBackupRecords(ownerId: string) {
  const group = await getActiveGroupOrThrow(ownerId);
  const records = await prisma.backupRecord.findMany({
    where: { groupId: group.id },
    include: { createdBy: { select: { name: true, email: true } } },
    orderBy: { createdAt: 'desc' },
    take: 50,
  });
  return serializeBigInts({ records });
}

export async function createGroupBackup(ownerId: string, userId: string) {
  const group = await getActiveGroupOrThrow(ownerId);

  const [
    members,
    months,
    installments,
    payments,
    allocations,
    payouts,
    payoutTransactions,
    reminders,
    transactions,
  ] = await Promise.all([
    prisma.member.findMany({ where: { groupId: group.id } }),
    prisma.groupMonth.findMany({ where: { groupId: group.id } }),
    prisma.monthlyInstallment.findMany({ where: { groupId: group.id } }),
    prisma.payment.findMany({ where: { groupId: group.id } }),
    prisma.paymentAllocation.findMany({ where: { groupId: group.id } }),
    prisma.payout.findMany({ where: { groupId: group.id } }),
    prisma.payoutTransaction.findMany({ where: { groupId: group.id } }),
    prisma.reminder.findMany({ where: { groupId: group.id } }),
    prisma.transaction.findMany({ where: { groupId: group.id } }),
  ]);

  const snapshot = serializeBigInts({
    version: '1.0',
    exportedAt: new Date().toISOString(),
    group,
    members,
    months,
    installments,
    payments,
    allocations,
    payouts,
    payoutTransactions,
    reminders,
    transactions,
  });

  const payloadJson = JSON.stringify(snapshot);
  const checksum = computeChecksum(payloadJson);
  const sizeBytes = BigInt(Buffer.byteLength(payloadJson, 'utf8'));
  const fileName = `sahajledger-backup-${new Date().toISOString().slice(0, 10)}.json`;

  const record = await prisma.$transaction(async (tx) => {
    const rec = await tx.backupRecord.create({
      data: {
        groupId: group.id,
        fileName,
        checksum,
        sizeBytes,
        status: 'CREATED',
        createdById: userId,
      },
    });

    await tx.activityLog.create({
      data: {
        groupId: group.id,
        userId,
        action: 'BACKUP_CREATED',
        entityType: 'BACKUP_RECORD',
        entityId: rec.id,
        metadata: { fileName, checksum, sizeBytes: Number(sizeBytes) },
      },
    });

    return rec;
  });

  return serializeBigInts({
    record,
    checksum,
    backup: snapshot,
  });
}

export async function verifyGroupBackup(
  ownerId: string,
  userId: string,
  backupPayload: Record<string, unknown>,
  expectedChecksum?: string
) {
  const group = await getActiveGroupOrThrow(ownerId);
  const payloadJson = JSON.stringify(backupPayload);
  const computedChecksum = computeChecksum(payloadJson);

  if (expectedChecksum && expectedChecksum !== computedChecksum) {
    throw new AppError('Backup checksum mismatch — file may be corrupted', 400, 'CHECKSUM_MISMATCH');
  }

  const membersCount = Array.isArray(backupPayload.members) ? backupPayload.members.length : 0;
  const paymentsCount = Array.isArray(backupPayload.payments) ? backupPayload.payments.length : 0;
  const payoutsCount = Array.isArray(backupPayload.payouts) ? backupPayload.payouts.length : 0;

  const record = await prisma.backupRecord.create({
    data: {
      groupId: group.id,
      fileName: `verified-${new Date().toISOString().slice(0, 10)}.json`,
      checksum: computedChecksum,
      sizeBytes: BigInt(Buffer.byteLength(payloadJson, 'utf8')),
      status: 'VERIFIED',
      createdById: userId,
    },
  });

  return serializeBigInts({
    verified: true,
    checksum: computedChecksum,
    counts: { membersCount, paymentsCount, payoutsCount },
    record,
  });
}

export async function runFinancialReconciliation(ownerId: string) {
  const group = await getActiveGroupOrThrow(ownerId);

  const [payments, allocations, installments, members, payouts, payoutTransactions] =
    await Promise.all([
      prisma.payment.findMany({ where: { groupId: group.id } }),
      prisma.paymentAllocation.findMany({ where: { groupId: group.id } }),
      prisma.monthlyInstallment.findMany({ where: { groupId: group.id } }),
      prisma.member.findMany({ where: { groupId: group.id } }),
      prisma.payout.findMany({ where: { groupId: group.id } }),
      prisma.payoutTransaction.findMany({ where: { groupId: group.id } }),
    ]);

  const completedPayments = payments.filter((p) => p.status === 'COMPLETED');
  const totalCompletedPaymentsPaise = completedPayments.reduce(
    (s, p) => s + p.totalAmountPaise,
    0n
  );
  const totalAllocatedPlusAdvancePaise = completedPayments.reduce(
    (s, p) => s + p.allocatedAmountPaise + p.advanceAmountPaise,
    0n
  );

  const validAllocationsPaise = allocations
    .filter((a) => !a.isReversed)
    .reduce((s, a) => s + a.amountPaise, 0n);

  const totalInstallmentPaidPaise = installments.reduce((s, i) => s + i.paidAmountPaise, 0n);

  const totalMemberAdvanceBalancePaise = members.reduce((s, m) => s + m.advanceBalancePaise, 0n);
  const totalAdvanceGeneratedPaise = completedPayments.reduce(
    (s, p) => s + p.advanceAmountPaise,
    0n
  );
  const totalAdvanceAllocatedPaise = allocations
    .filter((a) => !a.isReversed && a.allocationType === 'ADVANCE_ALLOCATION')
    .reduce((s, a) => s + a.amountPaise, 0n);
  const expectedMemberAdvanceBalancePaise =
    totalAdvanceGeneratedPaise - totalAdvanceAllocatedPaise;

  const confirmedPayoutsSumPaise = payouts
    .filter((p) => p.status === 'CONFIRMED')
    .reduce((s, p) => s + (p.actualAmountPaise ?? 0n), 0n);
  const payoutTransactionsSumPaise = payoutTransactions.reduce((s, t) => s + t.amountPaise, 0n);

  const checks = [
    {
      name: 'Completed Payments = Allocated + Advance',
      passed: totalCompletedPaymentsPaise === totalAllocatedPlusAdvancePaise,
      expectedPaise: totalCompletedPaymentsPaise,
      actualPaise: totalAllocatedPlusAdvancePaise,
    },
    {
      name: 'Installment Paid Totals = Valid Allocations',
      passed: totalInstallmentPaidPaise === validAllocationsPaise,
      expectedPaise: validAllocationsPaise,
      actualPaise: totalInstallmentPaidPaise,
    },
    {
      name: 'Member Advance Balances = Unallocated Advances',
      passed: totalMemberAdvanceBalancePaise === expectedMemberAdvanceBalancePaise,
      expectedPaise: expectedMemberAdvanceBalancePaise,
      actualPaise: totalMemberAdvanceBalancePaise,
    },
    {
      name: 'Confirmed Payouts = Payout Transactions',
      passed: confirmedPayoutsSumPaise === payoutTransactionsSumPaise,
      expectedPaise: confirmedPayoutsSumPaise,
      actualPaise: payoutTransactionsSumPaise,
    },
  ];

  return serializeBigInts({
    reconciled: checks.every((c) => c.passed),
    checkedAt: new Date().toISOString(),
    checks,
  });
}
