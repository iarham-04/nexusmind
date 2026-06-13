/**
 * MemoryManager — Handles conversation persistence and API key storage.
 * All data is stored in localStorage.
 */
class MemoryManager {
  constructor() {
    this.STORAGE_KEY = 'nexusmind_conversations';
    this.API_KEY_KEY = 'nexusmind_api_key';
    this.MODEL_KEY = 'nexusmind_model';
    this.conversations = this._load();
  }

  /* ---- Private helpers ---- */

  _load() {
    try {
      const raw = localStorage.getItem(this.STORAGE_KEY);
      return raw ? JSON.parse(raw) : {};
    } catch {
      return {};
    }
  }

  _save() {
    localStorage.setItem(this.STORAGE_KEY, JSON.stringify(this.conversations));
  }

  _generateId() {
    return 'conv_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 8);
  }

  /* ---- Conversation CRUD ---- */

  /**
   * Create a new conversation and return its id.
   */
  createConversation(title = 'New Chat') {
    const id = this._generateId();
    this.conversations[id] = {
      id,
      title,
      messages: [],
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };
    this._save();
    return id;
  }

  getConversation(id) {
    return this.conversations[id] || null;
  }

  /**
   * Return conversations sorted newest-first.
   */
  getAllConversations() {
    return Object.values(this.conversations).sort((a, b) => b.updatedAt - a.updatedAt);
  }

  deleteConversation(id) {
    delete this.conversations[id];
    this._save();
  }

  clearAllConversations() {
    this.conversations = {};
    this._save();
  }

  /* ---- Messages ---- */

  /**
   * Append a message to the conversation.
   * @param {string} convId
   * @param {'user'|'assistant'|'system'} role
   * @param {string} content
   */
  addMessage(convId, role, content) {
    const conv = this.conversations[convId];
    if (!conv) return;
    conv.messages.push({ role, content, timestamp: Date.now() });
    conv.updatedAt = Date.now();

    // Auto-title from first user message
    if (conv.title === 'New Chat' && role === 'user') {
      conv.title = this._generateTitle(content);
    }
    this._save();
  }

  /**
   * Update the content of the last assistant message (for streaming).
   */
  updateLastAssistantMessage(convId, content) {
    const conv = this.conversations[convId];
    if (!conv) return;
    for (let i = conv.messages.length - 1; i >= 0; i--) {
      if (conv.messages[i].role === 'assistant') {
        conv.messages[i].content = content;
        break;
      }
    }
    conv.updatedAt = Date.now();
    this._save();
  }

  getMessages(convId) {
    const conv = this.conversations[convId];
    return conv ? conv.messages : [];
  }

  /* ---- Title generation ---- */

  _generateTitle(text) {
    // Take the first ~50 characters, clean up
    const clean = text.replace(/\n/g, ' ').trim();
    if (clean.length <= 45) return clean;
    return clean.slice(0, 42) + '…';
  }

  /* ---- API Key ---- */

  getApiKey() {
    return localStorage.getItem(this.API_KEY_KEY) || '';
  }

  setApiKey(key) {
    localStorage.setItem(this.API_KEY_KEY, key.trim());
  }

  removeApiKey() {
    localStorage.removeItem(this.API_KEY_KEY);
  }

  /* ---- Model Preference ---- */

  getModel() {
    return localStorage.getItem(this.MODEL_KEY) || 'gemini-2.0-flash';
  }

  setModel(model) {
    localStorage.setItem(this.MODEL_KEY, model);
  }
}
