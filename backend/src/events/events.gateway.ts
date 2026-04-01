import {
  WebSocketGateway,
  WebSocketServer,
  SubscribeMessage,
  OnGatewayConnection,
  OnGatewayDisconnect,
  ConnectedSocket,
  MessageBody,
} from '@nestjs/websockets';
import { Server, Socket } from 'socket.io';
import { Injectable } from '@nestjs/common';

function getWsCorsOrigins(): string[] {
  const fromEnv = process.env.FRONTEND_URL || process.env.CORS_ORIGINS || '';
  const envOrigins = fromEnv
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  const defaults = [
    'http://localhost:5173',
    'http://localhost:8080',
    'http://localhost:8081',
    'http://127.0.0.1:5173',
    'http://127.0.0.1:8080',
    'http://127.0.0.1:8081',
  ];
  return [...new Set([...envOrigins, ...defaults])];
}

@Injectable()
@WebSocketGateway({
  cors: {
    origin: getWsCorsOrigins(),
    credentials: true,
  },
  namespace: '/ws',
})
export class EventsGateway implements OnGatewayConnection, OnGatewayDisconnect {
  @WebSocketServer()
  server: Server;

  /** Map: userEmail → Set of socket ids */
  private userSockets = new Map<string, Set<string>>();

  handleConnection(client: Socket) {
    const email = client.handshake.query?.email as string;
    if (email) {
      if (!this.userSockets.has(email)) {
        this.userSockets.set(email, new Set());
      }
      this.userSockets.get(email)!.add(client.id);
      client.data.email = email;

    }
  }

  handleDisconnect(client: Socket) {
    const email = client.data?.email;
    if (email && this.userSockets.has(email)) {
      this.userSockets.get(email)!.delete(client.id);
      if (this.userSockets.get(email)!.size === 0) {
        this.userSockets.delete(email);
      }
    }
  }

  /** Client joins a room (e.g., doubt-{uuid}, group-{uuid}) */
  @SubscribeMessage('join-room')
  handleJoinRoom(@ConnectedSocket() client: Socket, @MessageBody() data: { room: string }) {
    if (data?.room) {
      client.join(data.room);
      return { event: 'joined', room: data.room };
    }
  }

  /** Client leaves a room */
  @SubscribeMessage('leave-room')
  handleLeaveRoom(@ConnectedSocket() client: Socket, @MessageBody() data: { room: string }) {
    if (data?.room) {
      client.leave(data.room);
    }
  }

  // ====================== SERVER-SIDE EMIT HELPERS =======================

  /** Send notification to a specific user */
  emitToUser(email: string, event: string, payload: any) {
    const sockets = this.userSockets.get(email?.toLowerCase?.());
    if (sockets) {
      for (const sid of sockets) {
        this.server.to(sid).emit(event, payload);
      }
    }
  }

  /** Send to a room (e.g., all users viewing a doubt) */
  emitToRoom(room: string, event: string, payload: any) {
    this.server.to(room).emit(event, payload);
  }

  /** Broadcast to all connected */
  emitToAll(event: string, payload: any) {
    this.server.emit(event, payload);
  }

  /** Notify: new response to a doubt */
  notifyNewResponse(doubtUuid: string, authorEmail: string, response: any) {
    this.emitToRoom(`doubt-${doubtUuid}`, 'new-response', response);
    this.emitToUser(authorEmail, 'doubt-answered', {
      doubtId: doubtUuid,
      message: `Your doubt received a new response!`,
    });
  }

  /** Notify: doubt resolved */
  notifyDoubtResolved(doubtUuid: string, doubtAuthorEmail: string) {
    this.emitToRoom(`doubt-${doubtUuid}`, 'doubt-resolved', { doubtId: doubtUuid });
    this.emitToUser(doubtAuthorEmail, 'doubt-resolved', {
      doubtId: doubtUuid,
      message: 'Your doubt has been resolved!',
    });
  }

  /** Notify: new study group message */
  notifyGroupMessage(groupId: string, message: any) {
    this.emitToRoom(`group-${groupId}`, 'group-message', message);
  }

  /** Notify: XP earned */
  notifyXPEarned(email: string, data: { xp_earned: number; action: string }) {
    this.emitToUser(email, 'xp-earned', data);
  }

  /** Notify: badge unlocked */
  notifyBadgeUnlocked(email: string, badge: any) {
    this.emitToUser(email, 'badge-unlocked', badge);
  }

  /** Get online user count */
  getOnlineCount(): number {
    return this.userSockets.size;
  }
}
