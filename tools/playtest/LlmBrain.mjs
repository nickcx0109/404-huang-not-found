import { Brain } from './Brain.mjs';

export class LlmBrain extends Brain {
  constructor({ apiKey = process.env.OPENAI_API_KEY, model = 'gpt-4o-mini', request = fetch } = {}) {
    super();
    if (!apiKey) throw new Error('LlmBrain requires the OPENAI_API_KEY environment variable');
    this.apiKey = apiKey;
    this.model = model;
    this.request = request;
  }

  async decide(state) {
    const response = await this.request('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + this.apiKey, 'Content-Type': 'application/json' },
      signal: AbortSignal.timeout(8000),
      body: JSON.stringify({
        model: this.model,
        response_format: { type: 'json_object' },
        messages: [
          { role: 'system', content: 'Play a fictional zombie game. Return one JSON object with optional ' +
            'yaw and pitch in radians (yaw 0 faces -Z, pitch up is positive), slot (zero-based), and ' +
            'boolean forward, back, left, right, fire, reload, interact. Survive and explore the map.' },
          { role: 'user', content: JSON.stringify(state) },
        ],
      }),
    });
    if (!response.ok) throw new Error('Playtest model returned HTTP ' + response.status);
    const payload = await response.json();
    const action = JSON.parse(payload.choices[0].message.content);
    const result = {};
    for (const key of ['yaw', 'pitch']) {
      if (Number.isFinite(action?.[key])) result[key] = action[key];
    }
    if (Number.isInteger(action?.slot) && action.slot >= 0 && action.slot < state.inventory.length) {
      result.slot = action.slot;
    }
    for (const key of ['forward', 'back', 'left', 'right', 'fire', 'reload', 'interact']) {
      result[key] = action?.[key] === true;
    }
    return result;
  }
}
