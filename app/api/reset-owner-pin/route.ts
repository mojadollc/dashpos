import { NextRequest, NextResponse } from "next/server"
import nodemailer from "nodemailer"
import { prisma } from "@/lib/db/client"

export async function POST(req: NextRequest) {
  try {
    const { email } = await req.json()
    if (!email) return NextResponse.json({ error: "Email is required" }, { status: 400 })

    const cleanEmail = email.toLowerCase().trim()

    // Find ALL subscriptions for this email, prefer the one that is the HQ
    // (parentExternalId is null = it's a main store, not a branch)
    const subs = await prisma.customerSubscription.findMany({
      where: { ownerEmail: cleanEmail },
      orderBy: { createdAt: "asc" },
    })
    if (!subs.length) return NextResponse.json({ error: "No account found with that email." }, { status: 404 })

    // Pick the HQ: prefer one with no parentExternalId, otherwise take the oldest
    const sub = subs.find(s => !s.parentExternalId) ?? subs[0]
    const mainStoreId = sub.externalId

    const tempPin = String(Math.floor(1000 + Math.random() * 9000))

    // Update PIN for ALL owner rows across ALL branches under this HQ
    // Try mainExternalId first, fall back to externalId for older Prisma clients
    let updated = { count: 0 }
    let updatedFallback = { count: 0 }
    try {
      updated = await prisma.storeUser.updateMany({
        where: { mainExternalId: mainStoreId, role: "owner" },
        data: { pin: tempPin },
      })
      updatedFallback = await prisma.storeUser.updateMany({
        where: { externalId: mainStoreId, role: "owner", mainExternalId: "" },
        data: { pin: tempPin },
      })
    } catch {
      // mainExternalId not in Prisma client yet — fall back to externalId only
      updated = await prisma.storeUser.updateMany({
        where: { externalId: mainStoreId, role: "owner" },
        data: { pin: tempPin },
      })
    }

    const totalUpdated = updated.count + updatedFallback.count
    console.log(`[reset-pin] mainStoreId=${mainStoreId} email=${cleanEmail} updated=${totalUpdated} rows tempPin=${tempPin}`)

    if (totalUpdated === 0) {
      return NextResponse.json({ error: "No owner account found for this store. Contact support." }, { status: 404 })
    }

    // Revoke ALL sessions for ALL owners across all branches
    try {
      const owners = await prisma.storeUser.findMany({
        where: { mainExternalId: mainStoreId, role: "owner" },
        select: { id: true },
      })
      if (owners.length > 0) {
        await prisma.userSession.deleteMany({
          where: { userId: { in: owners.map(o => o.id) } },
        }).catch(() => {})
      }
    } catch {
      const owners = await prisma.storeUser.findMany({
        where: { externalId: mainStoreId, role: "owner" },
        select: { id: true },
      })
      if (owners.length > 0) {
        await prisma.userSession.deleteMany({
          where: { userId: { in: owners.map(o => o.id) } },
        }).catch(() => {})
      }
    }

    // Collect all branch store IDs for this owner to include in the email
    const branches = await prisma.storeBranch.findMany({
      where: { mainExternalId: mainStoreId, isActive: true },
      select: { branchExternalId: true, branchName: true },
    })
    const allStoreIds = [
      { id: mainStoreId, name: "Main Store" },
      ...branches.map(b => ({ id: b.branchExternalId, name: b.branchName })),
    ]
    const storeListHtml = allStoreIds.map(s =>
      `<li><strong>${s.id}</strong> — ${s.name}</li>`
    ).join("")

    const appUrl = process.env.NEXT_PUBLIC_APP_URL || "https://payroo.xyz"

    const emailHtml = `
      <!DOCTYPE html>
      <html>
        <head>
          <meta charset="utf-8">
          <style>
            body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; line-height: 1.6; color: #333; }
            .container { max-width: 600px; margin: 0 auto; padding: 20px; }
            .header { background: linear-gradient(135deg, #EFBF04 0%, #F4D03F 100%); color: white; padding: 30px; text-align: center; border-radius: 8px 8px 0 0; }
            .content { background: white; padding: 30px; border: 1px solid #e5e7eb; border-top: none; border-radius: 0 0 8px 8px; }
            .pin-box { background: #f9fafb; border: 2px dashed #EFBF04; padding: 20px; text-align: center; margin: 20px 0; border-radius: 8px; }
            .pin { font-size: 32px; font-weight: bold; letter-spacing: 8px; color: #EFBF04; font-family: monospace; }
            .warning { background: #fef3c7; border-left: 4px solid #f59e0b; padding: 12px; margin: 20px 0; border-radius: 4px; }
            .button { display: inline-block; background: #EFBF04; color: white; padding: 12px 24px; text-decoration: none; border-radius: 6px; font-weight: 600; margin: 10px 0; }
          </style>
        </head>
        <body>
          <div class="container">
            <div class="header"><h1 style="margin:0">🔐 PIN Reset Request</h1><p style="margin:10px 0 0;opacity:.9">Payroo POS</p></div>
            <div class="content">
              <p>You requested to reset your owner PIN. Here is your <strong>new temporary PIN</strong>:</p>
              <div class="pin-box">
                <div class="pin">${tempPin}</div>
                <p style="margin:10px 0 0;color:#6b7280;font-size:14px">This PIN works on ALL your stores &amp; branches</p>
              </div>
              <div style="background:#eff6ff;border-left:4px solid #3b82f6;padding:12px;margin:20px 0;border-radius:4px">
                <strong>🏪 Your Store IDs</strong> — use any of these to login:<br/>
                <ul style="margin:8px 0 0;padding-left:20px">${storeListHtml}</ul>
              </div>
              <div class="warning"><strong>⚠️ Important:</strong> After logging in, go to <strong>User Management</strong> to set a new permanent PIN. The same PIN works across all your branches.</div>
              <ol>
                <li>Go to <a href="${appUrl}/login">Owner Login</a></li>
                <li>Enter your Store ID or email: <strong>${cleanEmail}</strong></li>
                <li>Enter the PIN above</li>
                <li>Change your PIN in User Management</li>
              </ol>
              <div style="text-align:center;margin-top:30px"><a href="${appUrl}/login" class="button">Login Now →</a></div>
            </div>
          </div>
        </body>
      </html>
    `

    const smtpUser = process.env.SMTP_USER
    const smtpPass = process.env.SMTP_PASS

    if (smtpUser && smtpPass) {
      const transporter = nodemailer.createTransport({
        service: "gmail",
        auth: { user: smtpUser, pass: smtpPass },
      })
      await transporter.sendMail({
        from: `"Payroo POS" <${smtpUser}>`,
        to: email,
        subject: `🔐 Your New PIN - Payroo POS`,
        html: emailHtml,
      })
    } else {
      console.log("⚠️ SMTP not configured. New PIN for", email, ":", tempPin)
    }

    return NextResponse.json({
      success: true,
      message: "New PIN sent to your email",
      ...(process.env.NODE_ENV === "development" && { tempPin }),
    })
  } catch (error: any) {
    console.error("Reset PIN error:", error)
    return NextResponse.json({ error: error.message || "Failed to send reset email" }, { status: 500 })
  }
}
