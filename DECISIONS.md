# DECISIONS.md — Bitácora de decisiones

Contexto: MVP de planificación de transporte construido con asistencia de IA (Claude Code) en sesiones cortas. Este documento registra **dónde acepté, corregí o rechacé lo que propuso la IA**, y las decisiones de arquitectura que tomé yo. Ordenado por relevancia, no por cronología.

## 1. PostgreSQL en lugar de MongoDB (decisión propia, la más importante)

El brief dice "MongoDB es nuestra preferencia por defecto" pero invita a justificar alternativas porque el dominio tiene "aristas relacionales y de integridad". Ese hint es exactamente el corazón del ejercicio: pide que *la integridad se sostenga*, no solo que exista una validación.

Con MongoDB, la única forma razonable de sostener "una unidad no puede tener dos duties solapados" bajo concurrencia es: transacciones sobre replica set + reintentos, y aún así queda una ventana donde dos inserts validados en paralelo pueden commitear si la consulta de conflicto no está serializada con la escritura (habría que diseñarlo con escritura en dos fases o documentos-agregado por unidad). Es resoluble, pero frágil y difícil de demostrar.

PostgreSQL lo resuelve con una línea declarativa:

```sql
ALTER TABLE duties ADD CONSTRAINT no_unit_overlap
  EXCLUDE USING gist ("unitId" WITH =, tstzrange("startAt","endAt") WITH &&);
```

- El constraint vive **dentro** del motor: cualquier camino de escritura (API, script, migración manual) respeta el invariante.
- Bajo carrera de requests concurrentes, uno gana y el otro recibe `23P01`, que mapeo a `409`. El e2e demuestra esto con `Promise.all` de 6 posts → exactamente 1 creado.
- `tstzrange` me dio gratis la semántica de ventanas semiabiertas `[start, end)` — tocar horarios es legal, solapar no.
- Además el dominio ES relacional: route→points (1:N ordenada), unit→duties, route→duties con FKs reales (`ON DELETE CASCADE` para puntos/duties de ruta, `RESTRICT` para borrar unidades con historia).

Costo asumido: salir de la preferencia declarada del equipo. Lo dejé explícito acá y en el README; la migración inicial es hand-written precisamente para que esta garantía viaje con el proyecto desde el día cero.

## 2. Doble capa de validación (aplicación + BD)

La IA propuso primero validar solo en el servicio. Lo acepté como capa de UX (mensaje claro con el id del duty que conflictua) pero **rechacé dejarla como única garantía**: entre el `findFirst` y el `create` otro request puede colarse. Por eso el servicio también traduce el rechazo del constraint a un 409 amigable. La prueba de concurrencia del e2e existe para que esta decisión sea verificable, no declarativa.

Detalle que corregí a mano: Prisma envuelve el rechazo del constraint de formas inconsistentes según el tipo de query (`P2004`, `P2010`, o directamente `PrismaClientUnknownRequestError` **sin código** — fue lo que vi en el log al disparar 6 inserts paralelos). La detección final (`isDbOverlapViolation`) matchea por SQLSTATE `23P01` / nombre del constraint en mensaje y metadata, no por código de Prisma. El primer intento (matchear solo códigos) pasó los tests unitarios y falló en el e2e de concurrencia con dos 500 disfrazados: exactamente el tipo de bug que la prueba paralela existe para cazar.

## 3. Biome sí, pero con reglas ajustadas al stack (corrección a la herramienta)

Elegí Biome (pedido explícito) y la IA lo configuró con defaults. Dos problemas que tuve que resolver yo:

1. **`useImportType` rompe NestJS**: el autofix convirtió imports de services/DTOs a `import type`. Con `emitDecoratorMetadata`, eso borra los tokens de inyección y los metadatos de validación en runtime. Síntoma: app que compila y arranca mal. Solución: regla desactivada solo para `apps/api/**`, activa para web donde sí aporta.
2. **Parameter decorators**: Biome no los parsea sin `javascript.parser.unsafeParameterDecoratorsEnabled`. Activado.

También desactivé `noUnusedFunctionParameters` para la API: reportaba 26 falsos positivos sobre parámetros de constructor con property-binding (`constructor(private readonly prisma: PrismaService)`) y handlers decorados — patrones idiomáticos de Nest que la regla no entiende.

Lección registrada: los linters rápidos basados en Rust optimizan para TS genérico; con frameworks decorator-heavy hay que auditar qué reglas se encienden antes de confiar en el autofix masivo.

## 3b. El toolchain "moderno" de esbuild no alcanza para NestJS + GraphQL

Tres tropiezos encadenados que resolví en una pasada (y documenté porque cambian el setup por defecto que propone la IA):

1. **`tsx watch` no puede servir GraphQL**: esbuild no implementa `emitDecoratorMetadata`, y `@nestjs/graphql` construye el schema reflexionando `design:type`. La app compilaba (`tsc` OK) y los tests unitarios pasaban, pero el arranque real explotaba con `Undefined type error`. Solución: `dev = tsc --watch + node --watch dist` (concurrently). Menos sexy, correcto.
2. **Campos `string | null` en ObjectTypes**: TypeScript emite `design:type: Object` para uniones con `null`, que graphql no sabe mapear. Todos los `@Field()` de tipos GraphQL llevan tipo explícito (`@Field(() => String, { nullable: true })`). Los DTOs REST no necesitan esto — solo la capa GraphQL.
3. **Apollo Server 5 + Express 5** (Nest 11): requiere `@as-integrations/express5` como peer explícito; sin él, todo arranca y el endpoint `/graphql` falla recién al montar. Instalado.

También extraje `setupSwagger(app)` a `src/common/swagger.ts`: el e2e monta exactamente lo mismo que `main.ts`, así que el test de `/docs-json` verifica lo que se despliega, no una copia.

## 4. REST y GraphQL sobre los mismos services

GraphQL era opcional; lo incluí como capa de consulta/mutación que **delega a los mismos services** que REST. Decisión clave mía: no duplicar lógica de negocio en resolvers ni reusar los DTOs de Swagger como InputTypes (mezclar decorators de `@nestjs/swagger` y `@nestjs/graphql` en la misma clase es frágil ante cambios de versión). Los inputs GraphQL son clases finas propias con sus validadores; las reglas (solapamiento, fechas, existencia) existen exactamente una vez, en los services.

## 5. Frontend: React+Vite SPA, Leaflet, TanStack Query

- **Vite en vez de Next.js**: el producto es un CRUD interno sobre una API; SSR no agrega nada y quita tiempo al núcleo. El brief permitía ambos.
- **Leaflet + OSM**: cero API keys → quien evalúe hace `docker compose up` y el mapa funciona. Google/Mapbox quedaban condicionados a facturación/tokens.
- **TanStack Query con invalidación cruzada**: tras cada mutation se invalidan rutas, unidades, conflicts y el detalle; el requisito "el CRUD debe reflejarse en estas vistas" queda resuelto por diseño, no por refrescos manuales.
- Errores 409 del backend se muestran inline en el formulario de duties (con el mensaje que incluye la ventana conflictiva), y el banner global de conflictos usa el endpoint `/duties/conflicts`.
- **Geocoding con Nominatim** (cubre el bullet opcional "integración con un servicio de mapas real más allá de pintar los puntos"): en el editor de rutas se busca una dirección y el punto se agrega con coordenadas resueltas. Elegí Nominatim por coherencia con el stack OSM ya adoptado (Leaflet + tiles OSM): cero API keys, mismo ecosistema, y su usage policy es trivial de respetar (búsqueda explícita con botón/Enter, nunca por tecla; el browser se identifica vía Origin/Referer). Detalle de robustez que salió del test unitario: `Number(null)` es `0`, así que el parser rechaza nulls antes de coercear — sin eso un campo faltante hubiese silenciado puntos en lat/lng (0,0).

## 6. Modelado: `endAt` explícito y puntos con `position`

- El brief permitía inicio+duración o inicio+fin "pero el fin debe ser explícito". Modelé `startAt/endAt` (TimestampTz): el fin explícito evita ambigüedad y hace el constraint trivial. Duración derivable = `end - start`.
- Puntos de ruta como tabla `route_points` con `position` entero en lugar de JSON array: mantiene el orden consultable/indexable y FKs hacia la ruta con cascade. El orden lo define el índice del array que envía el cliente.

## 7. Seguridad: `npm audit` con criterio

El árbol quedó con **0 vulnerabilidades** después de:
- Downgrade de Prisma 6.16 → 6.12: la cadena `deepmerge-ts` (high) venía de `@prisma/config ≥ 6.13`; ninguna feature nueva del CLI se usa en el proyecto.
- Overrides de npm forzando `@apollo/server ^5.5.1` y `uuid ^11`: `@nestjs/apollo@13.4.5` arrastra un plugin legacy de playground con versiones vulnerables. Verifiqué que el plugin solo se carga con `playground: true` (no lo usamos) y que el override deduplica contra la misma versión ya presente.

Lo que NO hice y por qué: `npm audit fix --force` directo habría bajado `@nestjs/apollo` a v10 (rompe Nest 11). Preferí remediar transitive-dependency por dependencia entendiendo cada cadena.

## 8. Testing: qué cubro y qué no

- Unit: matriz completa de la lógica pura de ventanas (borde tocado, contención, disjunto), escáner de pares, parseo de fechas, detección de violación de BD, y cada service con prisma mockeado — incluyendo el escenario "perdí la carrera y solo la BD me frenó".
- E2E supertest contra la app real con migraciones aplicadas: flujos CRUD, 404s, validaciones 400, cascadas de borrado, restrict de unidades, y la prueba de concurrencia paralela.
- No hice tests E2E de UI (Playwright): con el presupuesto de ~5h prioricé que la garantía de negocio estuviera blindada por detrás de la UI. Sería lo próximo.

## 9. Lo que la IA propuso y descarté

- **Soft-deletes y auditoría de cambios**: fuera de alcance del MVP; agregan superficie sin valor para la consigna.
- **GraphQL subscriptions / cache Redis**: innecesarios para el volumen y tiempo real del ejercicio.
- **Auth JWT con roles**: el brief no la pide; la dejé documentada como primer ítem de "con más tiempo" porque en producción es lo primero que haría.
- **Prisma seed script**: lo uso para bootstrap de datos iniciales (demo/tests/manual QA), pero no como sustituto de validar reglas de negocio por la API real. Las validaciones y conflictos se cubren en services + e2e para no esconder bugs.

## 10. Con más tiempo

1. Auth + multi-tenancy (unidades/rutas por organización).
2. Vista semanal tipo Gantt por unidad con drag&drop de duties.
3. Playwright para el flujo crítico completo desde la UI.
4. CI (GitHub Actions): lint + test + audit + build de imágenes en cada PR.
5. Paginación/filtrado server-side cuando el catálogo crezca.
6. Límite máximo de duración de turno (p.ej. 14h) como segunda regla de negocio — el diseño actual la soporta en `parseWindow`.
