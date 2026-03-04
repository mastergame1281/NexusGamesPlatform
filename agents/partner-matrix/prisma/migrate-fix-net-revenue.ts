import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  console.log('=== Fix player_activities netRevenue to match totalBets - totalWins ===\n');

  const activities = await prisma.playerActivity.findMany();
  let fixed = 0;
  let skipped = 0;

  for (const act of activities) {
    const correctGGR = Number(act.totalBets) - Number(act.totalWins);
    const currentNR = Number(act.netRevenue);

    if (Math.abs(correctGGR - currentNR) > 0.01) {
      await prisma.playerActivity.update({
        where: { id: act.id },
        data: { netRevenue: correctGGR },
      });
      console.log(`  Fixed: affiliate=${act.affiliateId} period=${act.period} player=${act.playerId}`);
      console.log(`    was: ${currentNR}, now: ${correctGGR} (diff: ${correctGGR - currentNR})`);
      fixed++;
    } else {
      skipped++;
    }
  }

  console.log(`\n=== Done: ${fixed} fixed, ${skipped} already correct ===`);
}

main()
  .catch((e) => { console.error('Migration failed:', e); process.exit(1); })
  .finally(async () => { await prisma.$disconnect(); });
