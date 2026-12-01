import { Schema } from "effect";

/**
 * @typedef {Object} Author
 * @property {string} name
 * @property {string} gradient
 */

/**
 * @typedef {Object} Topic
 * @property {string} id
 * @property {string} name
 * @property {string} stamp
 * @property {string} createdAt
 */

/**
 * @typedef {Object} Note
 * @property {string} id
 * @property {string} topic
 * @property {string} file
 * @property {string} content
 * @property {string} body
 * @property {string[]} tags
 * @property {string[]} links
 * @property {boolean} pinned
 * @property {string} html
 * @property {string} createdAt
 * @property {Author} author
 */

/**
 * @typedef {Object} Settings
 * @property {string} location
 * @property {string} folder
 * @property {string} dateFormat
 * @property {string} root
 */

export const AuthorSchema = Schema.Struct({
  name: Schema.String,
  gradient: Schema.String,
});

export const TopicSchema = Schema.Struct({
  id: Schema.String,
  name: Schema.String,
  stamp: Schema.String,
  createdAt: Schema.String,
});

export const NoteSchema = Schema.Struct({
  id: Schema.String,
  topic: Schema.String,
  file: Schema.String,
  content: Schema.String,
  body: Schema.String,
  tags: Schema.Array(Schema.String),
  links: Schema.Array(Schema.String),
  pinned: Schema.Boolean,
  html: Schema.String,
  createdAt: Schema.String,
  author: AuthorSchema,
});

export const SettingsSchema = Schema.Struct({
  location: Schema.String,
  folder: Schema.String,
  dateFormat: Schema.String,
  root: Schema.String,
});

export const NotebookSchema = Schema.Struct({
  author: AuthorSchema,
  settings: SettingsSchema,
  topics: Schema.Array(TopicSchema),
  notes: Schema.Array(NoteSchema),
});
