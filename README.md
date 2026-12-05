# BenefitBridge

**BenefitBridge** is an AI-powered civic benefit discovery, eligibility verification, and application management platform built with React, TypeScript, Tailwind CSS, Firebase, and Google Gemini.

## Key Features

- **Autonomous Agent Workspace (`Dashboard`)**
  - Interactive AI case manager powered by Gemini tool-calling (`src/services/agent/orchestrator.ts`) that inspects your Document Vault, profile, and active applications.
  - **Voice-to-Voice Interaction**: Zero-cost browser Speech-to-Text (`en-IN` / `en-US`) and Text-to-Speech (`useVoiceAgent.ts`) with Voice Mode toggle, live interim transcript, and per-message audio playback.
  - **In-Chat Document Upload**: Attach PDFs or images (`< 700 KB`) directly in chat to store them in your Document Vault and share context with the agent.
- **Document Vault (`DocumentVault`)**
  - Securely upload, preview, download, and manage supporting documents (PDF, PNG, JPG, WEBP) backed by Firestore.
- **Eligibility & Prioritization Engine (`Opportunities`)**
  - Matches user profiles against curated benefit schemes and ranks top recommended actions by confidence and priority.
- **Application & Task Tracking (`Applications`, `ApplicationDetail`, `Tasks`)**
  - Track benefit applications, upcoming renewals, and action items with an auditable activity trail (`AuditLog`).
- **Profile & Account Management (`Profile`)**
  - Manage demographic, income, and benefit preferences, plus a **Danger Zone** for permanent account and data deletion with re-authentication support.
- **Light & Dark Theme**
  - Institutional design system using `Instrument Serif`, `Plus Jakarta Sans`, and `JetBrains Mono`.

## Tech Stack

- **Frontend**: React 19, TypeScript, Vite, Tailwind CSS v4, Framer Motion, Lucide Icons, React Router
- **Backend & Auth**: Firebase Authentication, Cloud Firestore, Firebase Cloud Functions (`functions/`)
- **AI**: Google Gemini API via authenticated proxy endpoints (`api/gemini.js`, `functions/`)
- **Tooling**: `oxlint`, `tsc`, Node.js test runner (`functions/`)

## Getting Started

### Prerequisites

- Node.js 18+
- A Firebase project with Authentication and Firestore enabled
- A Gemini API key configured for the proxy / Cloud Functions

### Installation

```bash
npm install
npm --prefix functions install
```

### Development

```bash
# Start the Vite dev server
npm run dev

# Start the local dev proxy (if testing API endpoints locally)
npm run dev:proxy
```

### Verification & Build

```bash
# Run Cloud Functions unit tests
npm --prefix functions test

# Run linter (oxlint)
npm run lint

# Type-check and build for production
npm run build
```

## Project Structure

```text
├── api/                    # Serverless API handlers (gemini, support, welcome)
├── functions/              # Firebase Cloud Functions & unit tests
├── src/
│   ├── components/         # Shared UI, Layout, Auth, and Landing visuals
│   ├── hooks/              # useAuth, useTheme, useVoiceAgent
│   ├── pages/              # Dashboard, DocumentVault, Opportunities, Applications, Tasks, Profile, etc.
│   ├── services/           # Firestore services, eligibility engine, agent orchestrator & tools
│   └── types/              # TypeScript interfaces
└── firestore.rules         # Firestore security rules
```
