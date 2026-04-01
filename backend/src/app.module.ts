import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { ServeStaticModule } from '@nestjs/serve-static';
import { MulterModule } from '@nestjs/platform-express';
import { join } from 'path';

import { DatabaseModule } from './database/database.module';
import { DoubtsModule } from './doubts/doubts.module';
import { AuthModule } from './auth/auth.module';
import { ResponsesModule } from './responses/responses.module';
import { FeedbackModule } from './feedback/feedback.module';
import { UsersModule } from './users/users.module';
import { NotificationsModule } from './notifications/notifications.module';
import { AiModule } from './ai/ai.module';
import { FacultyModule } from './faculty/faculty.module';
import { SubjectsModule } from './subjects/subjects.module';
import { DiscussionsModule } from './discussions/discussions.module';
import { CommunityMessagesModule } from './community-messages/community-messages.module';
import { KnowledgeBaseModule } from './knowledge-base/knowledge-base.module';
import { ProfilesModule } from './profiles/profiles.module';
import { QuizResultsModule } from './quiz-results/quiz-results.module';
import { StudyGroupsModule } from './study-groups/study-groups.module';
import { GamificationModule } from './gamification/gamification.module';
import { BookmarksModule } from './bookmarks/bookmarks.module';
import { EventsModule } from './events/events.module';
import { AssessmentModule } from './assessment/assessment.module';

import { PingController } from './ping.controller';
import { HealthController } from './health/health.controller';
import { HealthService } from './health/health.service';
import { ConfigService } from './config/config.service';
import { validateEnv } from './config/env.validation';
import { ApiResponseInterceptor } from './common/interceptors/api-response.interceptor';
import { RequestLoggingInterceptor } from './common/interceptors/request-logging.interceptor';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      cache: true,
      expandVariables: true,
      validate: validateEnv,
    }),
    MulterModule.register({
      limits: {
        fileSize: Number(process.env.MAX_FILE_SIZE_MB || 50) * 1024 * 1024,
        files: Number(process.env.UPLOAD_MAX_FILES || 10),
      },
    }),
    ServeStaticModule.forRoot({
      rootPath: join(process.cwd(), 'uploads'),
      serveRoot: '/uploads',
    }),

    DatabaseModule,
    AuthModule,
    DoubtsModule,
    ResponsesModule,
    FeedbackModule,
    UsersModule,
    NotificationsModule,
    AiModule,
    FacultyModule,
    SubjectsModule,
    DiscussionsModule,
    CommunityMessagesModule,
    KnowledgeBaseModule,
    ProfilesModule,
    QuizResultsModule,
    StudyGroupsModule,
    GamificationModule,
    BookmarksModule,
    EventsModule,
    AssessmentModule,
  ],
  controllers: [PingController, HealthController],
  providers: [ConfigService, HealthService, ApiResponseInterceptor, RequestLoggingInterceptor],
})
export class AppModule {}
