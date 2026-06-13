/**
 * WorkflowEngine — Orchestrates multi-step AI workflows.
 * Generates a plan, then executes each step sequentially.
 */
class WorkflowEngine {
  constructor(api) {
    this.api = api;
    this.plan = null;
    this.results = [];
    this.status = 'idle'; // idle | planning | running | completed | error | cancelled
    this.currentStep = -1;
    this.onUpdate = null; // callback for UI updates
  }

  /**
   * Register a callback that fires on every status change.
   * @param {Function} cb – receives (engine) as argument
   */
  setUpdateCallback(cb) {
    this.onUpdate = cb;
  }

  _notify() {
    if (this.onUpdate) this.onUpdate(this);
  }

  /* ---- Plan ---- */

  async createPlan(task) {
    this.reset();
    this.status = 'planning';
    this._notify();

    try {
      this.plan = await this.api.generateWorkflowPlan(task);
      this.results = new Array(this.plan.steps.length).fill(null);
      this.status = 'idle';
      this._notify();
      return this.plan;
    } catch (err) {
      this.status = 'error';
      this._notify();
      throw err;
    }
  }

  /* ---- Execute ---- */

  async executePlan() {
    if (!this.plan) throw new Error('No plan to execute');
    this.status = 'running';
    this._notify();

    const previousResults = [];

    for (let i = 0; i < this.plan.steps.length; i++) {
      if (this.status === 'cancelled') break;

      this.currentStep = i;
      this._notify();

      try {
        const result = await this.api.executeWorkflowStep(this.plan.steps[i], previousResults);
        this.results[i] = result;
        previousResults.push(result);
        this._notify();
      } catch (err) {
        this.results[i] = `Error: ${err.message}`;
        this.status = 'error';
        this._notify();
        throw err;
      }
    }

    if (this.status !== 'cancelled') {
      this.status = 'completed';
      this._notify();
    }

    return this.results;
  }

  /* ---- Helpers ---- */

  cancel() {
    this.status = 'cancelled';
    this.api.abort();
    this._notify();
  }

  reset() {
    this.plan = null;
    this.results = [];
    this.status = 'idle';
    this.currentStep = -1;
  }

  getProgress() {
    if (!this.plan) return 0;
    const completed = this.results.filter(r => r !== null).length;
    return Math.round((completed / this.plan.steps.length) * 100);
  }

  getStepStatus(index) {
    if (this.results[index] !== null) {
      return this.results[index].startsWith('Error:') ? 'error' : 'completed';
    }
    if (this.status === 'running' && this.currentStep === index) return 'running';
    return 'pending';
  }

  /**
   * Produce a markdown summary of the workflow results.
   */
  getSummary() {
    if (!this.plan) return '';

    let md = `## Workflow: ${this.plan.title}\n\n`;

    this.plan.steps.forEach((step, i) => {
      const status = this.getStepStatus(i);
      const icon = status === 'completed' ? '✅' : status === 'error' ? '❌' : status === 'running' ? '⏳' : '⬜';
      md += `### ${icon} Step ${i + 1}: ${step.title}\n`;
      md += `${step.description}\n\n`;
      if (this.results[i]) {
        md += `**Result:**\n${this.results[i]}\n\n`;
      }
      md += `---\n\n`;
    });

    return md;
  }
}
