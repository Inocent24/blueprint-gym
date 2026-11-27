import { Pool, PoolClient } from 'pg';
export async function audit(db: Pool | PoolClient, ownerId: string, action: string, entity: string, entityId: string | null, details: unknown = {}) {
  await db.query('INSERT INTO audit_log(owner_id, action, entity, entity_id, details) VALUES ($1,$2,$3,$4,$5)', [
    ownerId, action, entity, entityId, JSON.stringify(details),
  ]);
}
