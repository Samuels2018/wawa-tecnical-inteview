# Transport Planner API — Architecture Document

## 1. Architectural Style

The backend is a **NestJS modular monolith** that exposes both **REST** and **GraphQL** APIs over a shared domain service layer, using **Prisma** as the ORM to **PostgreSQL**. It follows a layered, dependency‑injected design:

- **Presentation layer** – REST controllers (`*.controller.ts`) and GraphQL resolvers (`*.resolver.ts`).
- **Domain / application layer** – Services (`*.service.ts`) containing business logic (e.g., duty‑window overlap conflict detection).
- **Data layer** – `PrismaService` wrapping the Prisma client.
- **Cross‑cutting** – Global exception filter, Swagger/OpenAPI bootstrap, health check.

The code is organized as an npm workspace (`apps/api`, `apps/web`), but the API is a single deployable unit built via a multi‑stage Dockerfile (`node:22-alpine`).

## 2. Components & Responsibilities

### 2.1 Composition Root
- **`src/main.ts`** – `bootstrap()` initializes the NestJS app, registers the global `AllExceptionsFilter`, and calls `setupSwagger()`.
- **`src/app.module.ts`** – Root module importing `DutiesModule`, `GqlModule`, `HealthModule`, `PrismaModule`, `RoutesModule`, `UnitsModule`.

### 2.2 Infrastructure / Cross‑cutting
- **`PrismaModule` / `PrismaService`** – Provides the Prisma client; manages connection lifecycle (`onModuleInit`, `onModuleDestroy`).
- **`AllExceptionsFilter`** (`common/all-exceptions.filter.ts`) – Global filter that catches all exceptions and maps Prisma errors to HTTP responses via `mapPrismaError()`.
- **`HealthModule` / `HealthController`** – `/health` endpoint for liveness/readiness.
- **`common/swagger.ts`** – `setupSwagger()` configures OpenAPI docs.
- **`common/overlap.util.ts`** – Pure functions for duty‑window overlap detection (`findOverlappingPairs`, `isDbOverlapViolation`, `parseWindow`, etc.).

### 2.3 Feature Modules (Domain)
| Module | Responsibility |
|--------|----------------|
| **DutiesModule** | CRUD for duties (REST + GraphQL). Conflict detection on create/update via `DutiesService` and `overlap.util`. DTOs: `CreateDutyDto`, `UpdateDutyDto`, `DutyQueryDto`. |
| **RoutesModule** | CRUD for transport routes (REST + GraphQL). DTOs: `CreateRouteDto`, `UpdateRouteDto`. |
| **UnitsModule** | CRUD for units (REST + GraphQL). DTOs: `CreateUnitDto`, `UpdateUnitDto`. |
| **GqlModule** | GraphQL schema wiring; uses `gql.inputs.ts` (input types) and `gql.types.ts` (object types). Resolvers: `DutiesResolver`, `RoutesResolver`, `UnitsResolver`. |

### 2.4 Tests
- **Unit** – `*.service.spec.ts`, `overlap.util.spec.ts` (Jest).
- **E2E** – `test/duties.e2e-spec.ts` with `test/global-setup.cjs` (`ensureDatabase()`) and `test/env.cjs`.

## 3. Data Flow

### 3.1 Request Flow (Read)
```
Client → Controller/Resolver → Service → PrismaService → PostgreSQL
       ← Response ←           ← DTO  ←            ← Rows
```

### 3.2 Write Path with Conflict Detection (Duties)
1. REST `POST /duties` or GraphQL `createDuty` → `DutiesController`/`DutiesResolver` → `DutiesService.create()`.
2. Service calls `findConflict()` / `reraiseOverlap()` which use `overlap.util` to detect window overlaps.
3. If a DB overlap violation exists, a conflict exception is thrown (mapped to 409 by filter).
4. Otherwise `PrismaService` writes to PostgreSQL and returns the entity.

### 3.3 Error Flow
Exception thrown anywhere → `AllExceptionsFilter.catch()` → `mapPrismaError()` / `describeTarget()` → formatted HTTP error response.

### 3.4 Lifecycle Flow
`bootstrap()` → `PrismaService.onModuleInit()` (connect) → app listens → on shutdown `PrismaService.onModuleDestroy()` (disconnect).

## 4. External Integrations
- **PostgreSQL** – primary datastore via Prisma migrations (`prisma/migrations`).
- **Apollo Server** (`@apollo/server`, `@as-integrations/express5`, `@nestjs/apollo`) – GraphQL execution.
- **Swagger / OpenAPI** (`@nestjs/swagger`) – API docs.
- **class-validator / class-transformer** – DTO validation and serialization.
- **NestJS Common/Core** – DI, decorators, pipes.

## 5. Diagrams

### 5.1 Module Composition (`app.module.ts`)
```mermaid
%%{init: {"theme": "dark", "themeVariables": {"fontSize": "15.0px", "fontFamily": "Segoe UI, system-ui, sans-serif", "primaryColor": "#1e293b", "primaryTextColor": "#e2e8f0", "primaryBorderColor": "#38bdf8", "secondaryColor": "#0f172a", "tertiaryColor": "#334155", "lineColor": "#64748b", "textColor": "#e2e8f0"}, "flowchart": {"htmlLabels": true, "curve": "basis", "nodeSpacing": 48, "rankSpacing": 64, "padding": 14, "diagramPadding": 10, "useMaxWidth": true}}}%%
flowchart LR
    subgraph app_module_ts_External_generated_1918e699["External / generated"]
        global_9027cc5a("Global")
        src_duties_duties_module_ts_module_2d4b89e0("Module")
        src_graphql_gql_module_ts_module_60a6383c("Module")
        src_health_health_module_ts_module_7696f497("Module")
        src_prisma_prisma_module_ts_module_f155ab81("Module")
    end
    subgraph app_module_ts_src_duties_duties_module_ts_aa86b055["src/duties/duties.module.ts"]
        src_duties_duties_module_aeb6d5e5("duties.module.ts")
        src_duties_duties_module_dutiesmodule_c81465a4("DutiesModulesrc/duties/duties.module.ts")
    end
    subgraph app_module_ts_src_graphql_gql_module_ts_80efd81a["src/graphql/gql.module.ts"]
        src_graphql_gql_module_70259953("gql.module.ts")
        src_graphql_gql_module_gqlmodule_490ffe8f("GqlModulesrc/graphql/gql.module.ts")
    end
    subgraph app_module_ts_src_health_health_module_ts_b503f4b3["src/health/health.module.ts"]
        src_health_health_module_5ed88297("health.module.ts")
        src_health_health_module_healthmodule_5967cc4a("HealthModulesrc/health/health.module.ts")
    end
    subgraph app_module_ts_src_prisma_prisma_module_ts_14329e25["src/prisma/prisma.module.ts"]
        src_prisma_prisma_module_prismamodule_b4ad6100("PrismaModulesrc/prisma/prisma.module.ts")
        src_prisma_prisma_module_cef87a24("prisma.module.ts")
    end
    subgraph app_module_ts_src_routes_routes_module_ts_ea33ebb0["src/routes/routes.module.ts"]
        src_routes_routes_module_91eb1422("routes.module.ts")
        src_routes_routes_module_routesmodule_239896ff("RoutesModulesrc/routes/routes.module.ts")
    end
    subgraph app_module_ts_src_units_units_module_ts_5a83a6a4["src/units/units.module.ts"]
        src_units_units_module_9e6c120e("units.module.ts")
        src_units_units_module_unitsmodule_e7bd8b5c("UnitsModulesrc/units/units.module.ts")
    end
    src_app_module_e5581a75("app.module.ts")
    src_app_module_e5581a75 -->|imports| src_duties_duties_module_dutiesmodule_c81465a4
    src_app_module_e5581a75 -->|imports| src_graphql_gql_module_gqlmodule_490ffe8f
    src_app_module_e5581a75 -->|imports| src_health_health_module_healthmodule_5967cc4a
    src_app_module_e5581a75 -->|imports| src_prisma_prisma_module_prismamodule_b4ad6100
    src_app_module_e5581a75 -->|imports| src_routes_routes_module_routesmodule_239896ff
    src_app_module_e5581a75 -->|imports| src_units_units_module_unitsmodule_e7bd8b5c
    src_app_module_e5581a75 -->|imports| src_duties_duties_module_aeb6d5e5
    src_app_module_e5581a75 -->|imports| src_graphql_gql_module_70259953
    src_app_module_e5581a75 -->|imports| src_health_health_module_5ed88297
    src_app_module_e5581a75 -->|imports| src_prisma_prisma_module_cef87a24
    src_app_module_e5581a75 -->|imports| src_routes_routes_module_91eb1422
    src_app_module_e5581a75 -->|imports| src_units_units_module_9e6c120e
    src_duties_duties_module_aeb6d5e5 -->|imports| src_prisma_prisma_module_prismamodule_b4ad6100
    src_duties_duties_module_aeb6d5e5 -->|imports| src_prisma_prisma_module_cef87a24
    src_graphql_gql_module_70259953 -->|imports| src_duties_duties_module_dutiesmodule_c81465a4
    src_graphql_gql_module_70259953 -->|imports| src_routes_routes_module_routesmodule_239896ff
    src_graphql_gql_module_70259953 -->|imports| src_units_units_module_unitsmodule_e7bd8b5c
    src_graphql_gql_module_70259953 -->|imports| src_duties_duties_module_aeb6d5e5
    src_graphql_gql_module_70259953 -->|imports| src_routes_routes_module_91eb1422
    src_graphql_gql_module_70259953 -->|imports| src_units_units_module_9e6c120e
    src_health_health_module_5ed88297 -->|imports| src_prisma_prisma_module_prismamodule_b4ad6100
    src_health_health_module_5ed88297 -->|imports| src_prisma_prisma_module_cef87a24
    src_routes_routes_module_91eb1422 -->|imports| src_prisma_prisma_module_prismamodule_b4ad6100
    src_routes_routes_module_91eb1422 -->|imports| src_prisma_prisma_module_cef87a24
```

### 5.2 Infrastructure & Bootstrap (`main.ts`, `PrismaService`, `HealthController`, `AllExceptionsFilter`)
```mermaid
%%{init: {"theme": "dark", "themeVariables": {"fontSize": "15.0px", "fontFamily": "Segoe UI, system-ui, sans-serif", "primaryColor": "#1e293b", "primaryTextColor": "#e2e8f0", "primaryBorderColor": "#38bdf8", "secondaryColor": "#0f172a", "tertiaryColor": "#334155", "lineColor": "#64748b", "textColor": "#e2e8f0"}, "flowchart": {"htmlLabels": true, "curve": "basis", "nodeSpacing": 48, "rankSpacing": 64, "padding": 14, "diagramPadding": 10, "useMaxWidth": true}}}%%
flowchart LR
    subgraph cli_skills_src_common_all_exceptions_filter_ts_e35f395e["src/common/all-exceptions.filter.ts"]
        src_common_all_exceptions_filter_allexceptionsfi_c953d9e6("AllExceptionsFiltersrc/common/all-exceptions.filter.ts")
        src_common_all_exceptions_filter_allexceptionsfi_e3048f50("catch()src/common/all-exceptions.filter.ts")
        src_common_all_exceptions_filter_allexceptionsfi_722989c4("mapPrismaError()src/common/all-exceptions.filter.ts")
        src_common_all_exceptions_filter_allexceptionsfi_4f3da53f("describeTarget()src/common/all-exceptions.filter.ts")
    end
    subgraph cli_skills_src_health_health_controller_ts_ade78ad7["src/health/health.controller.ts"]
        src_health_health_controller_5a36f9ca("health.controller.ts")
        src_health_health_controller_healthcontroller_4f0a776d("HealthControllersrc/health/health.controller.ts")
        src_health_health_controller_healthcontroller_ch_3d568303("check()src/health/health.controller.ts")
        src_health_health_controller_healthcontroller_co_cb74a539("constructor()src/health/health.controller.ts")
    end
    subgraph cli_skills_src_prisma_prisma_service_ts_4dc9be2d["src/prisma/prisma.service.ts"]
        src_prisma_prisma_service_prismaservice_26b5b1c0("PrismaServicesrc/prisma/prisma.service.ts")
        src_prisma_prisma_service_prismaservice_onmodule_906ca6ab("onModuleDestroy()src/prisma/prisma.service.ts")
        src_prisma_prisma_service_prismaservice_onmodule_67102d6d("onModuleInit()src/prisma/prisma.service.ts")
        src_prisma_prisma_service_73d780d4("prisma.service.ts")
    end
    subgraph cli_skills_src_main_ts_a26b04df["src/main.ts"]
        src_main_3231ff52("main.ts")
        src_main_bootstrap_4ff3dba6("bootstrap()src/main.ts")
    end
    src_app_module_appmodule_0d5d396f("AppModulesrc/app.module.ts")
    src_common_swagger_setupswagger_6d62f30d("setupSwagger()src/common/swagger.ts")
    src_duties_duties_service_spec_aa366727("duties.service.spec.ts")
    test_duties_e2e_spec_6bd267d8("duties.e2e-spec.ts")
    src_common_all_exceptions_filter_allexceptionsfi_c953d9e6 -->|method| src_common_all_exceptions_filter_allexceptionsfi_e3048f50
    src_common_all_exceptions_filter_allexceptionsfi_c953d9e6 -->|method| src_common_all_exceptions_filter_allexceptionsfi_722989c4
    src_common_all_exceptions_filter_allexceptionsfi_c953d9e6 -->|method| src_common_all_exceptions_filter_allexceptionsfi_4f3da53f
    src_health_health_controller_healthcontroller_4f0a776d -->|method| src_health_health_controller_healthcontroller_ch_3d568303
    src_health_health_controller_healthcontroller_4f0a776d -->|method| src_health_health_controller_healthcontroller_co_cb74a539
    src_prisma_prisma_service_prismaservice_26b5b1c0 -->|method| src_prisma_prisma_service_prismaservice_onmodule_906ca6ab
    src_prisma_prisma_service_prismaservice_26b5b1c0 -->|method| src_prisma_prisma_service_prismaservice_onmodule_67102d6d
    src_common_all_exceptions_filter_allexceptionsfi_e3048f50 -->|calls| src_common_all_exceptions_filter_allexceptionsfi_722989c4
    src_common_all_exceptions_filter_allexceptionsfi_722989c4 -->|calls| src_common_all_exceptions_filter_allexceptionsfi_4f3da53f
    src_main_bootstrap_4ff3dba6 -->|calls| src_common_swagger_setupswagger_6d62f30d
    src_duties_duties_service_spec_aa366727 -->|imports| src_prisma_prisma_service_prismaservice_26b5b1c0
    src_duties_duties_service_spec_aa366727 -->|imports| src_prisma_prisma_service_73d780d4
    src_health_health_controller_5a36f9ca -->|imports| src_prisma_prisma_service_prismaservice_26b5b1c0
    src_health_health_controller_5a36f9ca -->|imports| src_prisma_prisma_service_73d780d4
    src_main_3231ff52 -->|imports| src_app_module_appmodule_0d5d396f
    src_main_3231ff52 -->|imports| src_common_all_exceptions_filter_allexceptionsfi_c953d9e6
    src_main_3231ff52 -->|imports| src_common_swagger_setupswagger_6d62f30d
    test_duties_e2e_spec_6bd267d8 -->|imports| src_app_module_appmodule_0d5d396f
    test_duties_e2e_spec_6bd267d8 -->|imports| src_common_swagger_setupswagger_6d62f30d
    test_duties_e2e_spec_6bd267d8 -->|imports| src_prisma_prisma_service_prismaservice_26b5b1c0
    test_duties_e2e_spec_6bd267d8 -->|imports| src_prisma_prisma_service_73d780d4
```

### 5.3 Duties Domain (Controller & Service with Conflict Detection)
```mermaid
%%{init: {"theme": "dark", "themeVariables": {"fontSize": "15.0px", "fontFamily": "Segoe UI, system-ui, sans-serif", "primaryColor": "#1e293b", "primaryTextColor": "#e2e8f0", "primaryBorderColor": "#38bdf8", "secondaryColor": "#0f172a", "tertiaryColor": "#334155", "lineColor": "#64748b", "textColor": "#e2e8f0"}, "flowchart": {"htmlLabels": true, "curve": "basis", "nodeSpacing": 48, "rankSpacing": 64, "padding": 14, "diagramPadding": 10, "useMaxWidth": true}}}%%
flowchart LR
    subgraph analysis_clustering_src_duties_duties_controller_805b1714["src/duties/duties.controller.ts"]
        src_duties_duties_controller_ad34ee60("duties.controller.ts")
        src_duties_duties_controller_dutiescontroller_e314c6e4("DutiesControllersrc/duties/duties.controller.ts")
        src_duties_duties_controller_dutiescontroller_co_27a0816f("constructor()src/duties/duties.controller.ts")
        src_duties_duties_controller_dutiescontroller_fi_d530a0cd("findConflicts()src/duties/duties.controller.ts")
        src_duties_duties_controller_dutiescontroller_cr_0dd84e1b("create()src/duties/duties.controller.ts")
        src_duties_duties_controller_dutiescontroller_fi_1fd28e2a("findAll()src/duties/duties.controller.ts")
        src_duties_duties_controller_dutiescontroller_up_b7a096cd("update()src/duties/duties.controller.ts")
        src_duties_duties_controller_dutiescontroller_re_5fded0bd("remove()src/duties/duties.controller.ts")
    end
    subgraph analysis_clustering_src_duties_duties_service_ts_b0214085["src/duties/duties.service.ts"]
        src_duties_duties_service_48d32073("duties.service.ts")
        src_duties_duties_service_dutiesservice_b79fd6c0("DutiesServicesrc/duties/duties.service.ts")
        src_duties_duties_service_dutiesservice_findconf_0776e094("findConflicts()src/duties/duties.service.ts")
        src_duties_duties_service_dutiesservice_findconf_ac28cba1("findConflict()src/duties/duties.service.ts")
        src_duties_duties_service_dutiesservice_reraiseo_c20f191d("reraiseOverlap()src/duties/duties.service.ts")
        src_duties_duties_service_dutiesservice_create_01a0ffe3("create()src/duties/duties.service.ts")
        src_duties_duties_service_dutiesservice_findall_4993573a("findAll()src/duties/duties.service.ts")
        src_duties_duties_service_dutiesservice_update_f6d51a22("update()src/duties/duties.service.ts")
    end
    src_common_overlap_util_spec_9545ffd6("overlap.util.spec.ts")
    src_graphql_duties_resolver_dutiesresolver_c3e0aaef("DutiesResolversrc/graphql/duties.resolver.ts")
    src_duties_duties_controller_dutiescontroller_e314c6e4 -->|method| src_duties_duties_controller_dutiescontroller_co_27a0816f
    src_duties_duties_controller_dutiescontroller_e314c6e4 -->|method| src_duties_duties_controller_dutiescontroller_fi_d530a0cd
    src_duties_duties_controller_dutiescontroller_e314c6e4 -->|method| src_duties_duties_controller_dutiescontroller_cr_0dd84e1b
    src_duties_duties_controller_dutiescontroller_e314c6e4 -->|method| src_duties_duties_controller_dutiescontroller_fi_1fd28e2a
    src_duties_duties_controller_dutiescontroller_e314c6e4 -->|method| src_duties_duties_controller_dutiescontroller_up_b7a096cd
    src_duties_duties_controller_dutiescontroller_e314c6e4 -->|method| src_duties_duties_controller_dutiescontroller_re_5fded0bd
    src_duties_duties_service_dutiesservice_b79fd6c0 -->|method| src_duties_duties_service_dutiesservice_findconf_0776e094
    src_duties_duties_service_dutiesservice_b79fd6c0 -->|method| src_duties_duties_service_dutiesservice_findconf_ac28cba1
    src_duties_duties_service_dutiesservice_b79fd6c0 -->|method| src_duties_duties_service_dutiesservice_reraiseo_c20f191d
    src_duties_duties_service_dutiesservice_b79fd6c0 -->|method| src_duties_duties_service_dutiesservice_create_01a0ffe3
    src_duties_duties_service_dutiesservice_b79fd6c0 -->|method| src_duties_duties_service_dutiesservice_findall_4993573a
    src_duties_duties_service_dutiesservice_b79fd6c0 -->|method| src_duties_duties_service_dutiesservice_update_f6d51a22
    src_duties_duties_service_dutiesservice_create_01a0ffe3 -->|calls| src_duties_duties_service_dutiesservice_findconf_ac28cba1
    src_duties_duties_service_dutiesservice_create_01a0ffe3 -->|calls| src_duties_duties_service_dutiesservice_reraiseo_c20f191d
    src_duties_duties_service_dutiesservice_update_f6d51a22 -->|calls| src_duties_duties_service_dutiesservice_findconf_ac28cba1
    src_duties_duties_service_dutiesservice_update_f6d51a22 -->|calls| src_duties_duties_service_dutiesservice_reraiseo_c20f191d
    src_duties_duties_controller_ad34ee60 -->|imports| src_duties_duties_service_dutiesservice_b79fd6c0
    src_duties_duties_controller_ad34ee60 -->|imports| src_duties_duties_service_48d32073
```

### 5.4 Routes Domain (Resolver & Controller)
```mermaid
%%{init: {"theme": "dark", "themeVariables": {"fontSize": "15.0px", "fontFamily": "Segoe UI, system-ui, sans-serif", "primaryColor": "#1e293b", "primaryTextColor": "#e2e8f0", "primaryBorderColor": "#38bdf8", "secondaryColor": "#0f172a", "tertiaryColor": "#334155", "lineColor": "#64748b", "textColor": "#e2e8f0"}, "flowchart": {"htmlLabels": true, "curve": "basis", "nodeSpacing": 48, "rankSpacing": 64, "padding": 14, "diagramPadding": 10, "useMaxWidth": true}}}%%
flowchart LR
    subgraph ingest_cache_update_src_graphql_routes_resolver_54b775a5["src/graphql/routes.resolver.ts"]
        src_graphql_routes_resolver_1ccb59a5("routes.resolver.ts")
        src_graphql_routes_resolver_routesresolver_56d13f80("RoutesResolversrc/graphql/routes.resolver.ts")
        src_graphql_routes_resolver_routesresolver_const_0e70c33e("constructor()src/graphql/routes.resolver.ts")
        src_graphql_routes_resolver_routesresolver_route_6be2f3f0("routes()src/graphql/routes.resolver.ts")
        src_graphql_routes_resolver_routesresolver_route_6dc8a24e("route()src/graphql/routes.resolver.ts")
        src_graphql_routes_resolver_routesresolver_creat_d457d3ef("createRoute()src/graphql/routes.resolver.ts")
        src_graphql_routes_resolver_routesresolver_updat_76653938("updateRoute()src/graphql/routes.resolver.ts")
        src_graphql_routes_resolver_routesresolver_delet_28d1f057("deleteRoute()src/graphql/routes.resolver.ts")
    end
    subgraph ingest_cache_update_src_routes_routes_controller_27e3d1d9["src/routes/routes.controller.ts"]
        src_routes_routes_controller_507fcee4("routes.controller.ts")
        src_routes_routes_controller_routescontroller_5df9a2c4("RoutesControllersrc/routes/routes.controller.ts")
        src_routes_routes_controller_routescontroller_co_3e1a3d02("constructor()src/routes/routes.controller.ts")
        src_routes_routes_controller_routescontroller_cr_9a21bf33("create()src/routes/routes.controller.ts")
        src_routes_routes_controller_routescontroller_fi_6bc6afe4("findAll()src/routes/routes.controller.ts")
        src_routes_routes_controller_routescontroller_fi_d9db8193("findOne()src/routes/routes.controller.ts")
        src_routes_routes_controller_routescontroller_up_566276c7("update()src/routes/routes.controller.ts")
        src_routes_routes_controller_routescontroller_re_5b252cff("remove()src/routes/routes.controller.ts")
    end
    src_graphql_units_resolver_unitsresolver_6aff9dd1("UnitsResolversrc/graphql/units.resolver.ts")
    src_units_units_service_unitsservice_99f77db2("UnitsServicesrc/units/units.service.ts")
    src_graphql_routes_resolver_routesresolver_56d13f80 -->|method| src_graphql_routes_resolver_routesresolver_const_0e70c33e
    src_graphql_routes_resolver_routesresolver_56d13f80 -->|method| src_graphql_routes_resolver_routesresolver_route_6be2f3f0
    src_graphql_routes_resolver_routesresolver_56d13f80 -->|method| src_graphql_routes_resolver_routesresolver_route_6dc8a24e
    src_graphql_routes_resolver_routesresolver_56d13f80 -->|method| src_graphql_routes_resolver_routesresolver_creat_d457d3ef
    src_graphql_routes_resolver_routesresolver_56d13f80 -->|method| src_graphql_routes_resolver_routesresolver_updat_76653938
    src_graphql_routes_resolver_routesresolver_56d13f80 -->|method| src_graphql_routes_resolver_routesresolver_delet_28d1f057
    src_routes_routes_controller_routescontroller_5df9a2c4 -->|method| src_routes_routes_controller_routescontroller_co_3e1a3d02
    src_routes_routes_controller_routescontroller_5df9a2c4 -->|method| src_routes_routes_controller_routescontroller_cr_9a21bf33
    src_routes_routes_controller_routescontroller_5df9a2c4 -->|method| src_routes_routes_controller_routescontroller_fi_6bc6afe4
    src_routes_routes_controller_routescontroller_5df9a2c4 -->|method| src_routes_routes_controller_routescontroller_fi_d9db8193
    src_routes_routes_controller_routescontroller_5df9a2c4 -->|method| src_routes_routes_controller_routescontroller_up_566276c7
    src_routes_routes_controller_routescontroller_5df9a2c4 -->|method| src_routes_routes_controller_routescontroller_re_5b252cff
```

### 5.5 GraphQL Input & Type Definitions
```mermaid
%%{init: {"theme": "dark", "themeVariables": {"fontSize": "15.0px", "fontFamily": "Segoe UI, system-ui, sans-serif", "primaryColor": "#1e293b", "primaryTextColor": "#e2e8f0", "primaryBorderColor": "#38bdf8", "secondaryColor": "#0f172a", "tertiaryColor": "#334155", "lineColor": "#64748b", "textColor": "#e2e8f0"}, "flowchart": {"htmlLabels": true, "curve": "basis", "nodeSpacing": 48, "rankSpacing": 64, "padding": 14, "diagramPadding": 10, "useMaxWidth": true}}}%%
flowchart LR
    subgraph gql_inputs_ts_External_generated_d41f0309["External / generated"]
        src_graphql_gql_inputs_ts_field_97649b0b("Field")
        inputtype_d1c42695("InputType")
        src_graphql_gql_inputs_ts_isdatestring_d21b3d25("IsDateString")
        src_graphql_gql_inputs_ts_islatitude_72081c3f("IsLatitude")
        src_graphql_gql_inputs_ts_islongitude_8084c079("IsLongitude")
        src_graphql_gql_inputs_ts_isoptional_d6015f17("IsOptional")
        src_graphql_gql_inputs_ts_isstring_26e9e3d9("IsString")
        src_graphql_gql_inputs_ts_isuuid_62de12a0("IsUUID")
        src_graphql_gql_inputs_ts_maxlength_0c1bb57c("MaxLength")
    end
    subgraph gql_inputs_ts_src_graphql_gql_inputs_ts_cb73d345["src/graphql/gql.inputs.ts"]
        src_graphql_gql_inputs_gqlcreateunitinput_80bf845e("GqlCreateUnitInputsrc/graphql/gql.inputs.ts")
        src_graphql_gql_inputs_gqlupdateunitinput_9803d9ec("GqlUpdateUnitInputsrc/graphql/gql.inputs.ts")
        src_graphql_gql_inputs_ac46caf3("gql.inputs.ts")
        src_graphql_gql_inputs_gqlcreatedutyinput_adbfa20c("GqlCreateDutyInputsrc/graphql/gql.inputs.ts")
        src_graphql_gql_inputs_gqlcreaterouteinput_6c3ab873("GqlCreateRouteInputsrc/graphql/gql.inputs.ts")
        src_graphql_gql_inputs_gqlpointinput_3c194802("GqlPointInputsrc/graphql/gql.inputs.ts")
        src_graphql_gql_inputs_gqlupdatedutyinput_cc894ad9("GqlUpdateDutyInputsrc/graphql/gql.inputs.ts")
        src_graphql_gql_inputs_gqlupdaterouteinput_c24a6266("GqlUpdateRouteInputsrc/graphql/gql.inputs.ts")
    end
    src_graphql_units_resolver_5a6e99cd("units.resolver.ts")
    src_graphql_units_resolver_5a6e99cd -->|imports| src_graphql_gql_inputs_gqlcreateunitinput_80bf845e
    src_graphql_units_resolver_5a6e99cd -->|imports| src_graphql_gql_inputs_gqlupdateunitinput_9803d9ec
    src_graphql_units_resolver_5a6e99cd -->|imports| src_graphql_gql_inputs_ac46caf3
```

```mermaid
%%{init: {"theme": "dark", "themeVariables": {"fontSize": "15.0px", "fontFamily": "Segoe UI, system-ui, sans-serif", "primaryColor": "#1e293b", "primaryTextColor": "#e2e8f0", "primaryBorderColor": "#38bdf8", "secondaryColor": "#0f172a", "tertiaryColor": "#334155", "lineColor": "#64748b", "textColor": "#e2e8f0"}, "flowchart": {"htmlLabels": true, "curve": "basis", "nodeSpacing": 48, "rankSpacing": 64, "padding": 14, "diagramPadding": 10, "useMaxWidth": true}}}%%
flowchart LR
    subgraph gql_types_ts_src_graphql_gql_types_ts_7f182dff["src/graphql/gql.types.ts"]
        src_graphql_gql_types_gqlconflictpair_3223f700("GqlConflictPairsrc/graphql/gql.types.ts")
        src_graphql_gql_types_gqlduty_37607bfe("GqlDutysrc/graphql/gql.types.ts")
        src_graphql_gql_types_c6aa0ed0("gql.types.ts")
        src_graphql_gql_types_gqldutycount_ca6c3734("GqlDutyCountsrc/graphql/gql.types.ts")
        src_graphql_gql_types_gqlpoint_e2938ad2("GqlPointsrc/graphql/gql.types.ts")
        src_graphql_gql_types_gqlroute_98b1338c("GqlRoutesrc/graphql/gql.types.ts")
        src_graphql_gql_types_gqlroutesummary_c2195b57("GqlRouteSummarysrc/graphql/gql.types.ts")
        src_graphql_gql_types_gqlunit_2b880d9c("GqlUnitsrc/graphql/gql.types.ts")
        src_graphql_gql_types_gqlunitsummary_1d5748e2("GqlUnitSummarysrc/graphql/gql.types.ts")
    end
    subgraph gql_types_ts_External_generated_93d84109["External / generated"]
        src_graphql_gql_types_ts_field_c2b7b6fd("Field")
        objecttype_56bc9eea("ObjectType")
    end
    src_graphql_duties_resolver_5c5706a2("duties.resolver.ts")
    src_graphql_duties_resolver_5c5706a2 -->|imports| src_graphql_gql_types_gqlconflictpair_3223f700
    src_graphql_duties_resolver_5c5706a2 -->|imports| src_graphql_gql_types_gqlduty_37607bfe
    src_graphql_duties_resolver_5c5706a2 -->|imports| src_graphql_gql_types_c6aa0ed0
```

### 5.6 Key Dependency Packages
```mermaid
%%{init: {"theme": "dark", "themeVariables": {"fontSize": "15.0px", "fontFamily": "Segoe UI, system-ui, sans-serif", "primaryColor": "#1e293b", "primaryTextColor": "#e2e8f0", "primaryBorderColor": "#38bdf8", "secondaryColor": "#0f172a", "tertiaryColor": "#334155", "lineColor": "#64748b", "textColor": "#e2e8f0"}, "flowchart": {"htmlLabels": true, "curve": "basis", "nodeSpacing": 48, "rankSpacing": 64, "padding": 14, "diagramPadding": 10, "useMaxWidth": true}}}%%
flowchart LR
    package_dependencies_apollo_server_4897420f("@apollo/serverpackage.json")
    package_dependencies_as_integrations_express5_9119dbd0("@as-integrations/express5package.json")
    package_dependencies_class_transformer_888ba805("class-transformerpackage.json")
    package_dependencies_class_validator_b995ad34("class-validatorpackage.json")
    package_dependencies_graphql_55c93583("graphqlpackage.json")
    package_dependencies_nestjs_apollo_b42ccd58("@nestjs/apollopackage.json")
    apollo_server_1819e8c0("@apollo/serverpackage.json")
    as_integrations_express5_97b8dccc("@as-integrations/express5package.json")
    class_transformer_844717e3("class-transformerpackage.json")
    class_validator_d17a0577("class-validatorpackage.json")
    graphql_9fdcc7f2("graphqlpackage.json")
    nestjs_apollo_ef75280b("@nestjs/apollopackage.json")
    package_dependencies_nestjs_common_a7de25c5("@nestjs/commonpackage.json")
    nestjs_common_e47a4c03("@nestjs/commonpackage.json")
    package_dependencies_nestjs_core_2153333c("@nestjs/corepackage.json")
    nestjs_core_de13acd5("@nestjs/corepackage.json")
    package_dependencies_nestjs_graphql_80957810("@nestjs/graphqlpackage.json")
    nestjs_graphql_a9ecc9e3("@nestjs/graphqlpackage.json")
    package_dependencies_apollo_server_4897420f -->|imports| apollo_server_1819e8c0
    package_dependencies_as_integrations_express5_9119dbd0 -->|imports| as_integrations_express5_97b8dccc
    package_dependencies_class_transformer_888ba805 -->|imports| class_transformer_844717e3
    package_dependencies_class_validator_b995ad34 -->|imports| class_validator_d17a0577
    package_dependencies_graphql_55c93583 -->|imports| graphql_9fdcc7f2
    package_dependencies_nestjs_apollo_b42ccd58 -->|imports| nestjs_apollo_ef75280b
    package_dependencies_nestjs_common_a7de25c5 -->|imports| nestjs_common_e47a4c03
    package_dependencies_nestjs_core_2153333c -->|imports| nestjs_core_de13acd5
    package_dependencies_nestjs_graphql_80957810 -->|imports| nestjs_graphql_a9ecc9e3
```

## 6. Technology Stack
- **Runtime**: Node.js 22 (Alpine) via Docker multi‑stage build.
- **Framework**: NestJS (Express under the hood, `@nestjs/core`, `@nestjs/common`).
- **API Styles**: REST (Controllers) + GraphQL (`@nestjs/graphql`, Apollo Server, `@as-integrations/express5`).
- **ORM / DB**: Prisma + PostgreSQL (`@prisma/client`, `prisma`).
- **Validation / Serialization**: class-validator, class-transformer.
- **API Docs**: Swagger / OpenAPI (`@nestjs/swagger`).
- **Testing**: Jest, NestJS testing utilities, Prisma test DB bootstrap (`global-setup.cjs`).
- **Build**: TypeScript (`tsc`), npm workspaces, `rimraf`, `concurrently`.
- **Packaging**: Docker (`node:22-alpine` build & runtime stages).