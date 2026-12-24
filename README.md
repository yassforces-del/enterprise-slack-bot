# 🤖 Enterprise Slack Bot Core (Multi-Tenant SaaS CRM, Automated Approvals & AI RAG)

<p align="left">
  <a href="https://github.com/yassforces-del/enterprise-slack-bot/actions/workflows/ci.yml"><img src="https://github.com/yassforces-del/enterprise-slack-bot/actions/workflows/ci.yml/badge.svg" alt="CI Pipeline"></a>
  <a href="https://typescriptlang.org"><img src="https://img.shields.io/badge/TypeScript-5.x-3178C6?style=for-the-badge&logo=typescript&logoColor=white" alt="TypeScript"></a>
  <a href="https://jestjs.io"><img src="https://img.shields.io/badge/Coverage-99.1%25-brightgreen?style=for-the-badge&logo=jest&logoColor=white" alt="Jest Coverage"></a>
  <a href="#architecture--system-design"><img src="https://img.shields.io/badge/Architecture-Hexagonal-blueviolet?style=for-the-badge" alt="Architecture"></a>
  <a href="https://prisma.io"><img src="https://img.shields.io/badge/Database-Prisma%20%2B%20pgvector-2D3748?style=for-the-badge&logo=prisma&logoColor=white" alt="Prisma"></a>
  <a href="https://google.dev"><img src="https://img.shields.io/badge/AI%20%26%20RAG-Gemini-4285F4?style=for-the-badge&logo=google&logoColor=white" alt="Gemini AI"></a>
</p>

A production-grade, **multi-tenant SaaS Slack bot** designed to manage team-isolated ticket approvals, interactive wizards, real-time CRM analytics, and an AI-powered RAG knowledge base. Built with TypeScript, Prisma (`pgvector`), and Gemini AI, and tested with exceptional code coverage (**99.1% line coverage** across **328 passing tests** in **33 test suites**). Demonstrates clean hexagonal architecture, strict dependency injection, and cryptographically/logically secure tenant isolation.

---

## ⚡ Key Features & Resilience Suite

- **Multi-Tenant SaaS Architecture (`teamId` & Workspaces):** Secure data separation allowing the bot to serve multiple distinct Slack workspaces concurrently via custom multi-tenant installation stores (`slackInstallationStore`) with zero risk of data leakage or IDOR vulnerabilities.
- **Multi-Tenant AI Knowledge Base (RAG):** Team-isolated vector search powered by PostgreSQL `pgvector` and Google Gemini (`gemini-embedding-001` + `gemini-3.5-flash-lite`). Supports document chunking & ingestion (`/learn Title | Content`) and grounded Q&A (`/ask Question`) strictly scoped by `teamId`.
- **CRM Dashboard (`/dashboard`):** Real-time ticket analytics, status breakdowns, and team-scoped ticket feeds rendered instantly via Slack Block Kit.
- **Ticket Wizard:** Stateful 3-step interactive ticket creation wizard within Slack modals.
- **Approval Workflow:** One-click asynchronous action logs (approve/reject) with instant state feedback and manager notifications.
- **Enterprise Resilience:** Integrated **Circuit Breaker**, **Automatic Retry**, **Debounce utilities**, and **LRU Caching** to handle transient network failures and rate limits gracefully.
- **Additional Handlers:** Integrated weather handler, feedback flows, and localized automated notifications.

---

## 📐 Architecture & System Design

### 🔹 Hexagonal Architecture (Ports & Adapters)
- **Domain:** Pure framework-agnostic business logic (`domain/services`, `domain/types`, `domain/ports`). Completely isolated from Slack, AI SDKs, and Database layers.
- **Handlers:** Slack entry points acting as primary driving adapters (dashboard, wizard, approvals, RAG `/learn` & `/ask`, feedback, messages, weather).
- **Repositories & Adapters:** Infrastructure adapters using `infrastructure/prisma`, `infrastructure/slack`, and `infrastructure/external-apis` with strict tenant scoping.
- **Services:** Orchestration layer handling core business rules (including `DashboardService`, `TicketService`, `WorkspaceService`, and `RagService`).

### 🔹 Multi-Tenancy & Data Isolation
- **Tenant Context (`teamId`):** Injected into every service signature, repository query, vector similarity search, and approval payload.
- **Secure Queries:** Employs tenant-scoped operations combining record identifiers and cosine similarity queries (`<=>`) with `teamId` filters to guarantee strict data boundaries between different Slack organizations.

### 🔹 Dependency Injection & IoC Container
- **Decoupling:** Services receive repositories and external providers via constructor injection, keeping the domain independent from infrastructure drivers.
- **Testing:** Allows seamless injection of mock objects instead of hitting real databases or AI APIs.
- **Container (`src/config/container.ts`):** Centralized IoC layer that instantiates repositories and adapters once, injects them into services, and exposes services to presentation handlers.

## 📂 Project Structure

```text
src/
│   app.ts
│
├── config/
│   ├── categories.ts
│   └── container.ts
│
├── domain/
│   ├── ports/
│   │   ├── IAiProvider.ts
│   │   ├── IApprovalRepository.ts
│   │   ├── IKnowledgeRepository.ts
│   │   ├── ITicketRepository.ts
│   │   └── IWorkspaceRepository.ts
│   ├── services/
│   │   ├── approval-workflow.ts
│   │   ├── dashboardService.ts
│   │   ├── lazyLoadService.ts
│   │   ├── notificationManager.ts
│   │   ├── ragService.ts
│   │   ├── ticketService.ts
│   │   └── WorkspaceService.ts
│   └── types/
│       ├── approval.ts
│       ├── ticket.ts
│       └── Workspace.ts
│
├── handlers/
│   ├── ApprovalRequestHandler.ts
│   ├── dashboardHandler.ts
│   ├── feedbackHandler.ts
│   ├── messageHandler.ts
│   ├── ragHandler.ts
│   ├── ticketActionHandler.ts
│   ├── ticketWizardHandler.ts
│   ├── weatherHandler.ts
│   └── wizardHandler.ts
│
├── infrastructure/
│   ├── external-apis/
│   │   ├── geminiAiAdapter.ts
│   │   └── weather.ts
│   ├── prisma/
│   │   ├── approvalRepository.ts
│   │   ├── knowledgeRepository.ts
│   │   ├── prisma.ts
│   │   ├── prismaErrorHandler.ts
│   │   ├── ticketRepository.ts
│   │   └── WorkspaceRepository.ts
│   └── slack/
│       └── slackInstallationStore.ts
│
└── utils/
    ├── circuitBreaker.ts
    ├── dateHelper.ts
    ├── debounce.ts
    ├── logger.ts
    ├── LRUcache.ts
    ├── retry.ts
    ├── ticketStatus.ts
    └── validation.ts
```

---

## 🦺 Type Safety & Linting Strategy

- **Edge Validation with Zod:** Rigid type-safety enforced at external Slack and API boundaries before data mutates domain states.
- **Pragmatic Type Casting:** Narrow `as` casts restricted exclusively to error handling and strict Slack payload mapping.
- **Strict Linting (`eslint.config.js`):**
  - Flat config based on `typescript-eslint` enforcing strict type-checking (`recommendedTypeChecked`).
  - Zero-tolerance policy for `no-explicit-any` across all application code (`src/**`).
  - Testing Overrides: Intentionally relaxed rules on `tests/**` (mocks, casts, unbound-method) as a pragmatic trade-off for test flexibility.

---

## 🧪 Bulletproof Testing

The strict decoupling of the domain layer allows for lightning-fast, deterministic test execution with exceptional coverage (**99.1% line coverage** across all **328 passing tests** in **33 test suites**).

```bash
npm test
```

---

## 🚀 Getting Started

### 1. Installation
```bash
npm install
```

### 2. Environment Setup
Create a `.env` file in the root directory:

```env
NODE_ENV=development
PORT=3000
DATABASE_URL="postgresql://user:password@localhost:5432/slack_bot_db?schema=public"
SLACK_BOT_TOKEN="xoxb-your-bot-token"
SLACK_SIGNING_SECRET="your-slack-signing-secret"
SLACK_APP_TOKEN="xapp-your-app-level-token"
SLACK_CLIENT_ID="your-slack-client-id"
SLACK_CLIENT_SECRET="your-slack-client-secret"
SLACK_STATE_SECRET="your-random-state-secret"
SLACK_MANAGER_ID="U0123456789"
OPENWEATHER_API_KEY="your-openweather-api-key"
GEMINI_API_KEY="your-gemini-api-key"
MAX_TICKETS_PER_USER=5
```

### 3. Database Migration & Run
```bash
npx prisma db push
npx prisma generate
npm run dev
```
