import { Schema, type } from '@colyseus/schema';

export class CooldownsSchema extends Schema {
  @type('number') basic: number = 0;
  @type('number') q: number = 0;
  @type('number') e: number = 0;
  @type('number') r: number = 0;
  @type('number') space: number = 0;
}

export class PlayerSchema extends Schema {
  @type('string') id: string = '';
  @type('string') userId: string = '';
  @type('string') guestId: string = '';
  @type('string') alias: string = 'Player';
  @type('string') classKey: string = 'stag_druid';
  @type('number') x: number = 400;
  @type('number') y: number = 300;
  @type('string') direction: string = 'down';
  @type('string') animState: string = 'idle';
  @type('number') hp: number = 100;
  @type('number') maxHp: number = 100;
  @type('number') energy: number = 100;
  @type('number') maxEnergy: number = 100;
  @type('number') level: number = 1;
  @type('number') xp: number = 0;
  @type('number') perkPoints: number = 0;
  @type('boolean') isAlive: boolean = true;
  @type('number') respawnTimer: number = 0;
  @type('number') moveSpeed: number = 160;
  @type('number') attackDamage: number = 15;
  @type('number') attackRange: number = 200;
  @type('string') authMode: string = 'guest';
  @type('number') teamId: number = 0;
  // Resource inventory (session)
  @type('number') essence: number = 0;
  @type('number') wood: number = 0;
  @type('number') stone: number = 0;
  @type('number') runeShard: number = 0;
  @type(CooldownsSchema) cooldowns: CooldownsSchema = new CooldownsSchema();
  /** Guard raised (synced so others see the block stance). */
  @type('boolean') blocking: boolean = false;
  /** Current combo step 0-3 (synced for client feedback). */
  @type('number') comboStep: number = 0;

  // ---- server-only combat state (not synced) ----
  blockStartAt = 0;
  iframesUntil = 0;
  riposteUntil = 0;
  dodgeReadyAt = 0;
  lastBasicAt = 0;
  lastBlockPing = 0;
}
