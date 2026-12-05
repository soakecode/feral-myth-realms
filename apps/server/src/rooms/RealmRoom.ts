import { Room, Client } from '@colyseus/core';
import { RealmRoomState } from '../schema/RealmRoomState.js';
import { PlayerSchema } from '../schema/PlayerSchema.js';
import { StructureSchema } from '../schema/StructureSchema.js';
import { EnemyAI } from '../systems/EnemyAI.js';
import { CombatSystem } from '../systems/CombatSystem.js';
import { initSanctuaries, tickSanctuaries } from '../systems/SanctuarySystem.js';
import { WorldSystem } from '../systems/WorldSystem.js';
import { UnitSystem } from '../systems/UnitSystem.js';
import { WaveSystem } from '../systems/WaveSystem.js';
import { validateSupabaseToken } from '../auth/validateToken.js';
import { persistMatchResult, incrementPlayerStats, updateCharacterXp } from '../db/supabase.js';
import {
  CLASS_DEFINITIONS, CHAT_MAX_LENGTH, ALIAS_MAX_LENGTH, TICK_MS, ENERGY_REGEN_PER_TICK,
  WORLD, XP_PER_ENEMY_KILL, HARVEST_COOLDOWN_MS, threatMultiplier, nightFactor,
} from '@fmr/shared';
import { sanitizeAlias, clamp, generateRoomCode, isBlocked, slowFactorAt, levelFromXp, distance } from '@fmr/shared';
import { MSG } from '@fmr/shared';
import type { AbilityKey, PlayerClass, PlayerInputPayload, StructureType } from '@fmr/shared';

function sanctumSpawn(): { x: number; y: number } {
  const a = Math.random() * Math.PI * 2;
  const r = Math.random() * (WORLD.sanctum.r - 80);
  return { x: WORLD.sanctum.x + Math.cos(a) * r, y: WORLD.sanctum.y + Math.sin(a) * r };
}

export interface RealmJoinOptions {
  alias?: string;
  classKey?: PlayerClass;
  authToken?: string;
  guestId?: string;
  isPrivate?: boolean;
  roomCode?: string;
}

export class RealmRoom extends Room<{ state: RealmRoomState }> {
  maxClients = 6;
  private enemyAI = new EnemyAI();
  private combat = new CombatSystem();
  private world = new WorldSystem();
  private units = new UnitSystem();
  private waves = new WaveSystem();
  private xpAccumulated: Map<string, number> = new Map();
  private playerUserIds: Map<string, string | null> = new Map();
  private harvestCd: Map<string, number> = new Map();
  private startedAt = new Date();
  private roomCode = generateRoomCode();
  private inputQueue: Map<string, PlayerInputPayload[]> = new Map();

  onCreate(options: RealmJoinOptions) {
    this.setState(new RealmRoomState());
    this.enemyAI.initEnemies(this.state.enemies);
    initSanctuaries(this.state.sanctuaries);
    this.world.initResources(this.state.resources);

    this.setMetadata({
      mode: 'realm',
      roomCode: this.roomCode,
      isPrivate: options.isPrivate ?? false,
    });

    this.setSimulationInterval((deltaMs) => this.tick(deltaMs), TICK_MS);

    this.onMessage(MSG.PLAYER_INPUT, (client, input: PlayerInputPayload) => {
      const queue = this.inputQueue.get(client.sessionId) ?? [];
      queue.push(input);
      this.inputQueue.set(client.sessionId, queue);
    });

    this.onMessage(MSG.CHAT, (client, payload: { text: string }) => {
      const player = this.state.players.get(client.sessionId);
      if (!player) return;
      const text = String(payload.text).slice(0, CHAT_MAX_LENGTH);
      this.broadcast(MSG.CHAT_MESSAGE, {
        senderId: client.sessionId,
        alias: player.alias,
        text,
        timestamp: Date.now(),
      });
    });

    this.onMessage(MSG.READY, (client) => {
      console.log(`[RealmRoom] ${client.sessionId} ready`);
    });

    this.onMessage(MSG.UNIT_COMMAND, (client, payload: { ids?: unknown; x?: unknown; y?: unknown }) => {
      if (!Array.isArray(payload?.ids) || typeof payload.x !== 'number' || typeof payload.y !== 'number') return;
      if (!Number.isFinite(payload.x) || !Number.isFinite(payload.y)) return;
      const ids = payload.ids.slice(0, 64).filter((v): v is string => typeof v === 'string');
      const n = ids.length;
      ids.forEach((id, i) => {
        const u = this.state.units.get(id);
        if (!u || u.ownerId !== client.sessionId || !u.isAlive) return;
        // spread the squad in a loose formation around the clicked point
        const ring = i === 0 ? 0 : 26 + Math.floor((i - 1) / 6) * 26;
        const a = (i / Math.max(1, Math.min(n, 7))) * Math.PI * 2;
        u.orderX = clamp(payload.x as number + Math.cos(a) * ring, 30, WORLD.width - 30);
        u.orderY = clamp(payload.y as number + Math.sin(a) * ring, 30, WORLD.height - 30);
        u.hasOrder = true;
      });
    });

    this.onMessage(MSG.HARVEST, (client, payload: { nodeId: string }) => {
      const player = this.state.players.get(client.sessionId);
      if (!player || !player.isAlive) return;
      const last = this.harvestCd.get(client.sessionId) ?? 0;
      if (Date.now() - last < HARVEST_COOLDOWN_MS) return;
      const res = this.world.harvest(player, payload.nodeId, this.state.resources);
      if (res) {
        this.harvestCd.set(client.sessionId, Date.now());
        this.awardXp(client.sessionId, res.xp);
        client.send(MSG.RESOURCE_GAINED, { type: res.type, amount: res.amount });
      }
    });

    this.onMessage(MSG.REPAIR, (client, payload: { structureId: string }) => {
      const player = this.state.players.get(client.sessionId);
      if (!player || !player.isAlive) return;
      const result = this.world.repair(player, String(payload?.structureId ?? ''), this.state.structures);
      if ('error' in result) client.send(MSG.BUILD_DENIED, { reason: result.error });
    });

    this.onMessage(MSG.PERK_CHOICE, (client, payload: { perk: string }) => {
      const p = this.state.players.get(client.sessionId);
      if (!p || !p.isAlive || p.perkPoints <= 0) return;
      switch (payload?.perk) {
        case 'vigor': p.maxHp += 25; p.hp = clamp(p.hp + 25, 0, p.maxHp); break;
        case 'furia': p.attackDamage += 4; break;
        case 'celeridad': p.moveSpeed = Math.min(Math.round(p.moveSpeed * 1.08), 320); break;
        case 'foco': p.maxEnergy += 20; p.energy = clamp(p.energy + 20, 0, p.maxEnergy); break;
        default: return;
      }
      p.perkPoints -= 1;
    });

    this.onMessage(MSG.BUILD, (client, payload: { structureType: StructureType; x: number; y: number }) => {
      const player = this.state.players.get(client.sessionId);
      if (!player || !player.isAlive) return;
      const result = this.world.build(player, payload.structureType, payload.x, payload.y, this.state.structures);
      if ('error' in result) {
        client.send(MSG.BUILD_DENIED, { reason: result.error });
      } else {
        this.awardXp(client.sessionId, result.xp);
        this.broadcast(MSG.STRUCTURE_BUILT, { type: result.type, x: payload.x, y: payload.y, ownerId: client.sessionId, ownerAlias: player.alias });
      }
    });

    console.log(`[RealmRoom] ${this.roomId} created, code: ${this.roomCode}`);
  }

  async onJoin(client: Client, options: RealmJoinOptions) {
    const alias = sanitizeAlias(options.alias ?? 'Hero', 2, ALIAS_MAX_LENGTH);
    const classKey = (options.classKey as PlayerClass) ?? 'stag_druid';
    const classDef = CLASS_DEFINITIONS[classKey] ?? CLASS_DEFINITIONS.stag_druid;

    let userId: string | null = null;
    let authMode = 'guest';

    if (options.authToken) {
      const validated = await validateSupabaseToken(options.authToken);
      if (validated) {
        userId = validated.userId;
        authMode = 'registered';
      }
    }

    this.playerUserIds.set(client.sessionId, userId);
    this.xpAccumulated.set(client.sessionId, 0);

    const player = new PlayerSchema();
    player.id = client.sessionId;
    player.userId = userId ?? '';
    player.guestId = options.guestId ?? '';
    player.alias = alias;
    player.classKey = classKey;
    const spawn = sanctumSpawn();
    player.x = spawn.x;
    player.y = spawn.y;
    player.hp = classDef.stats.maxHp;
    player.maxHp = classDef.stats.maxHp;
    player.energy = classDef.stats.maxEnergy;
    player.maxEnergy = classDef.stats.maxEnergy;
    player.moveSpeed = classDef.stats.moveSpeed;
    player.attackDamage = classDef.stats.attackDamage;
    player.attackRange = classDef.stats.attackRange;
    player.authMode = authMode;
    player.teamId = this.state.players.size % 2;
    player.isAlive = true;

    this.state.players.set(client.sessionId, player);

    client.send(MSG.PLAYER_JOINED, {
      playerId: client.sessionId,
      roomCode: this.roomCode,
    });

    console.log(`[RealmRoom] ${alias} (${authMode}) joined`);
  }

  onLeave(client: Client) {
    this.state.players.delete(client.sessionId);
    this.inputQueue.delete(client.sessionId);
    console.log(`[RealmRoom] ${client.sessionId} left`);
  }

  async onDispose() {
    await this.endMatch('disconnect');
  }

  private tick(deltaMs: number) {
    if (!this.state.matchActive) return;
    const now = Date.now();
    this.state.elapsedMs += deltaMs;

    // Process inputs
    this.inputQueue.forEach((queue, sessionId) => {
      const player = this.state.players.get(sessionId);
      if (!player || !player.isAlive) {
        this.inputQueue.set(sessionId, []);
        return;
      }

      let totalDx = 0;
      let totalDy = 0;
      let latestAimX = player.x;
      let latestAimY = player.y;
      let abilityToUse: AbilityKey | null = null;
      let blockReq: boolean | null = null;
      let dodgeReq = false;
      let sprintReq = false;

      for (const input of queue) {
        totalDx += input.dx;
        totalDy += input.dy;
        latestAimX = input.aimX;
        latestAimY = input.aimY;
        if (input.abilityKey) abilityToUse = input.abilityKey;
        if (typeof input.block === 'boolean') blockReq = input.block;
        if (input.dodge) dodgeReq = true;
        if (input.sprint) sprintReq = true;
      }
      this.inputQueue.set(sessionId, []);

      // Guard: raising it starts the parry window; the client keeps pinging
      // while held, so a lost release can't leave the guard stuck up.
      if (blockReq !== null) {
        if (blockReq && !player.blocking) player.blockStartAt = now;
        player.blocking = blockReq;
        if (blockReq) player.lastBlockPing = now;
      } else if (player.blocking && now - player.lastBlockPing > 450) {
        player.blocking = false;
      }

      // Dodge roll: short burst with invulnerability frames.
      if (dodgeReq && now >= player.dodgeReadyAt && player.energy >= 15) {
        let ddx = totalDx, ddy = totalDy;
        if (Math.hypot(ddx, ddy) < 0.01) {
          ddx = player.direction === 'left' ? -1 : player.direction === 'right' ? 1 : 0;
          ddy = player.direction === 'up' ? -1 : player.direction === 'down' ? 1 : 0;
        }
        const dl = Math.hypot(ddx, ddy) || 1;
        const steps = 8;
        for (let i = 0; i < steps; i++) {
          const tx = clamp(player.x + (ddx / dl) * (150 / steps), 24, WORLD.width - 24);
          const ty = clamp(player.y + (ddy / dl) * (150 / steps), 24, WORLD.height - 24);
          if (!isBlocked(tx, player.y, 16)) player.x = tx;
          if (!isBlocked(player.x, ty, 16)) player.y = ty;
        }
        player.energy = clamp(player.energy - 15, 0, player.maxEnergy);
        player.iframesUntil = now + 380;
        player.dodgeReadyAt = now + 850;
        player.blocking = false;
        player.animState = 'dodge';
        totalDx = 0; totalDy = 0;
      }

      // Normalize movement + obstacle collision (axis-separated so you slide).
      const len = Math.sqrt(totalDx * totalDx + totalDy * totalDy);
      if (len > 0) {
        const nx = totalDx / len;
        const ny = totalDy / len;
        const dt = deltaMs / 1000;
        const sprinting = sprintReq && !player.blocking && player.energy > 4;
        if (sprinting) player.energy = clamp(player.energy - 11 * dt, 0, player.maxEnergy);
        const step = player.moveSpeed * slowFactorAt(player.x, player.y) * dt * (player.blocking ? 0.45 : sprinting ? 1.5 : 1);
        const tryX = clamp(player.x + nx * step, 24, WORLD.width - 24);
        const tryY = clamp(player.y + ny * step, 24, WORLD.height - 24);
        if (!isBlocked(tryX, player.y, 16)) player.x = tryX;
        if (!isBlocked(player.x, tryY, 16)) player.y = tryY;

        player.direction = Math.abs(nx) > Math.abs(ny)
          ? (nx > 0 ? 'right' : 'left')
          : (ny > 0 ? 'down' : 'up');
        player.animState = 'walk';
      } else if (player.animState === 'walk') {
        player.animState = 'idle';
      }

      // Ability handling
      if (abilityToUse === 'basic') {
        const results = this.combat.applyPlayerAttack(sessionId, latestAimX, latestAimY, this.state.players, this.state.enemies, now);
        results.forEach((r) => {
          this.broadcast(MSG.DAMAGE_EVENT, { targetId: r.targetId, sourceId: sessionId, amount: r.amount, isPlayer: r.isPlayer, crit: r.crit, combo: r.combo });
          if (r.killed && !r.isPlayer) {
            const enemyType = this.state.enemies.get(r.targetId)?.type ?? 'wisp';
            this.awardXp(sessionId, XP_PER_ENEMY_KILL[enemyType] ?? 10);
            this.grantKillLoot(sessionId, enemyType);
            this.broadcast(MSG.ENEMY_DIED, { enemyId: r.targetId, killerId: sessionId, enemyType });
          }
        });
      } else if (abilityToUse) {
        const results = this.combat.applyAbility(sessionId, abilityToUse, latestAimX, latestAimY, this.state.players, this.state.enemies, now);
        results.forEach((r) => {
          this.broadcast(MSG.DAMAGE_EVENT, { targetId: r.targetId, sourceId: sessionId, amount: r.amount, isPlayer: r.isPlayer });
          if (r.killed && !r.isPlayer) {
            const enemyType = this.state.enemies.get(r.targetId)?.type ?? 'wisp';
            this.awardXp(sessionId, XP_PER_ENEMY_KILL[enemyType] ?? 10);
            this.grantKillLoot(sessionId, enemyType);
            this.broadcast(MSG.ENEMY_DIED, { enemyId: r.targetId, killerId: sessionId, enemyType });
          }
        });
      }

      // Energy regen
      player.energy = clamp(player.energy + ENERGY_REGEN_PER_TICK, 0, player.maxEnergy);
    });

    // Respawn dead players
    this.state.players.forEach((player: PlayerSchema) => {
      if (!player.isAlive) {
        player.respawnTimer -= deltaMs;
        if (player.respawnTimer <= 0) {
          this.respawnPlayer(player);
        }
      }
    });

    // Threat escalation: "la máquina" presses harder as the realm endures —
    // and harder still under cover of night (+35% at deep night).
    this.enemyAI.setThreat(threatMultiplier(this.state.elapsedMs) * (1 + 0.35 * nightFactor(this.state.elapsedMs)));

    // Siege waves: hordes spawn at the edges and march on the sanctum.
    const wave = this.waves.maybeSpawn(this.state.elapsedMs, this.state.enemies, threatMultiplier(this.state.elapsedMs));
    if (wave > 0) this.broadcast(MSG.WAVE_STARTED, { wave });
    this.waves.cleanup(this.state.enemies);

    // Enemy AI tick (walls block creatures)
    const enemyDamage = this.enemyAI.tick(this.state.enemies, this.state.players, deltaMs, now, this.state.structures);
    enemyDamage.forEach((ev) => {
      if (ev.parried) {
        this.broadcast(MSG.PARRY, { playerId: ev.targetId, enemyId: ev.sourceId });
        return;
      }
      this.broadcast(MSG.DAMAGE_EVENT, {
        targetId: ev.targetId, sourceId: ev.sourceId, amount: ev.amount, isPlayer: true,
        blocked: ev.blocked, dodged: ev.dodged,
      });
    });

    // Kingdom soldiers: trained at barracks, they engage nearby creatures.
    const unitEvents = this.units.tick(this.state.units, this.state.structures, this.state.enemies, deltaMs, now);
    unitEvents.forEach((ev) => {
      this.broadcast(MSG.DAMAGE_EVENT, { targetId: ev.enemyId, sourceId: ev.ownerId, amount: ev.amount, isPlayer: false });
      if (ev.killed) {
        // Half XP for the barracks owner — the kingdom fights for you.
        this.awardXp(ev.ownerId, Math.ceil((XP_PER_ENEMY_KILL[ev.enemyType] ?? 10) / 2));
        this.grantKillLoot(ev.ownerId, ev.enemyType);
        this.broadcast(MSG.ENEMY_DIED, { enemyId: ev.enemyId, killerId: ev.ownerId, enemyType: ev.enemyType });
      }
    });

    // Friendly unit AI: barracks train soldiers that defend the realm.
    const unitDamage = this.units.tick(this.state.units, this.state.structures, this.state.enemies, deltaMs, now);
    unitDamage.forEach((ev) => {
      this.broadcast(MSG.DAMAGE_EVENT, { targetId: ev.enemyId, sourceId: ev.ownerId, amount: ev.amount, isPlayer: false });
      if (ev.killed) {
        if (this.state.players.has(ev.ownerId)) this.awardXp(ev.ownerId, XP_PER_ENEMY_KILL[ev.enemyType] ?? 10);
        this.broadcast(MSG.ENEMY_DIED, { enemyId: ev.enemyId, killerId: ev.ownerId, enemyType: ev.enemyType });
      }
    });

    // Sanctuary tick
    tickSanctuaries(this.state.sanctuaries, this.state.players, deltaMs);

    // Structures torn down by the siege collapse and leave the world.
    const fallen: Array<{ id: string; type: string; x: number; y: number }> = [];
    this.state.structures.forEach((s: StructureSchema, id: string) => {
      if (s.hp <= 0) fallen.push({ id, type: s.type, x: s.x, y: s.y });
    });
    for (const f of fallen) {
      this.state.structures.delete(f.id);
      this.broadcast(MSG.STRUCTURE_DESTROYED, { type: f.type, x: f.x, y: f.y });
    }

    // World tick: resource respawns + structure effects (campfire heal)
    this.world.tickResources(this.state.resources, deltaMs);
    this.world.tickStructures(this.state.structures, this.state.players);
  }

  private respawnPlayer(player: PlayerSchema) {
    const classDef = CLASS_DEFINITIONS[player.classKey as PlayerClass];
    player.hp = player.maxHp || classDef?.stats.maxHp || 100;
    player.energy = player.maxEnergy || classDef?.stats.maxEnergy || 100;
    // Forward respawn at the nearest shelter, else the sanctum glade.
    const shelter = this.nearestShelter(player.x, player.y);
    const spawn = shelter
      ? { x: shelter.x + (Math.random() - 0.5) * 70, y: shelter.y + (Math.random() - 0.5) * 70 }
      : sanctumSpawn();
    player.x = spawn.x;
    player.y = spawn.y;
    player.isAlive = true;
    player.animState = 'idle';
    player.respawnTimer = 0;
    this.broadcast(MSG.PLAYER_RESPAWNED, { playerId: player.id });
  }

  /** Combat feeds the kingdom: each creature drops its signature resource. */
  private grantKillLoot(sessionId: string, enemyType: string) {
    const p = this.state.players.get(sessionId);
    if (!p) return;
    const drop = enemyType === 'bramble_beast' ? 'wood' : enemyType === 'rune_imp' ? 'rune_shard' : 'essence';
    if (drop === 'wood') p.wood += 1;
    else if (drop === 'rune_shard') p.runeShard += 1;
    else p.essence += 1;
    const client = this.clients.find((c) => c.sessionId === sessionId);
    client?.send(MSG.RESOURCE_GAINED, { type: drop, amount: 1, loot: true });
  }

  private nearestShelter(x: number, y: number): StructureSchema | null {
    let best: StructureSchema | null = null;
    let bestD = Infinity;
    this.state.structures.forEach((s: StructureSchema) => {
      if (s.type !== 'shelter') return;
      const d = distance(x, y, s.x, s.y);
      if (d < bestD) { bestD = d; best = s; }
    });
    return best;
  }

  private awardXp(sessionId: string, amount: number) {
    const player = this.state.players.get(sessionId);
    if (!player) return;
    player.xp += amount;
    this.xpAccumulated.set(sessionId, (this.xpAccumulated.get(sessionId) ?? 0) + amount);
    const client = this.clients.find((c) => c.sessionId === sessionId);
    client?.send(MSG.XP_GAINED, { playerId: sessionId, amount, total: player.xp });

    // Level up: small permanent stat bump + full heal.
    const newLevel = levelFromXp(player.xp);
    if (newLevel > player.level) {
      player.perkPoints += newLevel - player.level;
      player.level = newLevel;
      player.maxHp += 10;
      player.maxEnergy += 5;
      player.attackDamage += 2;
      player.hp = player.maxHp;
      player.energy = player.maxEnergy;
      client?.send(MSG.LEVEL_UP, { playerId: sessionId, level: newLevel });
    }
  }

  private async endMatch(reason: string) {
    if (!this.state.matchActive) return;
    this.state.matchActive = false;
    const endedAt = new Date();

    const playerSummary: Record<string, { alias: string; xp: number; userId: string | null }> = {};
    this.state.players.forEach((p: PlayerSchema, sid: string) => {
      playerSummary[sid] = {
        alias: p.alias,
        xp: this.xpAccumulated.get(sid) ?? 0,
        userId: this.playerUserIds.get(sid) ?? null,
      };
    });

    await persistMatchResult({
      roomId: this.roomId,
      mode: 'realm',
      winnerUserId: null,
      startedAt: this.startedAt,
      endedAt,
      metadata: { reason, players: playerSummary },
    });

    for (const info of Object.values(playerSummary)) {
      if (!info.userId) continue;
      await incrementPlayerStats(info.userId, {
        games_played: 1,
        monsters_defeated: 0,
        total_xp: info.xp,
      });
      await updateCharacterXp(info.userId, info.xp);
    }
  }
}
