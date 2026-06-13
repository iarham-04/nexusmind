/**
 * GeminiAPI — Wrapper around the Gemini REST API.
 * Supports both standard and streaming responses.
 */
class GeminiAPI {
  constructor(apiKey = '', model = 'gemini-2.0-flash') {
    this.apiKey = apiKey;
    this.model = model;
    this.baseUrl = 'https://generativelanguage.googleapis.com/v1beta';
    this.abortController = null;
  }

  setApiKey(key) {
    this.apiKey = key.trim();
  }

  setModel(model) {
    this.model = model;
  }

  /* ---- Build request body ---- */

  _buildContents(messages, systemPrompt) {
    const contents = [];

    for (const msg of messages) {
      if (msg.role === 'system') continue; // handled separately
      contents.push({
        role: msg.role === 'assistant' ? 'model' : 'user',
        parts: [{ text: msg.content }],
      });
    }

    const body = { contents };

    if (systemPrompt) {
      body.system_instruction = { parts: [{ text: systemPrompt }] };
    }

    body.generationConfig = {
      temperature: 0.8,
      topP: 0.95,
      topK: 40,
      maxOutputTokens: 8192,
    };

    return body;
  }

  /* ---- Standard (non-streaming) response ---- */

  async generateResponse(messages, systemPrompt = '') {
    if (!this.apiKey) throw new Error('API key not set. Please add your Gemini API key in Settings.');

    const url = `${this.baseUrl}/models/${this.model}:generateContent?key=${this.apiKey}`;
    const body = this._buildContents(messages, systemPrompt);

    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });

    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err?.error?.message || `API error (${res.status})`);
    }

    const data = await res.json();
    return data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
  }

  /* ---- Streaming response (async generator) ---- */

  async *streamResponse(messages, systemPrompt = '') {
    if (!this.apiKey) throw new Error('API key not set. Please add your Gemini API key in Settings.');

    this.abortController = new AbortController();

    const url = `${this.baseUrl}/models/${this.model}:streamGenerateContent?alt=sse&key=${this.apiKey}`;
    const body = this._buildContents(messages, systemPrompt);

    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: this.abortController.signal,
    });

    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err?.error?.message || `API error (${res.status})`);
    }

    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';

    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });

        // Parse SSE lines
        const lines = buffer.split('\n');
        buffer = lines.pop() || '';

        for (const line of lines) {
          const trimmed = line.trim();
          if (!trimmed || !trimmed.startsWith('data:')) continue;

          const jsonStr = trimmed.slice(5).trim();
          if (jsonStr === '[DONE]') return;

          try {
            const parsed = JSON.parse(jsonStr);
            const text = parsed?.candidates?.[0]?.content?.parts?.[0]?.text;
            if (text) yield text;
          } catch {
            // skip malformed JSON
          }
        }
      }
    } finally {
      reader.releaseLock();
    }
  }

  /* ---- Workflow Plan Generation ---- */

  async generateWorkflowPlan(task) {
    const systemPrompt = `You are a task planning assistant. Break down the user's task into 3-6 clear, actionable steps.

Return ONLY valid JSON (no markdown, no code fences) in this exact format:
{
  "title": "Brief task title",
  "steps": [
    {
      "title": "Step title",
      "description": "Brief description of what this step does",
      "prompt": "Detailed instruction for executing this step"
    }
  ]
}

Make each step focused and self-contained. The "prompt" field should be detailed enough for an AI to execute independently, referencing results from previous steps when needed.`;

    const messages = [{ role: 'user', content: task }];
    const response = await this.generateResponse(messages, systemPrompt);

    // Parse JSON from response (handle potential code fences)
    let cleaned = response.trim();
    if (cleaned.startsWith('```')) {
      cleaned = cleaned.replace(/^```(?:json)?\n?/, '').replace(/\n?```$/, '');
    }

    try {
      return JSON.parse(cleaned);
    } catch {
      throw new Error('Failed to parse workflow plan. Please try again.');
    }
  }

  /* ---- Execute a single workflow step ---- */

  async executeWorkflowStep(step, previousResults = []) {
    let context = step.prompt;
    if (previousResults.length > 0) {
      context += '\n\nContext from previous steps:\n';
      previousResults.forEach((r, i) => {
        context += `\nStep ${i + 1} result: ${r.slice(0, 500)}\n`;
      });
    }

    const messages = [{ role: 'user', content: context }];
    return this.generateResponse(messages, 'You are a helpful AI assistant executing a specific task step. Be concise and actionable.');
  }

  /* ---- Abort ---- */

  abort() {
    if (this.abortController) {
      this.abortController.abort();
      this.abortController = null;
    }
  }
}
