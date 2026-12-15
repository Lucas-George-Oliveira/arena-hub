import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient, UserRole } from "../src/generated/prisma/client";

const connectionString = process.env.DIRECT_URL ?? process.env.DATABASE_URL;

if (!connectionString) {
  throw new Error(
    "DIRECT_URL ou DATABASE_URL deve estar definida no .env para promover administrador."
  );
}

const targetEmail = process.argv[2]?.trim().toLowerCase();

if (!targetEmail) {
  console.error("Uso: npm run admin:promote -- usuario@email.com");
  process.exit(1);
}

const adapter = new PrismaPg({ connectionString });
const prisma = new PrismaClient({ adapter });

async function main() {
  const user = await prisma.user.findUnique({
    where: { email: targetEmail },
    select: {
      id: true,
      email: true,
      fullName: true,
      role: true,
      roles: true,
    },
  });

  if (!user) {
    console.error(
      `Usuário com e-mail "${targetEmail}" não encontrado no banco. Conclua o cadastro/onboarding antes.`
    );
    process.exit(1);
  }

  const nextRoles = Array.from(
    new Set<UserRole>([user.role, ...user.roles, UserRole.ADMIN])
  );

  await prisma.user.update({
    where: { id: user.id },
    data: {
      roles: nextRoles,
    },
  });

  console.log(
    `Sucesso! "${user.fullName}" (${user.email}) agora possui permissão de ADMIN para acessar /admin.`
  );
}

main()
  .catch((err) => {
    console.error("Erro ao promover administrador:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
