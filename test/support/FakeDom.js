/**
 * Just enough of a browser document for the cutscene classes to build and update their
 * elements under Node. Elements record what was done to them so tests can look at it.
 * `<audio>` elements behave like media: `media` lists the files that exist and their
 * lengths in seconds, any other file raises an `error` event.
 */
export class FakeElement extends EventTarget {
  constructor(tag = 'div', world = null) {
    super();
    this.tagName = tag;
    this.world = world;
    this.children = [];
    this.parent = null;
    this.style = {};
    this.dataset = {};
    this.attributes = {};
    this.classes = new Set();
    this.classList = {
      add: (...names) => names.forEach(name => this.classes.add(name)),
      remove: (...names) => names.forEach(name => this.classes.delete(name)),
      toggle: (name, on) => {
        if (on ?? !this.classes.has(name)) this.classes.add(name);
        else this.classes.delete(name);
      },
      contains: name => this.classes.has(name),
    };
    this.textContent = '';
    this.hidden = false;
    this.clientWidth = 1000;
    this.scrollWidth = 3000;
  }

  get parentElement() {
    return this.parent;
  }

  set className(value) {
    this.classes = new Set(value.split(/\s+/).filter(Boolean));
  }

  get className() {
    return [...this.classes].join(' ');
  }

  append(...nodes) {
    for (const node of nodes) {
      node.remove(); // like the real DOM, appending moves a node
      node.parent = this;
      this.children.push(node);
    }
  }

  remove() {
    if (this.parent) this.parent.children = this.parent.children.filter(child => child !== this);
    this.parent = null;
  }

  setAttribute(name, value) {
    this.attributes[name] = value;
  }

  /** Every descendant (and this element) whose class list has `name`. */
  findAll(name) {
    return [this, ...this.children.flatMap(child => child.findAll?.(name) ?? [])].filter(el => el.classes?.has(name));
  }

  /** Text of this element and everything inside it. */
  get allText() {
    return this.textContent + this.children.map(child => child.allText ?? '').join('');
  }
}

export class FakeAudio extends FakeElement {
  constructor(world) {
    super('audio', world);
    this.paused = true;
    this.volume = 1;
    this.currentTime = 0;
    this.duration = NaN;
    this.loop = false;
    this.plays = [];
    this.pauses = 0;
    this.loaded = null;
  }

  set src(file) {
    this.loaded = file;
    queueMicrotask(() => {
      const seconds = this.world.media[file];
      if (seconds === undefined) return this.dispatchEvent(new Event('error'));
      this.duration = seconds;
      this.dispatchEvent(new Event('loadedmetadata'));
    });
  }

  get src() {
    return this.loaded;
  }

  play() {
    if (this.world.refuse) return Promise.reject(Object.assign(new Error('blocked'), { name: 'NotAllowedError' }));
    this.paused = false;
    this.plays.push({ at: this.currentTime, volume: this.volume, file: this.loaded });
    return Promise.resolve();
  }

  pause() {
    this.paused = true;
    this.pauses++;
  }

  removeAttribute() {}
  load() {}
}

/**
 * Installs `document` and `requestAnimationFrame` globals. Returns `{ media, audios, refuse, advance, uninstall }`:
 * set `media[file] = seconds` for files that load, `refuse = true` to make `play()` fail like a browser
 * before the first click; `audios` lists the audio elements created.
 */
export function installFakeDom() {
  const world = { media: {}, refuse: false, audios: [] };
  globalThis.document = {
    createElement: tag => {
      if (tag === 'audio') {
        const audio = new FakeAudio(world);
        world.audios.push(audio);
        return audio;
      }
      return new FakeElement(tag, world);
    },
    createElementNS: (_ns, tag) => new FakeElement(tag, world),
  };
  const frames = [];
  let clock = 0;
  let lastId = 0;
  globalThis.requestAnimationFrame = callback => {
    frames.push({ id: ++lastId, callback });
    return lastId;
  };
  const cancelled = new Set();
  globalThis.cancelAnimationFrame = id => cancelled.add(id);
  /** Runs the queued animation frames after `seconds` more seconds, in steps of 50 ms. */
  world.advance = seconds => {
    for (let left = seconds; left > 1e-9; left -= 0.05) {
      clock += Math.min(0.05, left) * 1000;
      const due = frames.splice(0);
      for (const { id, callback } of due) {
        if (!cancelled.has(id)) callback(clock);
      }
    }
  };
  world.uninstall = () => {
    delete globalThis.document;
    delete globalThis.requestAnimationFrame;
    delete globalThis.cancelAnimationFrame;
  };
  return world;
}
