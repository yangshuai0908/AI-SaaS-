import { apiRequest } from './request'
import type { DashboardOverview } from '@/types/domain'

export function getDashboardOverview(): Promise<DashboardOverview> {
  return apiRequest<DashboardOverview>({ url: '/dashboard/overview' })
}
