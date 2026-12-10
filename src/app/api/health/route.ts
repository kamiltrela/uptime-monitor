import { connection } from "next/server";
import { pool } from "@/lib/db";

// Healthy only if the database answers.
export async function GET() {
  await connection();
  try {
    await pool.query("SELECT 1");
    return Response.json({ status: "ok" });
  } catch {
    return Response.json({ status: "error", db: "unreachable" }, { status: 503 });
  }
}
