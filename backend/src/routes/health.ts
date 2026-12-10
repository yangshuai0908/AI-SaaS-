import { Router } from 'express'
import { sendOk } from '../utils/response.js'

const router = Router()

router.get('/', (_req, res) => {
  sendOk(res, {
    status: 'ok',
    timestamp: new Date().toISOString(),
    uptimeSeconds: Math.round(process.uptime()),
  })
})

export default router
