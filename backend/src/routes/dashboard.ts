import { Router } from 'express'
import { log } from '../services/logger.js'
import { getEffectiveCredentials } from '../services/userCredentials.js'
import { listExecutions } from '../storage/executionStore.js'
import { listWorkflows } from '../storage/workflowStore.js'
import type { Execution } from '../types/domain.js'
import { ApiError } from '../types/api.js'
import { asyncRoute } from '../utils/asyncRoute.js'
import { currentUserId } from '../utils/authContext.js'
import { sendOk } from '../utils/response.js'
import { deepseekStatus, feishuStatus } from '../utils/serviceStatus.js'

const router = Router()

function buildTrend(executions: Execution[]): { date: string; total: number; success: number }[] {
  const days: { date: string; total: number; success: number }[] = []
  const today = new Date()
  for (let offset = 6; offset >= 0; offset -= 1) {
    const date = new Date(today)
    date.setUTCDate(date.getUTCDate() - offset)
    const key = date.toISOString().slice(0, 10)
    const daily = executions.filter((execution) => execution.startedAt.slice(0, 10) === key)
    days.push({
      date: key,
      total: daily.length,
      success: daily.filter((execution) => execution.status === 'success').length,
    })
  }
  return days
}

router.get(
  '/overview',
  asyncRoute(async (req, res) => {
    const userId = currentUserId(req)
    try {
      const [workflows, executions] = await Promise.all([listWorkflows(userId), listExecutions(userId)])
      const finished = executions.filter((execution) => execution.finishedAt !== null)
      const succeeded = finished.filter((execution) => execution.status === 'success')
      const typeCounts = new Map<string, number>()
      for (const execution of executions) {
        const type = execution.input.docType || '其他'
        typeCounts.set(type, (typeCounts.get(type) ?? 0) + 1)
      }
      const credentials = getEffectiveCredentials(userId)

      sendOk(res, {
        workflowCount: workflows.length,
        enabledWorkflowCount: workflows.filter((workflow) => workflow.enabled).length,
        executionCount: executions.length,
        successRate: finished.length === 0 ? 0 : Math.round((succeeded.length / finished.length) * 1000) / 10,
        recentExecutions: executions.slice(0, 5),
        trend: buildTrend(executions),
        typeDistribution: Array.from(typeCounts, ([name, value]) => ({ name, value })),
        services: { deepseek: deepseekStatus(credentials), feishu: feishuStatus(credentials) },
        isDemoData: false,
        generatedAt: new Date().toISOString(),
      })
    } catch (error) {
      log('error', 'dashboard_read_failed', {
        requestId: req.requestId,
        userId,
        message: error instanceof Error ? error.message : 'unknown error',
      })
      throw new ApiError(500, '读取仪表盘数据失败')
    }
  }),
)

export default router
