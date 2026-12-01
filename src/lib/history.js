export class History {
  /**
   * @param {string} initial
   */
  constructor(initial) {
    this.entries = [initial];
    this.index = 0;
  }

  get current() {
    return this.entries[this.index];
  }

  /**
   * @param {string} value
   */
  push(value) {
    if (value === this.current) return;
    this.entries = this.entries.slice(0, this.index + 1);
    this.entries.push(value);
    this.index = this.entries.length - 1;
  }

  /**
   * @returns {string}
   */
  undo() {
    if (this.index > 0) this.index -= 1;
    return this.current;
  }

  /**
   * @returns {string}
   */
  redo() {
    if (this.index < this.entries.length - 1) this.index += 1;
    return this.current;
  }
}
