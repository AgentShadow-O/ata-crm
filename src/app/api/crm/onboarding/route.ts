import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export async function PATCH(req: NextRequest) {
  try {
    const { taskId, completed } = (await req.json()) as {
      taskId: string;
      completed: boolean;
    };
    if (!taskId) {
      return NextResponse.json({ error: "taskId required" }, { status: 400 });
    }
    await prisma.onboardingTask.update({
      where: { id: taskId },
      data: { completed },
    });
    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Task update failed" },
      { status: 500 }
    );
  }
}
