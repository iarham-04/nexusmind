/**
 * NexusMindApp — Main application controller.
 * Wires together MemoryManager, GeminiAPI, and WorkflowEngine,
 * and manages the entire UI.
 */
class NexusMindApp {
  constructor() {
    this.memory = new MemoryManager();
    this.api = new GeminiAPI(this.memory.getApiKey(), this.memory.getModel());
    this.workflow = new WorkflowEngine(this.api);
    this.activeConvId = null;
    this.isStreaming = false;
    this.workflowMode = false;

    this.workflow.setUpdateCallback(() => this.renderWorkflowPanel());

    this._cacheDom();
    this._bindEvents();
    this._init();
  }

  /* ===== DOM Cache ===== */
  _cacheDom() {
    this.dom = {
      sidebar: document.getElementById('sidebar'),
      convList: document.getElementById('conversations-list'),
      messagesContainer: document.getElementById('messages-container'),
      chatTitle: document.getElementById('chat-title'),
      textarea: document.getElementById('message-input'),
      sendBtn: document.getElementById('btn-send'),
      newChatBtn: document.getElementById('btn-new-chat'),
      settingsBtn: document.getElementById('btn-settings'),
      clearBtn: document.getElementById('btn-clear'),
      mobileMenuBtn: document.getElementById('btn-mobile-menu'),
      modalOverlay: document.getElementById('modal-overlay'),
      modalApiKey: document.getElementById('modal-api-key'),
      modalModel: document.getElementById('modal-model'),
      modalSaveBtn: document.getElementById('modal-save'),
      modalCancelBtn: document.getElementById('modal-cancel'),
      workflowToggle: document.getElementById('workflow-toggle'),
      workflowPanel: document.getElementById('workflow-panel'),
      workflowSteps: document.getElementById('workflow-steps'),
      workflowProgress: document.getElementById('workflow-progress-fill'),
      workflowProgressText: document.getElementById('workflow-progress-text'),
      workflowBadge: document.getElementById('workflow-badge'),
      apiKeyBanner: document.getElementById('api-key-banner'),
      apiKeyBannerBtn: document.getElementById('api-key-banner-btn'),
      toast: document.getElementById('toast'),
    };
  }

  /* ===== Event Bindings ===== */
  _bindEvents() {
    // Send message
    this.dom.sendBtn.addEventListener('click', () => this._handleSend());
    this.dom.textarea.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        this._handleSend();
      }
    });

    // Auto-resize textarea
    this.dom.textarea.addEventListener('input', () => {
      this.dom.textarea.style.height = 'auto';
      this.dom.textarea.style.height = Math.min(this.dom.textarea.scrollHeight, 150) + 'px';
    });

    // Sidebar buttons
    this.dom.newChatBtn.addEventListener('click', () => this.startNewChat());
    this.dom.clearBtn.addEventListener('click', () => this.clearConversation());

    // Settings
    this.dom.settingsBtn.addEventListener('click', () => this.openSettings());
    this.dom.modalSaveBtn.addEventListener('click', () => this.saveSettings());
    this.dom.modalCancelBtn.addEventListener('click', () => this.closeSettings());
    this.dom.modalOverlay.addEventListener('click', (e) => {
      if (e.target === this.dom.modalOverlay) this.closeSettings();
    });
    this.dom.apiKeyBannerBtn?.addEventListener('click', () => this.openSettings());

    // Mobile menu
    this.dom.mobileMenuBtn.addEventListener('click', () => {
      this.dom.sidebar.classList.toggle('open');
    });

    // Workflow toggle
    this.dom.workflowToggle.addEventListener('click', () => this.toggleWorkflowMode());

    // Close sidebar on mobile when clicking main area
    document.querySelector('.main-area').addEventListener('click', () => {
      this.dom.sidebar.classList.remove('open');
    });
  }

  /* ===== Init ===== */
  _init() {
    // Check API key
    if (!this.memory.getApiKey()) {
      this.dom.apiKeyBanner.classList.add('visible');
    }

    // Load model into settings
    this.dom.modalApiKey.value = this.memory.getApiKey();
    this.dom.modalModel.value = this.memory.getModel();

    // Render sidebar
    this.renderSidebar();

    // Show welcome or load last conversation
    const convs = this.memory.getAllConversations();
    if (convs.length > 0) {
      this.switchConversation(convs[0].id);
    } else {
      this.showWelcome();
    }
  }

  /* ===== Chat Operations ===== */

  startNewChat() {
    const id = this.memory.createConversation();
    this.switchConversation(id);
    this.renderSidebar();
    this.dom.textarea.focus();
    this.dom.sidebar.classList.remove('open');
  }

  switchConversation(id) {
    this.activeConvId = id;
    const conv = this.memory.getConversation(id);
    if (!conv) return;

    this.dom.chatTitle.textContent = conv.title;
    this.renderMessages();
    this.renderSidebar();
  }

  deleteConversation(id) {
    this.memory.deleteConversation(id);
    if (this.activeConvId === id) {
      const convs = this.memory.getAllConversations();
      if (convs.length > 0) {
        this.switchConversation(convs[0].id);
      } else {
        this.activeConvId = null;
        this.showWelcome();
      }
    }
    this.renderSidebar();
  }

  clearConversation() {
    if (!this.activeConvId) return;
    const conv = this.memory.getConversation(this.activeConvId);
    if (conv) {
      conv.messages = [];
      conv.title = 'New Chat';
      this.memory._save();
      this.dom.chatTitle.textContent = 'New Chat';
      this.renderMessages();
      this.renderSidebar();
    }
  }

  /* ===== Send Message ===== */

  async _handleSend() {
    const text = this.dom.textarea.value.trim();
    if (!text || this.isStreaming) return;

    if (!this.memory.getApiKey()) {
      this.showToast('Please set your Gemini API key first.', 'error');
      this.openSettings();
      return;
    }

    // Ensure we have an active conversation
    if (!this.activeConvId) {
      this.startNewChat();
    }

    // Clear input
    this.dom.textarea.value = '';
    this.dom.textarea.style.height = 'auto';

    if (this.workflowMode) {
      await this._handleWorkflowSend(text);
    } else {
      await this._handleChatSend(text);
    }
  }

  async _handleChatSend(text) {
    // Add user message
    this.memory.addMessage(this.activeConvId, 'user', text);
    this.renderMessages();
    this.renderSidebar();
    this.scrollToBottom();

    // Show typing indicator
    this.showTypingIndicator();
    this.isStreaming = true;
    this.dom.sendBtn.disabled = true;

    try {
      // Add empty assistant message for streaming
      this.memory.addMessage(this.activeConvId, 'assistant', '');

      const messages = this.memory.getMessages(this.activeConvId)
        .filter(m => m.role !== 'system')
        .slice(0, -1); // exclude the empty assistant message

      const systemPrompt = 'You are NexusMind, a helpful, friendly, and knowledgeable AI assistant. You provide clear, well-structured responses using markdown formatting when appropriate. You are concise but thorough.';

      let fullResponse = '';

      for await (const chunk of this.api.streamResponse(messages, systemPrompt)) {
        fullResponse += chunk;
        this.memory.updateLastAssistantMessage(this.activeConvId, fullResponse);
        this.hideTypingIndicator();
        this.renderMessages(true); // streaming = true
        this.scrollToBottom();
      }

      // Final render without streaming cursor
      this.renderMessages(false);
      this.scrollToBottom();
    } catch (err) {
      this.hideTypingIndicator();
      // Remove the empty assistant message
      const conv = this.memory.getConversation(this.activeConvId);
      if (conv && conv.messages.length > 0 && conv.messages[conv.messages.length - 1].role === 'assistant' && !conv.messages[conv.messages.length - 1].content) {
        conv.messages.pop();
        this.memory._save();
      }
      this.showToast(err.message, 'error');
      this.renderMessages();
    } finally {
      this.isStreaming = false;
      this.dom.sendBtn.disabled = false;
    }
  }

  async _handleWorkflowSend(task) {
    // Add user message
    this.memory.addMessage(this.activeConvId, 'user', `🔄 **Workflow Task:** ${task}`);
    this.renderMessages();
    this.renderSidebar();
    this.scrollToBottom();

    // Show workflow panel
    this.dom.workflowPanel.classList.add('visible');

    try {
      // Phase 1: Generate plan
      this.showTypingIndicator();
      const plan = await this.workflow.createPlan(task);
      this.hideTypingIndicator();
      this.renderWorkflowPanel();

      // Add plan message
      let planMsg = `📋 **Workflow Plan: ${plan.title}**\n\n`;
      plan.steps.forEach((step, i) => {
        planMsg += `${i + 1}. **${step.title}** — ${step.description}\n`;
      });
      planMsg += `\n*Executing ${plan.steps.length} steps...*`;
      this.memory.addMessage(this.activeConvId, 'assistant', planMsg);
      this.renderMessages();
      this.scrollToBottom();

      // Phase 2: Execute plan
      await this.workflow.executePlan();

      // Phase 3: Add summary
      const summary = this.workflow.getSummary();
      this.memory.addMessage(this.activeConvId, 'assistant', summary);
      this.renderMessages();
      this.scrollToBottom();

    } catch (err) {
      this.hideTypingIndicator();
      this.showToast(err.message, 'error');
    }
  }

  /* ===== Rendering ===== */

  renderSidebar() {
    const convs = this.memory.getAllConversations();
    this.dom.convList.innerHTML = '';

    convs.forEach(conv => {
      const el = document.createElement('div');
      el.className = `conv-item${conv.id === this.activeConvId ? ' active' : ''}`;
      el.innerHTML = `
        <span class="conv-icon">💬</span>
        <div class="conv-info">
          <div class="conv-title">${this._escapeHtml(conv.title)}</div>
          <div class="conv-date">${this._formatDate(conv.updatedAt)}</div>
        </div>
        <button class="conv-delete" title="Delete conversation">✕</button>
      `;

      el.addEventListener('click', (e) => {
        if (!e.target.classList.contains('conv-delete')) {
          this.switchConversation(conv.id);
          this.dom.sidebar.classList.remove('open');
        }
      });

      el.querySelector('.conv-delete').addEventListener('click', (e) => {
        e.stopPropagation();
        this.deleteConversation(conv.id);
      });

      this.dom.convList.appendChild(el);
    });
  }

  renderMessages(streaming = false) {
    if (!this.activeConvId) return;

    const messages = this.memory.getMessages(this.activeConvId);
    this.dom.messagesContainer.innerHTML = '';

    if (messages.length === 0) {
      this.showWelcome();
      return;
    }

    messages.forEach((msg, index) => {
      const isLast = index === messages.length - 1;
      const el = document.createElement('div');
      el.className = `message ${msg.role}`;

      const avatarContent = msg.role === 'user' ? '👤' : '✦';
      const contentHtml = this._renderMarkdown(msg.content);

      el.innerHTML = `
        <div class="message-avatar">${avatarContent}</div>
        <div class="message-content${streaming && isLast && msg.role === 'assistant' ? ' streaming-cursor' : ''}">
          ${contentHtml}
        </div>
      `;

      this.dom.messagesContainer.appendChild(el);
    });

    // Add copy buttons to code blocks
    this._addCopyButtons();
  }

  showWelcome() {
    this.dom.messagesContainer.innerHTML = `
      <div class="welcome-screen">
        <div class="welcome-icon">✦</div>
        <h2>Welcome to NexusMind</h2>
        <p>Your intelligent AI assistant with memory, streaming responses, and multi-step workflow capabilities.</p>

        <div class="welcome-features">
          <div class="feature-card">
            <div class="feature-icon">💬</div>
            <h3>Smart Chat</h3>
            <p>Natural conversation with streaming responses and markdown support.</p>
          </div>
          <div class="feature-card">
            <div class="feature-icon">🧠</div>
            <h3>Memory</h3>
            <p>Conversations are saved and remembered across sessions.</p>
          </div>
          <div class="feature-card">
            <div class="feature-icon">🔄</div>
            <h3>Workflows</h3>
            <p>Break down complex tasks into automated multi-step plans.</p>
          </div>
        </div>

        <div class="welcome-suggestions">
          <button class="suggestion-chip" data-prompt="Explain how transformers work in machine learning">🤖 How do transformers work?</button>
          <button class="suggestion-chip" data-prompt="Write a Python function to find the shortest path in a graph using Dijkstra's algorithm">💻 Dijkstra's algorithm</button>
          <button class="suggestion-chip" data-prompt="Compare the pros and cons of microservices vs monolithic architecture">🏗️ Microservices vs Monolith</button>
          <button class="suggestion-chip" data-prompt="Help me plan a weekend trip to Tokyo, including must-see places and food">✈️ Plan a Tokyo trip</button>
        </div>
      </div>
    `;

    // Bind suggestion chips
    this.dom.messagesContainer.querySelectorAll('.suggestion-chip').forEach(chip => {
      chip.addEventListener('click', () => {
        const prompt = chip.getAttribute('data-prompt');
        this.dom.textarea.value = prompt;
        this._handleSend();
      });
    });
  }

  /* ===== Workflow Panel ===== */

  renderWorkflowPanel() {
    const engine = this.workflow;

    if (!engine.plan) {
      this.dom.workflowSteps.innerHTML = '<p style="color:var(--text-tertiary);font-size:13px;text-align:center;padding:20px;">Generating plan…</p>';
      this.dom.workflowProgress.style.width = '0%';
      this.dom.workflowProgressText.textContent = 'Planning…';
      return;
    }

    const progress = engine.getProgress();
    this.dom.workflowProgress.style.width = progress + '%';
    this.dom.workflowProgressText.textContent = `${progress}% — ${engine.status === 'completed' ? 'Complete!' : engine.status === 'running' ? 'Running…' : engine.status}`;

    this.dom.workflowSteps.innerHTML = '';
    engine.plan.steps.forEach((step, i) => {
      const status = engine.getStepStatus(i);
      const el = document.createElement('div');
      el.className = `workflow-step ${status}`;

      const icon = status === 'completed' ? '✓' : status === 'error' ? '!' : status === 'running' ? '⟳' : (i + 1);

      el.innerHTML = `
        <div class="step-indicator">${icon}</div>
        <div class="step-content">
          <div class="step-title">${this._escapeHtml(step.title)}</div>
          <div class="step-desc">${this._escapeHtml(step.description)}</div>
          ${engine.results[i] ? `<div class="step-result">${this._escapeHtml(engine.results[i]).slice(0, 200)}${engine.results[i].length > 200 ? '…' : ''}</div>` : ''}
        </div>
      `;

      this.dom.workflowSteps.appendChild(el);
    });
  }

  toggleWorkflowMode() {
    this.workflowMode = !this.workflowMode;
    this.dom.workflowToggle.classList.toggle('active', this.workflowMode);
    this.dom.workflowBadge.classList.toggle('visible', this.workflowMode);

    if (this.workflowMode) {
      this.dom.textarea.placeholder = 'Describe a complex task to break into steps…';
    } else {
      this.dom.textarea.placeholder = 'Message NexusMind…';
      this.dom.workflowPanel.classList.remove('visible');
      this.workflow.reset();
    }
  }

  /* ===== Settings Modal ===== */

  openSettings() {
    this.dom.modalApiKey.value = this.memory.getApiKey();
    this.dom.modalModel.value = this.memory.getModel();
    this.dom.modalOverlay.classList.add('visible');
  }

  closeSettings() {
    this.dom.modalOverlay.classList.remove('visible');
  }

  saveSettings() {
    const key = this.dom.modalApiKey.value.trim();
    const model = this.dom.modalModel.value;

    this.memory.setApiKey(key);
    this.memory.setModel(model);
    this.api.setApiKey(key);
    this.api.setModel(model);

    if (key) {
      this.dom.apiKeyBanner.classList.remove('visible');
    } else {
      this.dom.apiKeyBanner.classList.add('visible');
    }

    this.closeSettings();
    this.showToast('Settings saved!', 'success');
  }

  /* ===== Typing Indicator ===== */

  showTypingIndicator() {
    this.hideTypingIndicator();
    const el = document.createElement('div');
    el.className = 'typing-indicator';
    el.id = 'typing-indicator';
    el.innerHTML = `
      <div class="message-avatar">✦</div>
      <div class="typing-dots"><span></span><span></span><span></span></div>
    `;
    this.dom.messagesContainer.appendChild(el);
    this.scrollToBottom();
  }

  hideTypingIndicator() {
    const el = document.getElementById('typing-indicator');
    if (el) el.remove();
  }

  /* ===== Utilities ===== */

  scrollToBottom() {
    requestAnimationFrame(() => {
      this.dom.messagesContainer.scrollTop = this.dom.messagesContainer.scrollHeight;
    });
  }

  _renderMarkdown(text) {
    if (!text) return '';
    // Use marked.js if available, otherwise basic rendering
    if (typeof marked !== 'undefined') {
      return marked.parse(text);
    }
    return this._basicMarkdown(text);
  }

  _basicMarkdown(text) {
    // Very basic fallback markdown renderer
    return text
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/```(\w*)\n([\s\S]*?)```/g, '<pre><code class="language-$1">$2</code></pre>')
      .replace(/`([^`]+)`/g, '<code>$1</code>')
      .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
      .replace(/\*(.+?)\*/g, '<em>$1</em>')
      .replace(/\n/g, '<br>');
  }

  _addCopyButtons() {
    this.dom.messagesContainer.querySelectorAll('pre').forEach(pre => {
      if (pre.querySelector('.code-header')) return; // already has one
      const code = pre.querySelector('code');
      if (!code) return;

      const lang = (code.className.match(/language-(\w+)/) || [])[1] || '';

      const header = document.createElement('div');
      header.className = 'code-header';
      header.innerHTML = `
        <span>${lang || 'code'}</span>
        <button class="btn-copy-code">📋 Copy</button>
      `;

      header.querySelector('.btn-copy-code').addEventListener('click', () => {
        navigator.clipboard.writeText(code.textContent).then(() => {
          header.querySelector('.btn-copy-code').textContent = '✓ Copied!';
          setTimeout(() => {
            header.querySelector('.btn-copy-code').innerHTML = '📋 Copy';
          }, 2000);
        });
      });

      pre.insertBefore(header, pre.firstChild);

      // Apply syntax highlighting if available
      if (typeof hljs !== 'undefined' && !code.dataset.highlighted) {
        hljs.highlightElement(code);
        code.dataset.highlighted = 'true';
      }
    });
  }

  _escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
  }

  _formatDate(timestamp) {
    const d = new Date(timestamp);
    const now = new Date();
    const diffMs = now - d;
    const diffMins = Math.floor(diffMs / 60000);
    const diffHrs = Math.floor(diffMs / 3600000);
    const diffDays = Math.floor(diffMs / 86400000);

    if (diffMins < 1) return 'Just now';
    if (diffMins < 60) return `${diffMins}m ago`;
    if (diffHrs < 24) return `${diffHrs}h ago`;
    if (diffDays < 7) return `${diffDays}d ago`;
    return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  }

  showToast(message, type = 'info') {
    this.dom.toast.textContent = message;
    this.dom.toast.className = `toast ${type} visible`;
    setTimeout(() => {
      this.dom.toast.classList.remove('visible');
    }, 3000);
  }
}

/* ===== Bootstrap ===== */
document.addEventListener('DOMContentLoaded', () => {
  window.app = new NexusMindApp();
});
