import { groupTicketStats } from '../repositories/stats-repository'

export async function ticketStats() {
  const [statusRows, categoryRows, priorityRows] = await groupTicketStats()
  const byStatus = { open: 0, in_progress: 0, resolved: 0 }
  const byCategory = { billing: 0, technical: 0, account: 0, other: 0, untriaged: 0 }
  const byPriority = { low: 0, medium: 0, high: 0, urgent: 0, untriaged: 0 }

  for (const row of statusRows) byStatus[row.status] = row._count._all
  for (const row of categoryRows) byCategory[row.category || 'untriaged'] = row._count._all
  for (const row of priorityRows) byPriority[row.priority || 'untriaged'] = row._count._all
  return { byStatus, byCategory, byPriority }
}
