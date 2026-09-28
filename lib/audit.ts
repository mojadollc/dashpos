import { prisma } from "@/lib/db/client"

interface AuditParams {
  storeId: string
  userId: string
  userName?: string
  action: string        // e.g. "void_sale" | "delete_product" | "login"
  entity: string        // e.g. "sale" | "product" | "user"
  entityId?: string
  meta?: Record<string, any>
}

/**
 * Fire-and-forget audit log writer.
 * Never throws — failures are logged to console only.
 *
 * Usage:
 *   await audit({ storeId, userId, userName, action: "void_sale", entity: "sale", entityId: sale.id, meta: { total: sale.total } })
 */
export async function audit(params: AuditParams): Promise<void> {
  try {
    await prisma.auditLog.create({
      data: {
        storeId:  params.storeId,
        userId:   params.userId,
        userName: params.userName ?? "",
        action:   params.action,
        entity:   params.entity,
        entityId: params.entityId,
        meta:     params.meta,
      },
    })
  } catch (err) {
    console.error("[audit] Failed to write audit log:", err)
  }
}
