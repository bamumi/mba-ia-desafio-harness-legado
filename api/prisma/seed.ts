import { PrismaClient } from '@prisma/client'
import bcrypt from 'bcryptjs'

const prisma = new PrismaClient()

async function main() {
  const [adminHash, agentHash, customerHash] = await Promise.all([
    bcrypt.hash('Admin@123', 10),
    bcrypt.hash('Agente@123', 10),
    bcrypt.hash('Cliente@123', 10),
  ])

  await prisma.$transaction(async (tx) => {
    // Serialize seed runs in this database; rollback also releases the lock.
    await tx.$queryRaw`SELECT pg_advisory_xact_lock(5106, 312)::text AS seed_lock`

    const admin = await tx.user.upsert({
      where: { email: 'admin@balcao.dev' },
      update: {},
      create: { name: 'Admin', email: 'admin@balcao.dev', passwordHash: adminHash, role: 'admin' },
    })
    const agent = await tx.user.upsert({
      where: { email: 'agente@balcao.dev' },
      update: {},
      create: { name: 'Ana Atendente', email: 'agente@balcao.dev', passwordHash: agentHash, role: 'agent' },
    })
    const customer = await tx.user.upsert({
      where: { email: 'cliente@balcao.dev' },
      update: {},
      create: { name: 'Carlos Cliente', email: 'cliente@balcao.dev', passwordHash: customerHash, role: 'customer' },
    })

    // Stable identities distinguish examples from real tickets with the same title.
    const first = 'da051060-0312-4000-8000-000000000001'
    await tx.ticket.upsert({
      where: { id: first },
      update: {},
      create: {
        id: first,
        title: 'Não consigo emitir a segunda via do boleto',
        description: 'Quando clico em segunda via aparece uma tela em branco. Preciso pagar até sexta.',
        customerId: customer.id,
      },
    })

    const second = 'da051060-0312-4000-8000-000000000002'
    await tx.ticket.upsert({
      where: { id: second },
      update: {},
      create: {
        id: second,
        title: 'Erro ao salvar o perfil',
        description: 'Ao alterar o telefone no perfil aparece a mensagem "erro inesperado".',
        status: 'in_progress',
        category: 'technical',
        priority: 'medium',
        triageStatus: 'done',
        customerId: customer.id,
        assigneeId: agent.id,
        replies: {
          create: [{ authorId: agent.id, body: 'Oi, Carlos! Já estamos olhando o problema.' }],
        },
      },
    })

    const third = 'da051060-0312-4000-8000-000000000003'
    await tx.ticket.upsert({
      where: { id: third },
      update: {},
      create: {
        id: third,
        title: 'Dúvida sobre troca de senha',
        description: 'Qual o tamanho mínimo de senha que o sistema aceita?',
        status: 'resolved',
        category: 'account',
        priority: 'low',
        triageStatus: 'done',
        customerId: customer.id,
        assigneeId: agent.id,
        replies: {
          create: [
            { authorId: agent.id, body: 'A senha precisa ter pelo menos 8 caracteres.' },
            { authorId: customer.id, body: 'Obrigado!' },
          ],
        },
      },
    })

    console.log(`seed ok: ${admin.email}, ${agent.email}, ${customer.email}`)
  }, { timeout: 20_000 })
}

main()
  .catch((err) => {
    console.error(err)
    process.exitCode = 1
  })
  .finally(() => prisma.$disconnect())
