import { apiRequest } from './request'
import type { ConfigStatus, PushResult } from '@/types/domain'

export function getFeishuStatus(): Promise<ConfigStatus> {
  return apiRequest<ConfigStatus>({ url: '/feishu/status', method: 'GET' })
}

export function testFeishu(): Promise<PushResult> {
  return apiRequest<PushResult>({ url: '/feishu/test', method: 'POST', data: {} })
}

export function pushFeishu(payload: { executionId: string; content: string }): Promise<PushResult> {
  return apiRequest<PushResult>({ url: '/feishu/send', method: 'POST', data: payload })
}
