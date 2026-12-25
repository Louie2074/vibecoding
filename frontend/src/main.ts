import Phaser from "phaser";
import { GameScene } from "./scenes/GameScene";
import "./style.css";

const game = new Phaser.Game({
  type: Phaser.AUTO,
  parent: "game",
  backgroundColor: "#10121a",
  render: {
    antialias: true,
    pixelArt: false,
    roundPixels: false,
  },
  scale: {
    mode: Phaser.Scale.FIT,
    autoCenter: Phaser.Scale.CENTER_BOTH,
    width: 1920,
    height: 1080,
  },
  scene: [GameScene],
});

// iPhone Chrome's browser bars and phone rotation can resize the game area
// independently of Phaser's initial canvas measurement.
const gameArea = document.querySelector("#game")!;
const resizeObserver = new ResizeObserver(() => game.scale?.refresh());
resizeObserver.observe(gameArea);
game.events.once(Phaser.Core.Events.DESTROY, () => resizeObserver.disconnect());
