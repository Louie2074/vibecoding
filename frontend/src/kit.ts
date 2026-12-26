export const ammo: Record<string, number[]> = {
  pistol: [12, Infinity, 1.2],
  shotgun: [6, 18, 0.55],
  smg: [30, 90, 1.7],
  rifle: [15, 45, 1.8],
  lightsaber: [Infinity, Infinity, 0],
  laser: [Infinity, Infinity, 0],
};
export const perks = {
  loader: "Fast hands · reload 30% faster",
  wind: "Second wind · double stamina recovery",
  armor: "Body armor · absorb 35 damage",
  medic: "Field medic · heal 45 HP",
  focus: "Precision · headshots heal 4 HP every 3s",
  swap: "Quick draw · halve switch delay",
  blade: "Heavy swing · blade deals +3",
  stock: "Quartermaster · double ammo pickups",
};
export type Perk = keyof typeof perks;
export class Kit {
  weapons = new Map<string, { mag: number; reserve: number }>();
  perks = new Set<Perk>();
  reloadTime = 0;
  duration = 0;
  switching = 0;
  stamina = 4;
  sprint = false;
  aim = false;
  armor = 0;
  private rest = 0;
  private tired = false;
  constructor(readonly player: { weaponType: string; weapons: string[]; equippedSlot: number }) {
    this.give("pistol");
  }
  get current() {
    return this.weapons.get(this.player.weaponType)!;
  }
  give(name: string, saved?: { mag: number; reserve: number }) {
    const [mag, reserve] = ammo[name],
      old = this.weapons.get(name);
    if (old) old.reserve += reserve * (this.perks.has("stock") ? 2 : 1);
    else {
      if (!this.player.weapons.includes(name)) this.player.weapons.push(name);
      this.weapons.set(name, saved ?? { mag, reserve });
    }
    this.select(name);
  }
  select(name: string) {
    if (!this.weapons.has(name) || this.player.weaponType === name) return;
    this.reloadTime = 0;
    this.switching = this.perks.has("swap") ? 0.1 : 0.2;
    this.player.weaponType = name;
    this.player.equippedSlot = this.player.weapons.indexOf(name);
  }
  reload() {
    const [, , time] = ammo[this.player.weaponType];
    if (!this.reloadTime && this.current.reserve && this.current.mag < ammo[this.player.weaponType][0]) {
      this.duration = this.reloadTime = time * (this.perks.has("loader") ? 0.7 : 1);
      return true;
    }
    return false;
  }
  consume() {
    if (this.switching > 0 || !this.current.mag || (this.reloadTime && this.player.weaponType !== "shotgun"))
      return false;
    this.reloadTime = 0;
    this.current.mag--;
    this.sprint = false;
    this.rest = 0.4;
    return true;
  }
  tick(dt: number, run: boolean, aim: boolean) {
    this.aim = aim;
    this.switching = Math.max(0, this.switching - dt);
    this.rest -= dt;
    if (this.stamina > 1) this.tired = false;
    this.sprint = run && !aim && !this.tired && this.rest <= 0;
    if (this.sprint) {
      this.stamina = Math.max(0, this.stamina - dt);
      if (!this.stamina) {
        this.tired = true;
        this.rest = 0.8;
      }
    } else if (this.rest <= 0) this.stamina = Math.min(4, this.stamina + dt * (this.perks.has("wind") ? 2 : 1));
    if (!this.reloadTime) return !this.current.mag && this.reload();
    this.reloadTime = Math.max(0, this.reloadTime - dt);
    if (this.reloadTime) return false;
    const gun = this.current,
      name = this.player.weaponType;
    const count = Math.min(ammo[name][0] - gun.mag, gun.reserve, name === "shotgun" ? 1 : Infinity);
    gun.mag += count;
    gun.reserve -= count;
    return name === "shotgun" && this.reload();
  }
}
