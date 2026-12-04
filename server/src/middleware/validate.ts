import type { RequestHandler } from 'express'
import type { ZodTypeAny, z } from 'zod'

declare global {
  namespace Express {
    interface Request {
      valid?: { body?: unknown; query?: unknown; params?: unknown }
    }
  }
}

type Schemas = { body?: ZodTypeAny; query?: ZodTypeAny; params?: ZodTypeAny }

/**
 * Parses and REPLACES the request parts with their validated shape, so handlers
 * can never reach an unvalidated field by accident.
 */
export const validate =
  (schemas: Schemas): RequestHandler =>
  (req, _res, next) => {
    try {
      req.valid = {
        body: schemas.body ? schemas.body.parse(req.body) : undefined,
        query: schemas.query ? schemas.query.parse(req.query) : undefined,
        params: schemas.params ? schemas.params.parse(req.params) : undefined,
      }
      next()
    } catch (error) {
      next(error)
    }
  }

export const body = <T extends ZodTypeAny>(req: Express.Request, _schema: T): z.infer<T> =>
  req.valid?.body as z.infer<T>
export const query = <T extends ZodTypeAny>(req: Express.Request, _schema: T): z.infer<T> =>
  req.valid?.query as z.infer<T>
export const params = <T extends ZodTypeAny>(req: Express.Request, _schema: T): z.infer<T> =>
  req.valid?.params as z.infer<T>
