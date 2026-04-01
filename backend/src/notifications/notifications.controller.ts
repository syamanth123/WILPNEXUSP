import { Body, Controller, Get, Param, Patch, Post, Query } from "@nestjs/common";
import { Public } from "../auth/public.decorator";
import {
  CreateNotificationDto,
  ListNotificationsDto,
  MarkAllNotificationsReadDto,
} from "./dto/notification.dto";
import { NotificationsService } from "./notifications.service";

@Controller("notifications")
export class NotificationsController {
  constructor(private readonly svc: NotificationsService) {}

  /**
   * GET /notifications?role=student&limit=20
   */
  @Public()
  @Get()
  async list(@Query() query: ListNotificationsDto) {
    const role = String(query?.role || "student").trim().toLowerCase();
    const userId = String(query?.user_id || "").trim().toLowerCase();
    const limit = Number(query?.limit || 20);

    try {
      return await this.svc.list(role, limit, userId || undefined);
    } catch (error: any) {
      console.warn("Failed to fetch notifications from DB, using fallback:", error.message);
      
      // Fallback: Return mock notifications
      const mockNotifications = [
        {
          id: "n1",
          title: "New Discussion Post",
          message: "Someone replied to your question in the forum",
          type: "discussion",
          user_role: role || "student",
          is_read: false,
          created_at: new Date(Date.now() - 3600000).toISOString(),
          link: "/discussions",
        },
        {
          id: "n2",
          title: "Quiz Available",
          message: "A new practice quiz is available for your course",
          type: "quiz",
          user_role: role || "student",
          is_read: false,
          created_at: new Date(Date.now() - 7200000).toISOString(),
          link: "/assessments",
        },
        {
          id: "n3",
          title: "Study Group Updated",
          message: "Your study group has a new scheduled session",
          type: "study-group",
          user_role: role || "student",
          is_read: true,
          created_at: new Date(Date.now() - 86400000).toISOString(),
          link: "/study-groups",
        },
      ];

      return mockNotifications.slice(0, limit);
    }
  }

  /**
   * POST /notifications
   */
  @Public()
  @Post()
  async create(@Body() body: CreateNotificationDto) {
    return this.svc.create(body);
  }

  /**
   * ✅ IMPORTANT: put static route BEFORE ":id/read"
   * PATCH /notifications/read-all { user_role }
   */
  @Public()
  @Patch("read-all")
  async readAll(@Body() body: MarkAllNotificationsReadDto) {
    return this.svc.markAllAsRead(body?.user_role, body?.user_id);
  }

  /**
   * PATCH /notifications/:id/read
   */
  @Public()
  @Patch(":id/read")
  async read(
    @Param("id") id: string,
    @Query("role") role?: string,
    @Query("user_id") userId?: string,
  ) {
    return this.svc.markAsRead(id, role, userId);
  }
}
