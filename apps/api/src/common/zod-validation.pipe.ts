import { BadRequestException, type PipeTransform } from '@nestjs/common';
import type { z } from 'zod';

export interface ValidationIssue {
  path: string;
  message: string;
}

/**
 * Valide (et type) une entrée avec un schéma Zod de `@plume/shared`.
 * Usage : `@Body(new ZodValidationPipe(ApplyOpsRequest)) body: ApplyOpsRequest`.
 */
export class ZodValidationPipe<S extends z.ZodType> implements PipeTransform<unknown, z.output<S>> {
  constructor(private readonly schema: S) {}

  transform(value: unknown): z.output<S> {
    const result = this.schema.safeParse(value);
    if (!result.success) {
      const issues: ValidationIssue[] = result.error.issues.map((issue) => ({
        path: issue.path.map(String).join('.'),
        message: issue.message,
      }));
      throw new BadRequestException({ message: 'Requête invalide', issues });
    }
    return result.data;
  }
}
