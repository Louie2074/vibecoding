import { defineRoom, defineServer } from "@colyseus/core";
import type { Request, Response } from "express";
import { CityRoom } from "./rooms/CityRoom.js";

const server = defineServer({
  rooms: {
    city: defineRoom(CityRoom),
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
