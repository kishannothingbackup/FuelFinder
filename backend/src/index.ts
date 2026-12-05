import http from 'http';
import { Server as SocketIOServer } from 'socket.io';
import { createApp } from './app';
import { env } from './config/env';

const app = createApp();
const server = http.createServer(app);

export const io = new SocketIOServer(server, {
  cors: {
    origin: env.corsOrigins,
    credentials: true,
  },
});

io.on('connection', (socket) => {
  socket.on('join:order', (orderId: string) => {
    if (orderId) socket.join(`order:${orderId}`);
  });
});

if (require.main === module) {
  server.listen(env.port, () => {
    console.log(`[CAMPUS FUEL] Backend running on http://localhost:${env.port}`);
  });
}

export { server };
