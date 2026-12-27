# Quotient

Quotient is an open learning workspace for software engineers. It combines
structured courses, worked coding problems, interview questions, cheat sheets,
curated roadmaps, an AI glossary, and a prompt template library in one
installable web app.

Public content is readable without an account. Signing in adds progress
tracking, bookmarks, lesson notes, an offline reading queue, and appearance
preferences across devices.

Built with Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS,
NextAuth v5, PostgreSQL through Prisma, and optional Upstash Redis for
distributed rate limiting and caching.

---

## Content categories

Content is organized category-first under `content/`:

- **Backend** (`/backend/*`) — C#, LINQ, EF Core, ASP.NET Core, testing, GraphQL, cloud SDKs
- **Frontend** (`/frontend/*`) — JavaScript, TypeScript, React, Redux, React Query, Apollo, Next.js, Prisma
- **Database** (`/database/*`) — SQL Server, PostgreSQL, database design & SQL problems
- **AI** (`/ai/*`) — AI Basics, Claude, Codex, .NET AI Backends, plus `/ai/glossary` and `/ai/prompts`
- **DevOps** (`/devops/*`) — AWS, Azure, Docker Compose, Git & Linux workflows, CI/CD
- **Architecture** (`/architecture/*`) — Design patterns, clean code, Redis caching, queues, microservices, HLD/LLD & system design
- **Security** (`/security/*`) — Cybersecurity fundamentals, authentication & authorization, full-stack security, .NET & React hardening, AI & LLM security
- **Fundamentals** (`/fundamentals/*`) — Programming foundations, OOP, senior engineering, behavioral Q&As (accessible by URL, omitted from top nav)

---

## Quick start

Requirements: Node.js `>=20.9.0`, Yarn 1.22+, and PostgreSQL for account
features.

```powershell
yarn install
Copy-Item .env.example .env
yarn db:generate
yarn db:migrate
yarn dev
```

Open <http://localhost:3000>. Public content works without an account. Google
sign-in and email magic links need the auth variables in `.env`; saved account
data needs `DATABASE_URL`. For serverless deployments, configure Upstash Redis
(`UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN`); local development
falls back to in-memory rate limiting and caching when Redis is not configured.

---

## Common commands

| Command                  | Purpose                                                 |
| ------------------------ | ------------------------------------------------------- |
| `yarn dev`               | Regenerate content indexes and start Next.js dev server |
| `yarn build`             | Regenerate content indexes and build for production     |
| `yarn typecheck`         | Run `tsc --noEmit` (the enforced TypeScript gate)       |
| `yarn lint` / `lint:fix` | Run ESLint over `.ts` and `.tsx` files                  |
| `yarn format`            | Format repository files with Prettier                   |
| `yarn format:check`      | Check Prettier formatting without modifying files       |
| `yarn test:content`      | Validate content schemas, slugs, and references         |
| `yarn generate:content`  | Rebuild generated `content/*.ts` index files            |

---

## Documentation

| File                                                           | Read it for                                                                 |
| -------------------------------------------------------------- | --------------------------------------------------------------------------- |
| [AGENTS.md](./AGENTS.md)                                       | Repository contract for AI coding agents                                    |
| [agents/architecture.md](./agents/architecture.md)             | System design, routes, rendering, content pipeline, caching, deployment     |
| [agents/data-model.md](./agents/data-model.md)                 | Content schemas, block shapes, PostgreSQL tables, browser storage           |
| [agents/api.md](./agents/api.md)                               | Endpoint contracts, auth, CSRF, rate limits, payloads                       |
| [agents/development.md](./agents/development.md)               | Setup, commands, environment, content workflow, migrations, PWA, deployment |
| [agents/coding-conventions.md](./agents/coding-conventions.md) | TypeScript, server/client boundaries, React, styling, security              |
| [agents/ui-ux.md](./agents/ui-ux.md)                           | Visual system, layout, accessibility, copy                                  |
| [agents/content-author.md](./agents/content-author.md)         | Content author role                                                         |
| [agents/frontend-engineer.md](./agents/frontend-engineer.md)   | Frontend engineer role                                                      |
| [agents/reviewer.md](./agents/reviewer.md)                     | Code reviewer role                                                          |
| [agents/content-qa.md](./agents/content-qa.md)                 | Content QA role                                                             |

`AGENTS.md` is the repository-wide instruction file. If a role guide and
`AGENTS.md` disagree, follow `AGENTS.md` and update the role guide.
