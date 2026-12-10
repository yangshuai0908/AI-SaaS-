import { Router } from 'express'
import {
  createWorkflow,
  deleteWorkflow,
  getWorkflow,
  listWorkflows,
  updateWorkflow,
} from '../storage/workflowStore.js'
import { ApiError } from '../types/api.js'
import { asyncRoute } from '../utils/asyncRoute.js'
import { currentUserId } from '../utils/authContext.js'
import { sendOk } from '../utils/response.js'
import { parseWorkflowInput } from '../utils/validation.js'

const router = Router()

router.get(
  '/',
  asyncRoute(async (req, res) => {
    sendOk(res, await listWorkflows(currentUserId(req)))
  }),
)

router.get(
  '/:id',
  asyncRoute(async (req, res) => {
    const workflow = await getWorkflow(currentUserId(req), req.params.id)
    if (!workflow) throw new ApiError(404, '工作流不存在')
    sendOk(res, workflow)
  }),
)

router.post(
  '/',
  asyncRoute(async (req, res) => {
    const workflow = await createWorkflow(currentUserId(req), parseWorkflowInput(req.body))
    sendOk(res, workflow, '工作流创建成功')
  }),
)

router.put(
  '/:id',
  asyncRoute(async (req, res) => {
    const workflow = await updateWorkflow(currentUserId(req), req.params.id, parseWorkflowInput(req.body))
    if (!workflow) throw new ApiError(404, '工作流不存在')
    sendOk(res, workflow, '工作流已保存')
  }),
)

router.delete(
  '/:id',
  asyncRoute(async (req, res) => {
    const deleted = await deleteWorkflow(currentUserId(req), req.params.id)
    if (!deleted) throw new ApiError(404, '工作流不存在')
    sendOk(res, { deleted: true }, '工作流已删除')
  }),
)

export default router
