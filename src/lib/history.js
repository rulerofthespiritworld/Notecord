export class History {
  constructor(initial) {
    this.entries = [initial];
    this.index = 0;
  }

  get current() {
    return this.entries[this.index];
  }

  push(value) {
    if (value === this.current) return;
    this.entries = this.entries.slice(0, this.index + 1);
    this.entries.push(value);
    this.index = this.entries.length - 1;
  }

  undo() {
    if (this.index > 0) this.index -= 1;
    return this.current;
  }

  redo() {
    if (this.index < this.entries.length - 1) this.index += 1;
    return this.current;
  }
}
