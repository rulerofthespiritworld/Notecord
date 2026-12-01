import { Schema } from "effect";

/**
 * @typedef {Object} Author
 * @property {string} name
 * @property {string} gradient
 */

/**
 * @typedef {Object} Note
 * @property {number} id
 * @property {string} content
 * @property {string} body
 * @property {string[]} tags
 * @property {string} html
 * @property {string} createdAt
 * @property {Author} author
 */

/**
 * @typedef {Object} Notebook
 * @property {Author} author
 * @property {Note[]} notes
 */

export const AuthorSchema = Schema.Struct({
  name: Schema.String,
  gradient: Schema.String,
});

export const NoteSchema = Schema.Struct({
  id: Schema.Number,
  content: Schema.String,
  body: Schema.String,
  tags: Schema.Array(Schema.String),
  html: Schema.String,
  createdAt: Schema.String,
  author: AuthorSchema,
});

export const NotebookSchema = Schema.Struct({
  author: AuthorSchema,
  notes: Schema.Array(NoteSchema),
});
