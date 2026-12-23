import { NextFunction, Request, Response } from 'express'
import jwt from 'jsonwebtoken'

import { runtimeConfig } from '../../config/runtime'
import type { CurrentUser } from '../../domain/ticket'

const secret = runtimeConfig().jwtSecret
type AuthRequest = Request & { user?: CurrentUser }

export function getCurrentUser(req: AuthRequest): CurrentUser {
  if (!req.user) throw new Error('The route must require authentication')
  return req.user
}

export function signToken(user: { id: string; role: string }) {
  return jwt.sign({ sub: user.id, role: user.role }, secret, { expiresIn: '8h' })
}

export function requireAuth(req: Request, res: Response, next: NextFunction) {
  const header = req.headers.authorization
  if (!header || !header.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'unauthorized', message: 'Token ausente' })
  }
  try {
    const payload = jwt.verify(header.slice(7), secret) as jwt.JwtPayload & { sub: string; role: CurrentUser['role'] }
    const authenticated: AuthRequest = req
    authenticated.user = { id: payload.sub, role: payload.role }
    next()
  } catch {
    return res.status(401).json({ error: 'unauthorized', message: 'Token inválido' })
  }
}

export function requireRole(...roles: string[]) {
  return (req: AuthRequest, res: Response, next: NextFunction) => {
    const user = req.user
    if (!user || !roles.includes(user.role)) {
      return res.status(403).json({ error: 'forbidden', message: 'Sem permissão' })
    }
    next()
  }
}
