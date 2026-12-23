import { pingDatabase } from '../repositories/prisma'

export async function verifyDatabase() {
  await pingDatabase()
}
