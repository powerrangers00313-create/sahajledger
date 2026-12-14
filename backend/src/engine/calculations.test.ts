import { describe, expect, it } from 'vitest';
import {
  calculateInstallmentBalance,
  calculateMemberInstallmentPaise,
  calculateMonthExpectedFinancials,
  splitIncomingPayment,
  sumValidCollections,
} from './calculations';

const DEFAULT_CONFIG = {
  basicInstallmentPaise: 500000n, // ₹5,000
  additionalContributionPaise: 100000n, // ₹1,000
  collectorCommissionPaise: 500000n, // ₹5,000
};

describe('SahajLedger Financial Calculation Engine', () => {
  it('Test Case 1: First month (N=20, R=0) -> ₹1,00,000 collection, ₹95,000 payout', () => {
    const res = calculateMonthExpectedFinancials(DEFAULT_CONFIG, 20, 0);
    expect(res.expectedCollectionPaise).toBe(10000000n);
    expect(res.commissionPaise).toBe(500000n);
    expect(res.expectedPayoutPaise).toBe(9500000n);
  });

  it('Test Case 2: Second month (N=20, R=1) -> ₹1,01,000 collection, ₹96,000 payout', () => {
    const res = calculateMonthExpectedFinancials(DEFAULT_CONFIG, 20, 1);
    expect(res.expectedCollectionPaise).toBe(10100000n);
    expect(res.expectedPayoutPaise).toBe(9600000n);
  });

  it('Test Case 3: Third month (N=20, R=2) -> ₹1,02,000 collection, ₹97,000 payout', () => {
    const res = calculateMonthExpectedFinancials(DEFAULT_CONFIG, 20, 2);
    expect(res.expectedCollectionPaise).toBe(10200000n);
    expect(res.expectedPayoutPaise).toBe(9700000n);
  });

  it('Matches full 20-month schedule (Month 10 and Month 20)', () => {
    const m10 = calculateMonthExpectedFinancials(DEFAULT_CONFIG, 20, 9);
    expect(m10.expectedCollectionPaise).toBe(10900000n); // ₹1,09,000
    expect(m10.expectedPayoutPaise).toBe(10400000n); // ₹1,04,000

    const m20 = calculateMonthExpectedFinancials(DEFAULT_CONFIG, 20, 19);
    expect(m20.expectedCollectionPaise).toBe(11900000n); // ₹1,19,000
    expect(m20.expectedPayoutPaise).toBe(11400000n); // ₹1,14,000
  });

  it('Test Case 4: Partial payments on ₹6,000 installment (₹2,000 -> ₹4,000 pending, +₹1,000 -> ₹3,000 pending)', () => {
    const required = 600000n; // ₹6,000
    const first = splitIncomingPayment(required, 0n, 200000n); // ₹2,000
    expect(first.allocatedToInstallmentPaise).toBe(200000n);
    expect(first.unallocatedAdvancePaise).toBe(0n);
    expect(first.newPendingAmountPaise).toBe(400000n); // ₹4,000
    expect(first.newStatus).toBe('PARTIAL');

    const second = splitIncomingPayment(required, first.newPaidAmountPaise, 100000n); // +₹1,000
    expect(second.newPaidAmountPaise).toBe(300000n);
    expect(second.newPendingAmountPaise).toBe(300000n); // ₹3,000
    expect(second.newStatus).toBe('PARTIAL');

    const final = splitIncomingPayment(required, second.newPaidAmountPaise, 300000n); // +₹3,000
    expect(final.newPendingAmountPaise).toBe(0n);
    expect(final.newStatus).toBe('PAID');
  });

  it('Test Case 5: Advance payment (owes ₹5,000, pays ₹6,000 -> ₹1,000 unallocated advance)', () => {
    const res = splitIncomingPayment(500000n, 0n, 600000n);
    expect(res.allocatedToInstallmentPaise).toBe(500000n);
    expect(res.unallocatedAdvancePaise).toBe(100000n);
    expect(res.newPendingAmountPaise).toBe(0n);
    expect(res.newStatus).toBe('ADVANCE_PAID');
  });

  it('Test Case 7: Only confirmed payouts increase future installment to ₹6,000', () => {
    expect(calculateMemberInstallmentPaise(DEFAULT_CONFIG, false)).toBe(500000n);
    expect(calculateMemberInstallmentPaise(DEFAULT_CONFIG, true)).toBe(600000n);
  });

  it('Test Case 8: Missing payment creates no penalties', () => {
    const res = calculateInstallmentBalance(500000n, 0n);
    expect(res.pendingAmountPaise).toBe(500000n);
    expect(res.status).toBe('UNPAID');
  });

  it('Test Case 9 & 10: Reversed payments do not count as valid collections', () => {
    const total = sumValidCollections([
      { amountPaise: 500000n, isReversed: false },
      { amountPaise: 300000n, isReversed: true },
      { amountPaise: 200000n, isReversed: false },
    ]);
    expect(total).toBe(700000n);
  });

  it('Supports custom configurable group values and actual active member count N', () => {
    const custom = {
      basicInstallmentPaise: 1000000n, // ₹10,000
      additionalContributionPaise: 200000n, // ₹2,000
      collectorCommissionPaise: 800000n, // ₹8,000
    };
    const res = calculateMonthExpectedFinancials(custom, 15, 3);
    // (15 * 10000) + (3 * 2000) = 156000; payout = 156000 - 8000 = 148000
    expect(res.expectedCollectionPaise).toBe(15600000n);
    expect(res.expectedPayoutPaise).toBe(14800000n);
  });
});
