import { schema, t, type SchemaType } from "@colyseus/schema";

export const PlayerState = schema(
  {
    x: t.number().default(2.5),
    y: t.number().default(1.5),
    angle: t.number().default(0),
    weaponType: t.string().default("pistol"),
    health: t.number().default(100),
    characterIndex: t.number().default(-1),
    kills: t.number().default(0),
    alive: t.boolean().default(true),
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
    weaponPickups: t.map(WeaponPickupState),
    started: t.boolean().default(false),
    gameOver: t.boolean().default(false),
    result: t.string().default(""),
  },
  "CityState",
);
export type CityState = SchemaType<typeof CityState>;
