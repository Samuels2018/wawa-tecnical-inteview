import {
  type ArgumentsHost,
  Catch,
  type ExceptionFilter,
  HttpException,
  HttpStatus,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import type { Response } from 'express';

/**
 * Single place where infrastructure errors become HTTP responses.
 * Domain integrity errors (unique codes, missing references, and the
 * `no_unit_overlap` exclusion constraint surfaced by DutiesService) are
 * translated here so controllers/services stay clean.
 */
@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  catch(exception: unknown, host: ArgumentsHost): void {
    const res = host.switchToHttp().getResponse<Response>();

    if (exception instanceof HttpException) {
      const status = exception.getStatus();
      const body = exception.getResponse();
      const normalized = typeof body === 'string' ? { statusCode: status, message: body } : body;
      res.status(status).json(normalized);
      return;
    }

    if (exception instanceof Prisma.PrismaClientKnownRequestError) {
      const mapped = this.mapPrismaError(exception);
      if (mapped) {
        res.status(mapped.status).json({ statusCode: mapped.status, message: mapped.message });
        return;
      }
    }

    console.error('[unhandled]', exception);
    res
      .status(HttpStatus.INTERNAL_SERVER_ERROR)
      .json({ statusCode: HttpStatus.INTERNAL_SERVER_ERROR, message: 'Internal server error' });
  }

  private mapPrismaError(
    err: Prisma.PrismaClientKnownRequestError,
  ): { status: number; message: string } | null {
    switch (err.code) {
      case 'P2002':
        return {
          status: HttpStatus.CONFLICT,
          message: `Duplicate value for ${this.describeTarget(err.meta?.target)}.`,
        };
      case 'P2003':
        return {
          status: HttpStatus.CONFLICT,
          message:
            'Operation violates a relation constraint: the record is referenced by other data or the referenced record does not exist.',
        };
      // Generic constraint failure from the database (e.g. exclusion constraints).
      case 'P2004':
        return {
          status: HttpStatus.CONFLICT,
          message: 'The operation was rejected by a database constraint.',
        };
      case 'P2025':
        return { status: HttpStatus.NOT_FOUND, message: 'Record not found.' };
      default:
        return null;
    }
  }

  private describeTarget(target: unknown): string {
    if (Array.isArray(target)) return target.join(', ');
    if (typeof target === 'string') return target;
    return 'a unique field';
  }
}
