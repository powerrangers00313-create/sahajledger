/**
 * SahajLedger Financial Calculation Engine
 *
 * All monetary amounts are represented in integer paise (bigint) where 1 INR = 100 paise.
 * Floating-point arithmetic is never used for authoritative financial calculations.
 */

export type InstallmentStatusType = 'UNPAID' | 'PARTIAL' | 'PAID' | 'ADVANCE_PAID';

export interface GroupFinancialConfig {
  basicInstallmentPaise: bigint;
  additionalContributionPaise: bigint;
  collectorCommissionPaise: bigint;
}

export interface MonthExpectedFinancials {
  activeMembersCount: number;
  previousRecipientsCount: number;
  expectedCollectionPaise: bigint;
  commissionPaise: bigint;
  expectedPayoutPaise: bigint;
}

export interface PaymentSplitResult {
  allocatedToInstallmentPaise: bigint;
  unallocatedAdvancePaise: bigint;
  newPaidAmountPaise: bigint;
  newPendingAmountPaise: bigint;
  newStatus: InstallmentStatusType;
}

/**
 * Calculates an individual member's required installment for a given month.
 * Rule: Only a CONFIRMED payout before the target month increases the installment by E.
 * An unconfirmed payout assignment does NOT increase the installment.
 */
export function calculateMemberInstallmentPaise(
  config: Pick<GroupFinancialConfig, 'basicInstallmentPaise' | 'additionalContributionPaise'>,
  hasConfirmedPayoutBeforeMonth: boolean
): bigint {
  return hasConfirmedPayoutBeforeMonth
    ? config.basicInstallmentPaise + config.additionalContributionPaise
    : config.basicInstallmentPaise;
}

/**
 * Calculates Expected Collection and Expected Payout for a month.
 * Formula:
 *   Expected Collection = (N * B) + (R * E)
 *   Expected Payout     = Expected Collection - C
 *
 * Expected collection & payout are independent of actual collected amounts.
 */
export function calculateMonthExpectedFinancials(
  config: GroupFinancialConfig,
  activeMembersCount: number,
  previousConfirmedRecipientsCount: number
): MonthExpectedFinancials {
  if (activeMembersCount < 0) {
    throw new Error('Active members count cannot be negative');
  }
  if (previousConfirmedRecipientsCount < 0) {
    throw new Error('Previous confirmed recipients count cannot be negative');
  }
  if (previousConfirmedRecipientsCount > activeMembersCount) {
    throw new Error('Previous confirmed recipients cannot exceed active members');
  }

  const expectedCollectionPaise =
    BigInt(activeMembersCount) * config.basicInstallmentPaise +
    BigInt(previousConfirmedRecipientsCount) * config.additionalContributionPaise;

  const expectedPayoutPaise =
    expectedCollectionPaise > config.collectorCommissionPaise
      ? expectedCollectionPaise - config.collectorCommissionPaise
      : 0n;

  return {
    activeMembersCount,
    previousRecipientsCount: previousConfirmedRecipientsCount,
    expectedCollectionPaise,
    commissionPaise: config.collectorCommissionPaise,
    expectedPayoutPaise,
  };
}

/**
 * Computes installment status and pending balance from required and valid paid amounts.
 * No late fees or penalties are ever added.
 */
export function calculateInstallmentBalance(
  requiredAmountPaise: bigint,
  validPaidAmountPaise: bigint,
  hadAdvanceAllocation = false
): { pendingAmountPaise: bigint; status: InstallmentStatusType } {
  if (requiredAmountPaise < 0n || validPaidAmountPaise < 0n) {
    throw new Error('Monetary amounts cannot be negative');
  }

  if (validPaidAmountPaise === 0n) {
    return { pendingAmountPaise: requiredAmountPaise, status: 'UNPAID' };
  }

  if (validPaidAmountPaise < requiredAmountPaise) {
    return {
      pendingAmountPaise: requiredAmountPaise - validPaidAmountPaise,
      status: 'PARTIAL',
    };
  }

  return {
    pendingAmountPaise: 0n,
    status: hadAdvanceAllocation ? 'ADVANCE_PAID' : 'PAID',
  };
}

/**
 * Splits an incoming payment against an installment's remaining pending balance.
 * Any excess over the current installment's pending balance is stored separately
 * as unallocated advance and NEVER silently allocated to future months.
 */
export function splitIncomingPayment(
  requiredAmountPaise: bigint,
  alreadyPaidPaise: bigint,
  incomingPaymentPaise: bigint
): PaymentSplitResult {
  if (incomingPaymentPaise <= 0n) {
    throw new Error('Incoming payment must be greater than zero');
  }

  const currentPending =
    requiredAmountPaise > alreadyPaidPaise ? requiredAmountPaise - alreadyPaidPaise : 0n;

  const allocatedToInstallmentPaise =
    incomingPaymentPaise <= currentPending ? incomingPaymentPaise : currentPending;

  const unallocatedAdvancePaise = incomingPaymentPaise - allocatedToInstallmentPaise;
  const newPaidAmountPaise = alreadyPaidPaise + allocatedToInstallmentPaise;
  const newPendingAmountPaise =
    requiredAmountPaise > newPaidAmountPaise ? requiredAmountPaise - newPaidAmountPaise : 0n;

  const newStatus: InstallmentStatusType =
    newPendingAmountPaise === 0n
      ? unallocatedAdvancePaise > 0n
        ? 'ADVANCE_PAID'
        : 'PAID'
      : newPaidAmountPaise > 0n
      ? 'PARTIAL'
      : 'UNPAID';

  return {
    allocatedToInstallmentPaise,
    unallocatedAdvancePaise,
    newPaidAmountPaise,
    newPendingAmountPaise,
    newStatus,
  };
}

/**
 * Sums only valid (non-reversed) completed incoming payment amounts.
 */
export function sumValidCollections(
  payments: Array<{ amountPaise: bigint; isReversed: boolean }>
): bigint {
  return payments.reduce((sum, p) => (p.isReversed ? sum : sum + p.amountPaise), 0n);
}
