import { defineRoom, defineServer } from "@colyseus/core";
import type { Request, Response } from "express";
import { LobbyRoom } from "./rooms/LobbyRoom.js";

const server = defineServer({
  rooms: {
    lobby: defineRoom(LobbyRoom),
  },
  express: (app) => {
    app.get("/health", (_request: Request, response: Response) => {
      response.status(200).json({ status: "ok" });
    });
  },
});

const port = Number(process.env.PORT ?? 2567);

await server.listen(port);
console.info(`[game-server] listening on port ${port}`);
