import { type INestApplication } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';

/**
 * Mounts the OpenAPI document at /docs (UI) and /docs-json (raw schema).
 * Extracted from main.ts so the e2e suite exercises exactly what ships.
 */
export function setupSwagger(app: INestApplication): void {
  const config = new DocumentBuilder()
    .setTitle('Transport Planner API')
    .setDescription(
      'MVP for transport planning: routes (ordered geographic points), units and duty ' +
        'assignment. A unit can never hold two duties with overlapping time windows — ' +
        'enforced in the application layer AND by a PostgreSQL GiST exclusion constraint.',
    )
    .setVersion('0.1.0')
    .addTag('routes')
    .addTag('units')
    .addTag('duties')
    .addTag('health')
    .build();
  const document = SwaggerModule.createDocument(app, config);
  SwaggerModule.setup('docs', app, document);
}
