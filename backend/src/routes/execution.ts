import { Router } from 'express'
import { getExecution, listExecutions } from '../storage/executionStore.js'
import { ApiError } from '../types/api.js'
import { asyncRoute } from '../utils/asyncRoute.js'
import { currentUserId } from '../utils/authContext.js'
import { sendOk } from '../utils/response.js'

const router = Router()

router.get(
  '/',
  asyncRoute(async (req, res) => {
    const userId = currentUserId(req)
    const status = typeof req.query.status === 'string' ? req.query.status : ''
    const keyword = typeof req.query.q === 'string' ? req.query.q.trim().toLowerCase() : ''
    let executions = await listExecutions(userId)
    if (status) executions = executions.filter((execution) => execution.status === status)
    if (keyword) {
      executions = executions.filter((execution) =>
        [execution.id, execution.workflowName, execution.input.title].some((value) =>
          value.toLowerCase().includes(keyword),
        ),
      )
    }
    sendOk(res, executions)
  }),
)

router.get(
  '/:id',
  asyncRoute(async (req, res) => {
    const execution = await getExecution(currentUserId(req), req.params.id)
    if (!execution) throw new ApiError(404, '执行记录不存在')
    sendOk(res, execution)
  }),
)

export default router
