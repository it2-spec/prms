import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

function buildNotificationWhere(user: {
  id: string;
  role: string;
  approvalLevel?: number;
}) {
  const whereClause: any = { userId: user.id };

  // Strict notification policy:
  // - Purchasing L1 Manager ONLY receives NEW_PO awaiting L1 signature
  // - Purchasing L2 Presdir ONLY receives PO_APPROVED_L1 awaiting L2 signature
  // - Dept Approver (Supervisor) ONLY receives PR_PENDING_APPROVAL for their department
  if (user.role === "PURCHASING" && user.approvalLevel === 1) {
    whereClause.type = "NEW_PO";
  } else if (user.role === "PURCHASING" && user.approvalLevel === 2) {
    whereClause.type = "PO_APPROVED_L1";
  } else if (user.role === "DEPT_APPROVER") {
    whereClause.type = "PR_PENDING_APPROVAL";
  }

  return whereClause;
}

export async function GET() {
  try {
    const { user } = await getSessionUser();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const whereClause = buildNotificationWhere(user);

    const [unreadCount, notifications] = await Promise.all([
      prisma.notification.count({
        where: {
          ...whereClause,
          isRead: false,
        },
      }),
      prisma.notification.findMany({
        where: whereClause,
        orderBy: {
          createdAt: "desc",
        },
        take: 20,
      }),
    ]);

    return NextResponse.json({
      success: true,
      unreadCount,
      notifications,
    });
  } catch (error) {
    console.error("[GET /api/notifications] Error:", error);
    return NextResponse.json(
      { error: "Internal Server Error" },
      { status: 500 }
    );
  }
}

export async function PATCH(request: Request) {
  try {
    const { user } = await getSessionUser();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await request.json().catch(() => ({}));
    const { id, markAllRead } = body;

    if (markAllRead) {
      const whereClause = buildNotificationWhere(user);
      await prisma.notification.updateMany({
        where: {
          ...whereClause,
          isRead: false,
        },
        data: {
          isRead: true,
        },
      });
      return NextResponse.json({ success: true, message: "All marked as read" });
    }

    if (id) {
      await prisma.notification.updateMany({
        where: {
          id,
          userId: user.id,
        },
        data: {
          isRead: true,
        },
      });
      return NextResponse.json({ success: true, message: "Marked as read" });
    }

    return NextResponse.json({ error: "Invalid request payload" }, { status: 400 });
  } catch (error) {
    console.error("[PATCH /api/notifications] Error:", error);
    return NextResponse.json(
      { error: "Internal Server Error" },
      { status: 500 }
    );
  }
}
