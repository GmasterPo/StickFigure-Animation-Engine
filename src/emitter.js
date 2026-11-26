// SPDX-License-Identifier: MIT
// Minimal event emitter shared by the mixer, state machine and sprite player.

export class Emitter {
  constructor() {
    this._listeners = new Map();
  }

  on(name, fn) {
    if (!this._listeners.has(name)) this._listeners.set(name, new Set());
    this._listeners.get(name).add(fn);
    return () => this.off(name, fn);
  }

  once(name, fn) {
    const off = this.on(name, (payload) => {
      off();
      fn(payload);
    });
    return off;
  }

  off(name, fn) {
    const set = this._listeners.get(name);
    if (set) {
      set.delete(fn);
      if (!set.size) this._listeners.delete(name);
    }
  }

  emit(name, payload) {
    const set = this._listeners.get(name);
    if (set) for (const fn of [...set]) fn(payload);
    const any = this._listeners.get('*');
    if (any) for (const fn of [...any]) fn({ type: name, payload });
    return this;
  }

  removeAllListeners(name) {
    if (name) this._listeners.delete(name);
    else this._listeners.clear();
    return this;
  }
}
