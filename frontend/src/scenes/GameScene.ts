import Phaser from "phaser";
import { Client } from "@colyseus/sdk";

export class GameScene extends Phaser.Scene {
  private connectionLabel?: Phaser.GameObjects.Text;

  constructor() {
    super("game");
  }

  create() {
    this.add
      .text(480, 220, "Multiplayer game scaffold", {
        color: "#f7f7fb",
        fontFamily: "system-ui, sans-serif",
        fontSize: "30px",
        fontStyle: "bold",
      })
      .setOrigin(0.5);

    this.connectionLabel = this.add
      .text(480, 278, "Connecting to game server…", {
        color: "#a5a9ba",
        fontFamily: "system-ui, sans-serif",
        fontSize: "16px",
      })
      .setOrigin(0.5);

    void this.connectToLobby();
  }

  private async connectToLobby() {
    const endpoint =
      import.meta.env.VITE_GAME_SERVER_URL ??
      (import.meta.env.PROD
        ? "https://vibecoding-game-server.fly.dev"
        : "http://localhost:2567");
    const client = new Client(endpoint);

    try {
      const room = await client.joinOrCreate("lobby");
      this.connectionLabel?.setText(`Connected to lobby · ${room.sessionId}`);
      room.onLeave(() => {
        this.connectionLabel?.setText("Disconnected from game server");
      });
    } catch {
      this.connectionLabel?.setText("Game server is not reachable yet");
    }
  }
}
