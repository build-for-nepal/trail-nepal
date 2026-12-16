import { db } from '../../src/config/db.js';

// Usage: npm run db:make-admin -- you@example.com
// Sets role = ADMIN on an existing user (sign up first). Idempotent.
async function main() {
  const email = process.argv[2]?.trim().toLowerCase();
  if (!email) {
    throw new Error('Usage: npm run db:make-admin -- <email>');
  }

  const user = await db.user.findUnique({
    where: { email },
    select: { id: true, email: true, role: true },
  });
  if (!user) {
    throw new Error(`No user with email ${email}. Sign up first, then re-run.`);
  }
  if (user.role === 'ADMIN') {
    console.log(`${user.email} (${user.id}) is already ADMIN. No change.`);
    return;
  }

  await db.user.update({ where: { id: user.id }, data: { role: 'ADMIN' } });
  console.log(`${user.email} (${user.id}): role ${user.role} -> ADMIN`);
}

main()
  .catch((error) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await db.$disconnect();
  });
