import "dotenv/config";
import { PrismaClient } from "../generated/prisma/client.js";
import { PrismaPg } from "@prisma/adapter-pg";
import { seedDatabase } from "../src/db/seedCore.js";

const adapter = new PrismaPg({
  connectionString: process.env.DATABASE_URL,
});
const prisma = new PrismaClient({ adapter });

async function main() {
  const result = await seedDatabase(prisma, process.env);
  console.log("Roles seeded:", result.rolesSeeded.join(", "));
  console.log("SUPER_ADMIN bootstrap:", result.superAdminBootstrapped);
  if (result.testAdminSeeded) {
    console.log("Existing TEST University admin ensured");
  }
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
