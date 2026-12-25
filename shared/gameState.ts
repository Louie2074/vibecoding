import { schema, t, type SchemaType } from "@colyseus/schema";
import { HORDE_SIZE } from "./campaign.js";

export const PlayerState = schema(
  {
    x: t.number().default(2.5),
    y: t.number().default(1.5),
    angle: t.number().default(0),
    health: t.number().default(100),
    characterIndex: t.number().default(-1),
    kills: t.number().default(0),
    alive: t.boolean().default(true),
    weaponType: t.string().default("pistol"),
    inputAck: t.number().default(0),
    points: t.number().default(0),
    airTime: t.number().default(0),
  },
  "PlayerState",
);
export type PlayerState = SchemaType<typeof PlayerState>;

export const ZombieState = schema(
  {
    x: t.number().default(0),
    y: t.number().default(0),
    health: t.number().default(2),
  },
  "ZombieState",
);
export type ZombieState = SchemaType<typeof ZombieState>;

export const WeaponPickupState = schema(
  {
    weaponType: t.string().default("pistol"),
    x: t.number().default(0),
    y: t.number().default(0),
  },
  "WeaponPickupState",
);
export type WeaponPickupState = SchemaType<typeof WeaponPickupState>;

export const CityState = schema(
  {
    players: t.map(PlayerState),
    zombies: t.map(ZombieState),
    started: t.boolean().default(false),
    gameOver: t.boolean().default(false),
    result: t.string().default(""),
    weaponPickups: t.map(WeaponPickupState),
    mapVersion: t.number().default(1),
    undeadRemaining: t.number().default(HORDE_SIZE),
    paulDefeated: t.boolean().default(false),
  },
  "CityState",
);
export type CityState = SchemaType<typeof CityState>;
