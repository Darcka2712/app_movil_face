# AGENT QUICKSTART — AgroFace

> **Regla de Oro:** Código gana sobre documentación. Si docs contradicen código, usar código como fuente.

---

## 🚀 Project Identity

```
Proyecto: AgroFace
Stack: Node.js ESM + Express + PostgreSQL 17 + Sequelize 6
Frontend: Vite + React 19 + TS + Tailwind CSS 4
```

**Prohibido:** mezclas/, Next.js, BaseValidator, src/models/, jsonwebtoken  
**Canónico:** AgroFace, src/modules/, src/schema/, sql/migrations/, scripts/, frontend-v2/, jose, Zod

---

## ⚡ Skills Ecosystem (Activas)

```text
codebase-memory   → callers, arquitectura, impacto
nodejs-backend-patterns   → backend design + patterns
nodejs-express-server     → Express servers + auth
nodejs-best-practices     → Node.js decision-making
ponytail                  → minimal change (YAGNI)
frontend-design           → UI/React/Tailwind
accessibility             → WCAG 2.2 audit
seo                       → search optimization
superpowers               → session management
caveman                   → compressed communication
```

**Para usar una skill:** `/caveman` / `/ponytail` / skill tool with proper ID

---

## 📁 Rutas Canónicas (no inventar)

| Recurso | Ruta |
|---------|------|
| Nuevo módulo | `src/modules/{nombre}/` |
| Schema | `src/schema/{tabla}.js` |
| DTO | `src/modules/{mod}/dto/{Nombre}DTO.js` |
| Test unitario | `src/modules/{mod}/test/{Nombre}Service.test.js` |
| Test integración | `src/__tests__/integration/{nombre}.test.js` |
| Migración | `sql/migrations/{NNN}-{descripcion}.sql` |
| Seeder | `scripts/seeders/seed-{nombre}.mjs` |
| Middleware | `src/middlewares/{nombre}.js` |
| Utilidad | `src/utils/{nombre}.js` |
| Config | `src/config/{archivo}.mjs` |
| Doc proyecto | `docs/{NN}-{TEMA}.md` |
| Doc módulo | `src/modules/{mod}/README.md` |
| Skill | `.agents/skills/{nombre}/SKILL.md` |
| Subagente | `.opencode/agent/{nombre}/` |

**NO crear:** src/models/, root/*.js, root/*.mjs, root/sql/, src/modules/{mod}/shared/

---

## 🔄 Flujo Canónico (siempre)

```
Request
  ↓ using-superpowers
  ↓ codebase-memory
  ↓ brainstorming (features/bugs)
  ↓ Design
  ↓ using-git-worktrees
  ↓ writing-plans (2+ tasks)
  ↓ TDD / executing-plans
  ↓ subagent-driven-development
  ↓ requesting-code-review
  ↓ Tests
  ↓ Lint
  ↓ sync:docs
  ↓ finishing-a-development-branch
  ↓ Merge / PR
```

**Siempre:** `using-superpowers` primero, `codebase-memory` para exploración, `brainstorming` antes de crear.

---

## 🛡️ Convenciones Obligatorias (chequeo antes commit)

| Regla | Correcto | Incorrecto |
|-------|----------|------------|
| Soft delete | `activo = false` | DELETE físico |
| Auth | `jose` | `jsonwebtoken` |
| JWT key | `Buffer.from(key, 'utf8')` | `hex` |
| Env | `envs.VAR` | `process.env.VAR` |
| Errores | CustomError | `new Error()` |
| Transaction | `DbHelper.withTransaction()` | `sequelize.transaction()` |
| DI | Constructor/factory | `new Dep()` interno |
| Repository | Service → Repository | Controller → Repository |
| DTO | Zod | Query BD |
| Uniqueness | Service/Repository | DTO |
| Hook user | `options.user?.id` | — |
| Events | Después de commit | Dentro transaction |
| FK | `ON DELETE` explícito | Implícito |
| Params | `IdParamDTO` | Sin validación |
| Async | `asyncHandler` | try/catch manual |
| Response | `{success, data}` | Formato inconsistente |
| Pagination | `page/pageSize/hasNext/hasPrev` | `limit/offset` |

---

## 📦 MCP Servers (cómo consultar código)

| MCP | Para | NO Para |
|-----|------|---------|
| `codebase-memory` | Código, callers, arquitectura, impacto | Ejecutar código |
| `filesystem` | Archivos locales | SQL |
| `postgres` | SQL, EXPLAIN, health, migrations | Archivos |
| `open-design` | UI, dashboards, componentes | Backend |
| `docker` | Servicios, logs, health, compose | Código/tests |

---

## ⚠️ Auto-Clarity (confirmación explícita antes de acciones peligrosas)

Never do **without explicit confirmation:**
- `git push --force`
- `docker compose down -v`
- `DELETE FROM`, `DROP TABLE`, `TRUNCATE`
- merge a main (migraciones destructivas)
- cambios auth/authz, criptográficos, JWT, bypass
- cambios middleware chain, nuevas tablas, cambios FK
- spawnear >3 subagentes paralelos

---

## 🛠️ Comandos Útiles

```bash
# Frontend
cd frontend-v2
npm run dev      # Dev server puerto 5173
npm run build
npm run preview

# Backend API
http://localhost:3002/api/v1

# Playwright tests
npx playwright test     # headless
npx playwright test --headed
npx playwright show-report
```

---

## 🆘 Need Help?

1. **Usar-superpowers** → establece cómo encontrar/usar skills
2. **codebase-memory** → explora arquitectura, callers, impacto
3. **brainstorming** → obligatorio antes de cualquier cambio técnico
4. **Check AGENTS.md** → documentación canónica completa

---

*AGENTS.md v9.3 | 2026-10-08*