# NexusMind — AI Chat Assistant

A premium AI chat assistant with **memory**, **streaming responses**, and **multi-step workflow** capabilities, powered by the **Gemini API**.

![NexusMind](https://img.shields.io/badge/NexusMind-AI%20Assistant-7c3aed?style=for-the-badge)

## ✨ Features

### 💬 Smart Chat
- Real-time **streaming responses** via Server-Sent Events
- Full **Markdown rendering** with syntax-highlighted code blocks
- Copy-to-clipboard on code blocks
- Auto-resizing input with keyboard shortcuts

### 🧠 Persistent Memory
- Conversations are saved to **localStorage** and persist across sessions
- Auto-generated conversation titles
- Browse, switch, and delete past conversations in the sidebar
- Full conversation history sent as context for continuity

### 🔄 Multi-Step Workflows
- Toggle **Workflow Mode** to break complex tasks into structured plans
- AI generates a step-by-step plan as structured JSON
- Each step is executed sequentially with context from previous steps
- Visual timeline panel with progress tracking and per-step results

### ⚙️ Configurable
- Choose from multiple Gemini models (Flash, Flash Lite, 2.5 Flash, 2.5 Pro)
- API key stored securely in localStorage
- Dark glassmorphism UI with smooth animations

---

## 🚀 Getting Started

### 1. Get a Gemini API Key

Visit [Google AI Studio](https://aistudio.google.com/apikey) and create a free API key.

### 2. Run Locally

Serve the project with any static file server:

```bash
# Python
python3 -m http.server 8080

# Node.js (npx)
npx serve .
```

### 3. Open & Configure

1. Open `http://localhost:8080` in your browser
2. Click **Settings** (⚙) in the sidebar
3. Paste your Gemini API key
4. Choose a model (default: Gemini 2.0 Flash)
5. Start chatting!

---

## 🏗️ Architecture

```
nexusmind/
├── index.html          # Main HTML structure
├── css/
│   └── styles.css      # Design system & all styles
├── js/
│   ├── memory.js       # MemoryManager — localStorage persistence
│   ├── api.js          # GeminiAPI — REST API wrapper with streaming
│   ├── workflow.js     # WorkflowEngine — multi-step task orchestration
│   └── app.js          # NexusMindApp — main controller & UI
└── README.md
```

### Module Overview

| Module | Responsibility |
|--------|---------------|
| `MemoryManager` | Conversation CRUD, message persistence, API key & model storage |
| `GeminiAPI` | Standard & streaming API calls, workflow plan generation, step execution |
| `WorkflowEngine` | Plan creation, sequential step execution, progress tracking |
| `NexusMindApp` | UI rendering, event handling, module orchestration |

---

## 📋 How Workflows Work

1. Enable **Workflow Mode** in the sidebar
2. Describe a complex task (e.g., "Research and compare React vs Vue for a dashboard app")
3. NexusMind generates a structured plan with 3–6 steps
4. Each step is executed by the AI with full context from previous results
5. A workflow panel shows real-time progress with a visual timeline
6. The final summary appears as a chat message

---

## 🛠️ Tech Stack

- **Vanilla HTML/CSS/JS** — Zero build tools required
- **Gemini REST API** — Direct fetch with SSE streaming
- **marked.js** — Markdown rendering (CDN)
- **highlight.js** — Code syntax highlighting (CDN)
- **Inter + JetBrains Mono** — Google Fonts typography

---

## 📄 License

MIT
