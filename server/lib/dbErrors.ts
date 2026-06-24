import type { Response } from "express";

export function isMissingTableError(
  error: { message?: string; code?: string } | null,
  tableName?: string,
): boolean {
  const msg = error?.message ?? "";
  if (error?.code === "42P01" || error?.code === "PGRST205") return true;
  if (tableName) {
    return (
      msg.includes(tableName) &&
      (msg.includes("does not exist") || msg.includes("schema cache") || msg.includes("Could not find"))
    );
  }
  return msg.includes("does not exist") || msg.includes("schema cache") || msg.includes("Could not find the table");
}

export function migrationRequiredResponse(
  res: Response,
  table: string,
  migration: string,
  applyCommand: string,
) {
  res.status(503).json({
    error: `Table ${table} is missing. Run \`${applyCommand}\` locally, or paste ${migration} in Supabase SQL Editor.`,
    code: "migration_required",
    migration,
    applyCommand,
  });
}

export function handleSupabaseQueryError(
  res: Response,
  error: { message?: string; code?: string } | null,
  table: string,
  migration: string,
  applyCommand: string,
): boolean {
  if (!error) return false;
  if (isMissingTableError(error, table)) {
    migrationRequiredResponse(res, table, migration, applyCommand);
    return true;
  }
  res.status(400).json({ error: error.message });
  return true;
}
