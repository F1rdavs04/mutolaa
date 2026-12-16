import { index, integer, primaryKey, sqliteTable, text } from "drizzle-orm/sqlite-core";

export const learners = sqliteTable("learners", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  deviceHash: text("device_hash").notNull().unique(),
  firstName: text("first_name").notNull(),
  lastName: text("last_name").notNull(),
  searchName: text("search_name").notNull(),
  createdAt: integer("created_at").notNull(),
  revision: integer("revision").notNull().default(1),
});

export const writingEntries = sqliteTable("writing_entries", {
  learnerId: integer("learner_id").notNull().references(() => learners.id),
  id: text("id").notNull(),
  task: integer("task").notNull(),
  title: text("title").notNull(),
  prompt: text("prompt").notNull(),
  body: text("body").notNull(),
  words: integer("words").notNull(),
  edition: integer("edition").notNull().default(1),
  notes: text("notes").notNull().default(""),
  marks: text("marks").notNull().default("[]"),
  imageId: text("image_id").notNull().default(""),
  updatedAt: integer("updated_at").notNull(),
  revision: integer("revision").notNull().default(1),
}, table => [
  primaryKey({ columns: [table.learnerId, table.id] }),
  index("writing_entries_by_task").on(table.learnerId, table.task, table.updatedAt, table.id),
]);

export const writingEditions = sqliteTable("writing_editions", {
  learnerId: integer("learner_id").notNull().references(() => learners.id),
  id: text("id").notNull(),
  edition: integer("edition").notNull(),
  task: integer("task").notNull(),
  title: text("title").notNull(),
  prompt: text("prompt").notNull(),
  body: text("body").notNull(),
  words: integer("words").notNull(),
  notes: text("notes").notNull(),
  marks: text("marks").notNull(),
  imageId: text("image_id").notNull(),
  updatedAt: integer("updated_at").notNull(),
  revision: integer("revision").notNull(),
}, table => [primaryKey({ columns: [table.learnerId, table.id, table.edition] })]);

export const studyRecords = sqliteTable("study_records", {
  learnerId: integer("learner_id").notNull().references(() => learners.id),
  collection: text("collection").notNull(),
  key: text("resource_key").notNull(),
  value: text("value"),
  revision: integer("revision").notNull(),
}, table => [primaryKey({ columns: [table.learnerId, table.collection, table.key] })]);

export const speakingRecordings = sqliteTable("speaking_recordings", {
  learnerId: integer("learner_id").notNull().references(() => learners.id),
  question: text("question").notNull(),
  clipId: text("clip_id").notNull(),
  edition: integer("edition").notNull(),
  replaces: text("replaces").notNull().default(""),
  durationMs: integer("duration_ms").notNull(),
  createdAt: integer("created_at").notNull(),
  active: integer("active").notNull().default(1),
}, table => [
  primaryKey({ columns: [table.learnerId, table.question, table.clipId] }),
  index("speaking_by_question").on(table.learnerId, table.active, table.question, table.edition),
]);
