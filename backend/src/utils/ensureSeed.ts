import bcrypt from 'bcryptjs';
import { addMonths, setDate } from 'date-fns';
import { prisma } from '../config/prisma';

const DEMO_MEMBERS = [
  { fullName: 'Rajesh Kulkarni', mobile: '9822011001', address: 'Kothrud, Pune' },
  { fullName: 'Sunita Deshmukh', mobile: '9822011002', address: 'Shivajinagar, Pune' },
  { fullName: 'Prakash Joshi', mobile: '9822011003', address: 'Deccan, Pune' },
  { fullName: 'Meena Patil', mobile: '9822011004', address: 'Karve Nagar, Pune' },
  { fullName: 'Anil Shinde', mobile: '9822011005', address: 'Sadashiv Peth, Pune' },
  { fullName: 'Kavita Pawar', mobile: '9822011006', address: 'Aundh, Pune' },
  { fullName: 'Sanjay Jadhav', mobile: '9822011007', address: 'Baner, Pune' },
  { fullName: 'Rekha More', mobile: '9822011008', address: 'Wakad, Pune' },
  { fullName: 'Vitthal Bhosale', mobile: '9822011009', address: 'Pimple Saudagar, Pune' },
  { fullName: 'Ashwini Gaikwad', mobile: '9822011010', address: 'Bibwewadi, Pune' },
  { fullName: 'Mahesh Sawant', mobile: '9822011011', address: 'Katraj, Pune' },
  { fullName: 'Pooja Chavan', mobile: '9822011012', address: 'Hadapsar, Pune' },
  { fullName: 'Nitin Mane', mobile: '9822011013', address: 'Viman Nagar, Pune' },
  { fullName: 'Sneha Gokhale', mobile: '9822011014', address: 'Erandwane, Pune' },
  { fullName: 'Deepak Kadam', mobile: '9822011015', address: 'Sinhagad Road, Pune' },
  { fullName: 'Archana Kale', mobile: '9822011016', address: 'Warje, Pune' },
  { fullName: 'Ramesh Salunkhe', mobile: '9822011017', address: 'Bavdhan, Pune' },
  { fullName: 'Vaishali Thorat', mobile: '9822011018', address: 'Pashan, Pune' },
  { fullName: 'Ganesh Suryawanshi', mobile: '9822011019', address: 'Dhankawadi, Pune' },
  { fullName: 'Nandini Kulkarni', mobile: '9822011020', address: 'Sahakar Nagar, Pune' },
];

export async function ensureInitialSeed(): Promise<void> {
  const userCount = await prisma.user.count();
  if (userCount > 0) return;

  const passwordHash = await bcrypt.hash('Collector@123', 12);
  const collector = await prisma.user.create({
    data: {
      name: 'Shreyash (Collector)',
      email: 'collector@sahajledger.in',
      passwordHash,
      role: 'COLLECTOR',
    },
  });

  const startDate = new Date('2026-08-15T00:00:00.000Z');
  const basicPaise = 500000n;
  const additionalPaise = 100000n;
  const commissionPaise = 500000n;

  const group = await prisma.bhishiGroup.create({
    data: {
      ownerId: collector.id,
      name: 'Sahaj Collection Group — Aug 2026',
      totalMembers: 20,
      durationMonths: 20,
      basicInstallmentPaise: basicPaise,
      additionalContributionPaise: additionalPaise,
      collectorCommissionPaise: commissionPaise,
      startDate,
      collectionDay: 15,
      status: 'ACTIVE',
    },
  });

  for (let i = 0; i < DEMO_MEMBERS.length; i++) {
    const m = DEMO_MEMBERS[i];
    await prisma.member.create({
      data: {
        groupId: group.id,
        memberCode: `MEM-${String(i + 1).padStart(3, '0')}`,
        fullName: m.fullName,
        mobile: m.mobile,
        address: m.address,
        joiningDate: startDate,
        notes: 'Demo seeded member',
        isDemo: true,
      },
    });
  }

  for (let monthNum = 1; monthNum <= 20; monthNum++) {
    const collectionDate = setDate(addMonths(startDate, monthNum - 1), 15);
    const expectedCollectionPaise = 20n * basicPaise;
    const expectedPayoutPaise = expectedCollectionPaise - commissionPaise;

    const groupMonth = await prisma.groupMonth.create({
      data: {
        groupId: group.id,
        monthNumber: monthNum,
        collectionDate,
        activeMembersCount: 20,
        previousRecipientsCount: 0,
        expectedCollectionPaise,
        commissionPaise,
        expectedPayoutPaise,
        status: monthNum === 1 ? 'OPEN' : 'UPCOMING',
      },
    });

    await prisma.payout.create({
      data: {
        groupId: group.id,
        groupMonthId: groupMonth.id,
        expectedAmountPaise: expectedPayoutPaise,
        status: 'UNASSIGNED',
      },
    });
  }

  console.log('Initialized default collector account & demo group.');
}
