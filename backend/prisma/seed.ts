import bcrypt from 'bcryptjs';
import { PrismaClient } from '@prisma/client';
import { addMonths, setDate } from 'date-fns';

const prisma = new PrismaClient();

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

async function main() {
  const email = 'collector@sahajledger.in';
  let collector = await prisma.user.findUnique({ where: { email } });

  if (!collector) {
    const passwordHash = await bcrypt.hash('Collector@123', 12);
    collector = await prisma.user.create({
      data: {
        name: 'Shreyash (Collector)',
        email,
        passwordHash,
        role: 'COLLECTOR',
      },
    });
    console.log('Created collector account:', email);
  }

  const existingGroup = await prisma.bhishiGroup.findFirst({
    where: { ownerId: collector.id },
  });

  if (existingGroup) {
    console.log('Seed data already exists, skipping group & demo member creation.');
    return;
  }

  const startDate = new Date('2026-08-15T00:00:00.000Z');
  const basicPaise = BigInt(500000); // ₹5,000
  const additionalPaise = BigInt(100000); // ₹1,000
  const commissionPaise = BigInt(500000); // ₹5,000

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
    const code = `MEM-${String(i + 1).padStart(3, '0')}`;
    await prisma.member.create({
      data: {
        groupId: group.id,
        memberCode: code,
        fullName: m.fullName,
        mobile: m.mobile,
        address: m.address,
        joiningDate: startDate,
        notes: 'Demo seeded member',
        isDemo: true,
      },
    });
  }

  // Generate initial 20 months (Month 1 starts with N=20, R=0 -> ₹1,00,000 collection, ₹95,000 payout)
  for (let monthNum = 1; monthNum <= 20; monthNum++) {
    const collectionDate = setDate(addMonths(startDate, monthNum - 1), 15);
    const expectedCollectionPaise = BigInt(20) * basicPaise;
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

  await prisma.activityLog.create({
    data: {
      groupId: group.id,
      userId: collector.id,
      action: 'DEMO_SEED_COMPLETED',
      entityType: 'BHISHI_GROUP',
      entityId: group.id,
      metadata: { seededMembers: 20, isDemo: true },
    },
  });

  console.log('Seeded initial group and 20 demo members successfully.');
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
