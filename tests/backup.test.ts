import "dotenv/config";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { spawnSync } from "node:child_process";
import { readFile, unlink } from "node:fs/promises";
import { Pool } from "pg";
import { drizzle } from "drizzle-orm/node-postgres";
import { sql, eq } from "drizzle-orm";
import { db, pool } from "../src/db";
import { members, payments, visits } from "../src/db/schema";
async function counts(client: typeof db) {
  const [m,p,v,total]=await Promise.all([
    client.select({value:sql<number>`count(*)::integer`}).from(members),
    client.select({value:sql<number>`count(*)::integer`}).from(payments),
    client.select({value:sql<number>`count(*)::integer`}).from(visits),
    client.select({value:sql<number>`coalesce(sum(${payments.amount}),0)::integer`}).from(payments).where(eq(payments.status,"confirmed")),
  ]);
  return {members:m[0].value,payments:p[0].value,visits:v[0].value,revenue:total[0].value};
}
async function main() {
  assert(process.env.DATABASE_URL);
  const name="ytf_restore_test_"+randomBytes(6).toString("hex");
  const file="/tmp/"+name+".ytf";
  const key=randomBytes(32).toString("base64");
  const target=new URL(process.env.DATABASE_URL);target.pathname="/"+name;
  const restoredPool=new Pool({connectionString:target.toString()});
  let created=false;
  try {
    const original=await counts(db);
    const backup=spawnSync(process.execPath,["scripts/backup.mjs","backup",file],{env:{...process.env,BACKUP_KEY:key},encoding:"utf8"});
    assert.equal(backup.status,0,backup.stderr);console.log("✓ Sauvegarde PostgreSQL chiffrée créée");
    const encrypted=await readFile(file);assert.equal(encrypted.subarray(0,5).toString(),"YTFB1");assert(encrypted.length>100);console.log("✓ Format d’archive AES-256-GCM reconnu");
    await db.execute(sql`CREATE DATABASE ${sql.identifier(name)}`);created=true;
    const restore=spawnSync(process.execPath,["scripts/backup.mjs","restore",file,"--confirm-restore"],{env:{...process.env,DATABASE_URL:target.toString(),BACKUP_KEY:key},encoding:"utf8"});
    assert.equal(restore.status,0,restore.stderr);
    const restored=await counts(drizzle(restoredPool));assert.deepEqual(restored,original);console.log("✓ Restauration isolée : membres, paiements, présences et recettes identiques",restored);
    const wrong=spawnSync(process.execPath,["scripts/backup.mjs","restore",file,"--confirm-restore"],{env:{...process.env,DATABASE_URL:target.toString(),BACKUP_KEY:randomBytes(32).toString("base64")},encoding:"utf8"});
    assert.notEqual(wrong.status,0);console.log("✓ Une mauvaise clé est refusée avant toute écriture de restauration");
    assert.deepEqual(await counts(drizzle(restoredPool)),original);
  } finally {
    await restoredPool.end();if(created)await db.execute(sql`DROP DATABASE ${sql.identifier(name)}`);await unlink(file).catch(()=>{});await pool.end();
  }
}
main().catch(error=>{console.error(error);process.exitCode=1;});
