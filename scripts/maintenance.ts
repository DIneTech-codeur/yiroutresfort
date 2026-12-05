import "dotenv/config";
import { runMaintenance } from "../src/lib/maintenance";
import { pool } from "../src/db";

runMaintenance()
  .then(r => console.log("Entretien terminé :", r))
  .catch(e => { console.error(e instanceof Error ? e.message : e); process.exitCode = 1; })
  .finally(() => pool.end());
