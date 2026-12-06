import { pgTable, text, uuid, integer, boolean, timestamp, jsonb, uniqueIndex } from "drizzle-orm/pg-core";

const time = (name: string) => timestamp(name, { withTimezone: true, mode: "date" });
export const workspaces = pgTable("workspaces", {
  id: uuid("id").primaryKey().defaultRandom(), name: text("name").notNull().default("Yirou Très Fort"),
  demo: boolean("demo").notNull().default(false), paymentMethods: jsonb("payment_methods").$type<string[]>().notNull().default(["cash", "mobile"]),
  phone: text("phone"), address: text("address"), logo: text("logo"), createdAt: time("created_at").notNull().defaultNow(),
});
export const members = pgTable("members", {
  id: uuid("id").primaryKey().defaultRandom(), workspaceId: uuid("workspace_id").notNull().references(() => workspaces.id),
  code: text("code").notNull(), name: text("name").notNull(), phone: text("phone").notNull(),
  photo: text("photo"), birthDate: text("birth_date"), notesPrivate: text("notes_private"), goal: text("goal"),
  status: text("status").notNull().default("active"), joinedAt: time("joined_at").notNull().defaultNow(),
  activationHash: text("activation_hash"), activationExpires: time("activation_expires"),
}, (t) => [uniqueIndex("member_workspace_code").on(t.workspaceId, t.code)]);
export const users = pgTable("users", {
  id: uuid("id").primaryKey().defaultRandom(), workspaceId: uuid("workspace_id").notNull().references(() => workspaces.id),
  memberId: uuid("member_id").references(() => members.id), name: text("name").notNull(),
  login: text("login").notNull().unique(), passwordHash: text("password_hash"), role: text("role").notNull(), photo: text("photo"),
  createdAt: time("created_at").notNull().defaultNow(),
});
export const sessions = pgTable("sessions", {
  tokenHash: text("token_hash").primaryKey(), userId: uuid("user_id").notNull().references(() => users.id),
  expiresAt: time("expires_at").notNull(),
});
export const plans = pgTable("plans", {
  id: uuid("id").primaryKey().defaultRandom(), workspaceId: uuid("workspace_id").notNull().references(() => workspaces.id),
  key: text("key").notNull(), name: text("name").notNull(), price: integer("price").notNull(),
  duration: integer("duration").notNull(), unit: text("unit").notNull(), treadmill: boolean("treadmill").notNull(),
}, (t) => [uniqueIndex("plan_workspace_key").on(t.workspaceId, t.key)]);
export const payments = pgTable("payments", {
  id: uuid("id").primaryKey(), workspaceId: uuid("workspace_id").notNull().references(() => workspaces.id),
  memberId: uuid("member_id").notNull().references(() => members.id), planId: uuid("plan_id").notNull().references(() => plans.id),
  planName: text("plan_name").notNull(), amount: integer("amount").notNull(), method: text("method").notNull(),
  reference: text("reference").notNull().unique(), externalReference: text("external_reference"),
  status: text("status").notNull().default("confirmed"), cancellationReason: text("cancellation_reason"),
  createdAt: time("created_at").notNull().defaultNow(),
});
export const subscriptions = pgTable("subscriptions", {
  id: uuid("id").primaryKey().defaultRandom(), workspaceId: uuid("workspace_id").notNull().references(() => workspaces.id),
  memberId: uuid("member_id").notNull().references(() => members.id), planId: uuid("plan_id").notNull().references(() => plans.id),
  paymentId: uuid("payment_id").notNull().references(() => payments.id), planName: text("plan_name").notNull(),
  startsAt: time("starts_at").notNull(), endsAt: time("ends_at").notNull(), status: text("status").notNull().default("active"),
});
export const visits = pgTable("visits", {
  id: uuid("id").primaryKey(), workspaceId: uuid("workspace_id").notNull().references(() => workspaces.id),
  memberId: uuid("member_id").notNull().references(() => members.id), paymentId: uuid("payment_id").references(() => payments.id),
  treadmill: boolean("treadmill").notNull(), status: text("status").notNull().default("confirmed"),
  occurredAt: time("occurred_at").notNull().defaultNow(), syncedAt: time("synced_at").notNull().defaultNow(),
});
export const equipment = pgTable("equipment", {
  id: uuid("id").primaryKey().defaultRandom(), workspaceId: uuid("workspace_id").notNull().references(() => workspaces.id),
  name: text("name").notNull(), category: text("category").notNull(), status: text("status").notNull().default("available"),
  note: text("note"), updatedAt: time("updated_at").notNull().defaultNow(),
});
export const progress = pgTable("progress", {
  id: uuid("id").primaryKey().defaultRandom(), workspaceId: uuid("workspace_id").notNull().references(() => workspaces.id),
  memberId: uuid("member_id").notNull().references(() => members.id), weight: text("weight"),
  performance: text("performance"), observation: text("observation"), consent: boolean("consent").notNull().default(false),
  createdAt: time("created_at").notNull().defaultNow(),
});
export const expenses = pgTable("expenses", {
  id: uuid("id").primaryKey().defaultRandom(), workspaceId: uuid("workspace_id").notNull().references(() => workspaces.id),
  label: text("label").notNull(), amount: integer("amount").notNull(), createdAt: time("created_at").notNull().defaultNow(),
});
export const messages = pgTable("messages", {
  id: uuid("id").primaryKey().defaultRandom(), workspaceId: uuid("workspace_id").notNull().references(() => workspaces.id),
  memberId: uuid("member_id").references(() => members.id), text: text("text").notNull(),
  createdAt: time("created_at").notNull().defaultNow(),
});
export const audit = pgTable("audit", {
  id: uuid("id").primaryKey().defaultRandom(), workspaceId: uuid("workspace_id").notNull().references(() => workspaces.id),
  actorId: uuid("actor_id").references(() => users.id), action: text("action").notNull(), targetId: text("target_id"),
  details: jsonb("details"), createdAt: time("created_at").notNull().defaultNow(),
});
export const loginAttempts = pgTable("login_attempts", {
  key: text("key").primaryKey(), count: integer("count").notNull().default(1), resetAt: time("reset_at").notNull(),
});
