import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { DatabaseModule } from './database/database.module';
import { DoubtsModule } from './doubts/doubts.module';
import { AuthModule } from './auth/auth.module';
import { ResponsesModule } from './responses/responses.module';
import { FeedbackModule } from './feedback/feedback.module';
import { UsersModule } from './users/users.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
    }),
    DatabaseModule,
    DoubtsModule,
    AuthModule,
    ResponsesModule,
    FeedbackModule,
    UsersModule,
  ],
})
export class AppModule {}
