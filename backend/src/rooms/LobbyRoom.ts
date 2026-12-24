import { Client, Room } from "@colyseus/core";

export class LobbyRoom extends Room {
  maxClients = 32;

  onJoin(client: Client) {
    console.info(`[lobby] client joined: ${client.sessionId}`);
  }

  onLeave(client: Client) {
    console.info(`[lobby] client left: ${client.sessionId}`);
  }
}
