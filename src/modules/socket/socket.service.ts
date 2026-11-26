import { Injectable } from '@nestjs/common';
import { Server } from 'socket.io';
import type { Server as HttpServer } from 'node:http';
import { JwtService } from '@nestjs/jwt';
import { Role } from '../../../generated/prisma/enums';

@Injectable()
export class SocketService {
  constructor(private readonly jwtService: JwtService) {}

  private io: Server;

  initialize(httpServer: HttpServer) {
    this.io = new Server(httpServer);

    this.io.use(async (socket, next) => {
      try {
        const token =
          socket.handshake.auth.token ||
          socket.handshake.headers.token?.toString().replace('Bearer ', '');
        const payload = await this.jwtService.verifyAsync(token);
        socket.data.user = payload;
        next();
      } catch {
        next(new Error('Unauthorized'));
      }
    });

    this.io.on('connection',async (socket) => {
      const { sub, role } = socket.data.user;
      if (role === Role.ADMIN) {
       await socket.join('admins');
      } else {
        await socket.join(`user_${sub}`);
      }
      console.log('Connected user:', sub, role);
      socket.on('disconnect', () => {
        console.log('Client disconnected:', socket.id);
      });
    });
  }

  sendToRoom(room: string, event: string, data: any) {
    this.io.to(room).emit(event, data);
  }
}
