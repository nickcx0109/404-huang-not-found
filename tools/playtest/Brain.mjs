/** Strategy contract: return an action, synchronously or asynchronously, from a plain state. */
export class Brain {
  decide(_state) {
    throw new Error('Implement Brain.decide(state)');
  }
}
