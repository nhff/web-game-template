import { Quat, Script, Vec3 } from 'playcanvas';
import type { Entity } from 'playcanvas';

import { BALL_RADIUS, COLLIDERS, FOUNTAIN, LADDERS, LEVEL_Y, SEATS, hitText, shapeContains } from '../game/level';
import type { Collider, Ladder, LevelId, Seat, Text } from '../game/level';
import { material } from '../game/scene-tools';
import { VEHICLES } from '../game/vehicles';
import type { VehicleDef } from '../game/vehicles';

export type BallState = 'free' | 'seat' | 'ladder' | 'hop' | 'drive';

/** A vehicle in the scene: its description, its entity, where it stands and which way it points */
export interface Vehicle {
    def: VehicleDef;
    entity: Entity;
    pos: Vec3;
    /** Radians around y; 0 points along -z, away from the camera */
    yaw: number;
}

/** Something the ball did that the narrator should tell, with an optional arrow direction */
export interface BallEvent {
    text: Text;
    prio: number;
    dir?: Vec3;
}

const ARROWS: Record<string, [number, number]> = {
    ArrowLeft: [-1, 0],
    ArrowRight: [1, 0],
    ArrowUp: [0, -1],
    ArrowDown: [0, 1]
};

/**
 * Rolls the ball with the arrow keys, keeps it out of walls and furniture, sits it down on chairs,
 * tables and the bench when it rests beside them, and climbs ladders with the space bar.
 * Fires 'ball:event' with a {@link BallEvent} for collisions, seats and ladders.
 *
 * Start somewhere else with ?at=x,z or ?at=x,z,level in the URL (level: street, roof, sewer, or
 * fountain for the fountain's basin).
 *
 * Use in index.html:
 *   <pc-script-instance name="ballController" max-speed="4.5"></pc-script-instance>
 */
export class BallController extends Script {
    static scriptName = 'ballController';

    /**
     * Top speed in metres per second.
     *
     * @attribute
     */
    maxSpeed = 4.5;

    /**
     * Acceleration while an arrow key is held, in metres per second squared.
     *
     * @attribute
     */
    accel = 14;

    /**
     * Climbing speed on ladders, in metres per second.
     *
     * @attribute
     */
    climbSpeed = 1.6;

    /** The vehicles found in the scene (see src/game/vehicles.ts), and the one the ball is in */
    vehicles: Vehicle[] = [];

    riding: Vehicle | null = null;

    /** Whether the ball is in the fountain's basin, in the water */
    inFountain = false;

    level: LevelId = 'street';

    state: BallState = 'free';

    /** Position on the ground of the current level; y is the ball's centre */
    pos = new Vec3(0, 0, 11);

    vel = new Vec3();

    seat: Seat | null = null;

    ladder: Ladder | null = null;

    /** 0 at the bottom of the ladder, 1 at the top */
    ladderT = 0;

    /** Direction of the last climbing step: 1 up, -1 down */
    private climbDir = 0;

    private keys = new Set<string>();

    private pressed = new Set<string>();

    /** Which way the ball came from when it sat down, to get off on that side again */
    private sitFrom = new Vec3(0, 0, 1);

    private hop: { from: Vec3; to: Vec3; t: number; then: () => void } | null = null;

    private hitCooldown = new Map<string, number>();

    private rot = new Quat();

    private spin = new Quat();

    private axis = new Vec3();

    initialize() {
        const m = material('#ff5a36', { emissive: '#3a0d00' });
        if (this.entity.render) this.entity.render.material = m;

        const at = new URLSearchParams(location.search).get('at');
        if (at) {
            const [x, z, level] = at.split(',');
            this.pos.set(Number(x), 0, Number(z));
            if (level === 'roof' || level === 'sewer' || level === 'street') this.level = level;
            if (level === 'fountain') this.inFountain = true;
        }

        // Space and Control both act (ladders, vehicles, the fountain); in the exam mode space
        // types, so only Control acts there (the exam takes the space key before this sees it)
        const code = (e: KeyboardEvent) => (e.code === 'ControlLeft' || e.code === 'ControlRight' ? 'Space' : e.code);
        const down = (e: KeyboardEvent) => {
            const c = code(e);
            if (!(c in ARROWS) && c !== 'Space') return;
            e.preventDefault();
            if (!this.keys.has(c)) this.pressed.add(c);
            this.keys.add(c);
        };
        const up = (e: KeyboardEvent) => this.keys.delete(code(e));
        const blur = () => this.keys.clear();
        window.addEventListener('keydown', down);
        window.addEventListener('keyup', up);
        window.addEventListener('blur', blur);
        this.on('destroy', () => {
            window.removeEventListener('keydown', down);
            window.removeEventListener('keyup', up);
            window.removeEventListener('blur', blur);
        });
        this.place();
    }

    postInitialize() {
        for (const def of VEHICLES) {
            const entity = this.app.root.findByName(def.entity) as Entity | null;
            if (!entity) continue;
            const yaw = (entity.getEulerAngles().y * Math.PI) / 180;
            this.vehicles.push({ def, entity, pos: entity.getPosition().clone(), yaw });
        }
    }

    /** The parked vehicle the ball stands next to, if any */
    nearVehicle(): Vehicle | null {
        if (this.state !== 'free' || this.level !== 'street' || this.inFountain) return null;
        for (const v of this.vehicles) {
            const shape = { kind: 'oriented' as const, x: v.pos.x, z: v.pos.z, yaw: v.yaw, r: v.def.reach };
            if (shapeContains(shape, this.pos.x, this.pos.z)) return v;
        }
        return null;
    }

    /** Whether space would climb into the fountain (1), out of it (-1), or neither (0) */
    fountainAction(): 1 | -1 | 0 {
        if (this.state !== 'free' || this.level !== 'street') return 0;
        if (this.inFountain) return -1;
        const d = Math.hypot(this.pos.x - FOUNTAIN.x, this.pos.z - FOUNTAIN.z);
        return d < FOUNTAIN.r + BALL_RADIUS + 0.4 ? 1 : 0;
    }

    /** The arrow keys held, as x (right) and z (towards the camera) */
    input(): [number, number] {
        let x = 0;
        let z = 0;
        for (const k of this.keys) {
            const a = ARROWS[k];
            if (a) {
                x += a[0];
                z += a[1];
            }
        }
        const len = Math.hypot(x, z);
        return len > 0 ? [x / len, z / len] : [0, 0];
    }

    get speed() {
        return Math.hypot(this.vel.x, this.vel.z);
    }

    /** Ladders whose end the ball stands at on its current level */
    nearLadder(): { ladder: Ladder; atTop: boolean } | null {
        for (const ladder of LADDERS) {
            for (const atTop of [false, true]) {
                const end = atTop ? ladder.top : ladder.bottom;
                if (end.level === this.level && Math.hypot(this.pos.x - end.x, this.pos.z - end.z) < 0.75)
                    return { ladder, atTop };
            }
        }
        return null;
    }

    update(dt: number) {
        dt = Math.min(dt, 0.05);
        const [ix, iz] = this.input();
        const space = this.pressed.has('Space');
        const arrowPressed = [...this.pressed].some((k) => k in ARROWS);
        this.pressed.clear();
        for (const [k, v] of this.hitCooldown) this.hitCooldown.set(k, v - dt);

        switch (this.state) {
            case 'free':
                if (space) {
                    const near = this.nearLadder();
                    if (near) {
                        this.grabLadder(near.ladder, near.atTop);
                        break;
                    }
                    const vehicle = this.nearVehicle();
                    if (vehicle) {
                        this.getIn(vehicle);
                        break;
                    }
                    const seat = this.nearSeat();
                    if (seat) {
                        this.sit(seat);
                        break;
                    }
                    if (this.fountainAction() !== 0) {
                        this.climbFountain();
                        break;
                    }
                }
                this.roll(dt, ix, iz);
                break;
            case 'seat':
                // Off with an arrow key, towards it; or with the action key, back where it came from
                if (arrowPressed && (ix !== 0 || iz !== 0)) this.leaveSeat(ix, iz);
                else if (space) this.leaveSeat(this.sitFrom.x, this.sitFrom.z);
                break;
            case 'ladder':
                this.climb(dt, iz);
                break;
            case 'hop':
                this.updateHop(dt);
                break;
            case 'drive':
                if (space) this.getOut();
                else this.drive(dt, ix, iz);
                break;
        }
        this.place();
    }

    private roll(dt: number, ix: number, iz: number, maxSpeed = this.maxSpeed, spin = true) {
        const v = this.vel;
        if (ix !== 0 || iz !== 0) {
            v.x += ix * this.accel * dt;
            v.z += iz * this.accel * dt;
            // Steer: damp the part of the velocity that goes against the keys
            const along = v.x * ix + v.z * iz;
            v.x += (ix * along - v.x) * Math.min(1, 3 * dt);
            v.z += (iz * along - v.z) * Math.min(1, 3 * dt);
        } else {
            const f = Math.exp(-3.5 * dt);
            v.x *= f;
            v.z *= f;
        }
        const s = this.speed;
        if (s > maxSpeed) v.mulScalar(maxSpeed / s);
        if (s < 0.02 && ix === 0 && iz === 0) v.set(0, 0, 0);

        this.pos.x += v.x * dt;
        this.pos.z += v.z * dt;
        this.collide();

        // Roll: spin around the axis perpendicular to the motion
        const dist = this.speed * dt;
        if (spin && dist > 1e-5) {
            this.axis.set(v.z, 0, -v.x).normalize();
            this.spin.setFromAxisAngle(this.axis, (dist / BALL_RADIUS) * (180 / Math.PI));
            this.rot.mul2(this.spin, this.rot);
        }
    }

    /**
     * Pushes the ball out of everything it overlaps. While it drives, the vehicle's body is
     * checked instead, as circles along its length.
     */
    private collide() {
        const v = this.riding;
        const r = v ? v.def.radius : BALL_RADIUS;
        const offsets = v ? v.def.samples : [0];
        const fx = v ? -Math.sin(v.yaw) : 0;
        const fz = v ? -Math.cos(v.yaw) : 0;
        if (this.inFountain) {
            this.collideInFountain();
            return;
        }
        const colliders = this.colliders();
        for (let pass = 0; pass < 3; pass++) {
            for (const o of offsets) {
                for (const c of colliders) {
                    if (c.level !== this.level) continue;
                    const px = this.pos.x + fx * o;
                    const pz = this.pos.z + fz * o;
                    let nx = 0;
                    let nz = 0;
                    let depth = 0;
                    if (c.kind === 'circle') {
                        const dx = px - c.x;
                        const dz = pz - c.z;
                        const d = Math.hypot(dx, dz);
                        if (d >= r + c.r) continue;
                        [nx, nz] = d > 1e-6 ? [dx / d, dz / d] : [0, 1];
                        depth = r + c.r - d;
                    } else {
                        const b = c.r;
                        const cx = Math.max(b.x0, Math.min(px, b.x1));
                        const cz = Math.max(b.z0, Math.min(pz, b.z1));
                        const dx = px - cx;
                        const dz = pz - cz;
                        const d = Math.hypot(dx, dz);
                        if (d >= r) continue;
                        if (d > 1e-6) {
                            [nx, nz] = [dx / d, dz / d];
                            depth = r - d;
                        } else {
                            // Centre inside the box: push out the shortest way
                            const out = [
                                [px - b.x0, -1, 0],
                                [b.x1 - px, 1, 0],
                                [pz - b.z0, 0, -1],
                                [b.z1 - pz, 0, 1]
                            ].sort((p, q) => p[0] - q[0])[0];
                            [nx, nz] = [out[1], out[2]];
                            depth = out[0] + r;
                        }
                    }
                    this.pos.x += nx * depth;
                    this.pos.z += nz * depth;
                    const vn = this.vel.x * nx + this.vel.z * nz;
                    if (vn < 0) {
                        if (pass === 0 && c.hit && -vn > 1.3 && (this.hitCooldown.get(c.hit.es) ?? 0) <= 0) {
                            this.hitCooldown.set(c.hit.es, 1.5);
                            this.fireEvent(hitText(c.hit), 60, new Vec3(-nx, 0, -nz));
                        }
                        // Bounce a little off what it hit
                        this.vel.x -= nx * vn * 1.35;
                        this.vel.z -= nz * vn * 1.35;
                    }
                }
            }
        }
    }

    /** In the basin, the rim keeps the ball in and the column stands in the middle */
    private collideInFountain() {
        const dx = this.pos.x - FOUNTAIN.x;
        const dz = this.pos.z - FOUNTAIN.z;
        const d = Math.hypot(dx, dz);
        const nx = d > 1e-6 ? dx / d : 0;
        const nz = d > 1e-6 ? dz / d : 1;
        const outer = FOUNTAIN.inner - BALL_RADIUS;
        const inner = FOUNTAIN.column + BALL_RADIUS;
        let push = 0;
        if (d > outer) push = outer - d;
        else if (d < inner) push = inner - d;
        if (push === 0) return;
        this.pos.x += nx * push;
        this.pos.z += nz * push;
        // Slide along the rim or the column
        const vn = this.vel.x * nx + this.vel.z * nz;
        if (Math.sign(vn) === -Math.sign(push)) {
            this.vel.x -= nx * vn;
            this.vel.z -= nz * vn;
        }
    }

    /** Climbs over the rim into the fountain, or out of it */
    private climbFountain() {
        this.vel.set(0, 0, 0);
        const dx = this.pos.x - FOUNTAIN.x;
        const dz = this.pos.z - FOUNTAIN.z;
        const d = Math.hypot(dx, dz);
        // Out towards where the ball sits, or towards us from the middle
        const [nx, nz] = d > 0.05 ? [dx / d, dz / d] : [0, 1];
        if (!this.inFountain) {
            const to = new Vec3(FOUNTAIN.x + nx * 0.6, FOUNTAIN.water - 0.15, FOUNTAIN.z + nz * 0.6);
            this.startHop(to, () => {
                this.inFountain = true;
                this.pos.set(to.x, 0, to.z);
                this.state = 'free';
            });
        } else {
            this.inFountain = false;
            const keep = this.pos.clone();
            const out = FOUNTAIN.r + BALL_RADIUS + 0.25;
            this.pos.set(FOUNTAIN.x + nx * out, 0, FOUNTAIN.z + nz * out);
            this.collide();
            const to = new Vec3(this.pos.x, BALL_RADIUS, this.pos.z);
            this.pos.copy(keep);
            this.startHop(to, () => {
                this.state = 'free';
            });
        }
    }

    /** The level's colliders, plus every parked vehicle */
    private colliders(): Collider[] {
        const list = [...COLLIDERS];
        for (const v of this.vehicles) {
            if (v === this.riding) continue;
            const fx = -Math.sin(v.yaw);
            const fz = -Math.cos(v.yaw);
            for (const o of v.def.samples) {
                list.push({
                    kind: 'circle',
                    x: v.pos.x + fx * o,
                    z: v.pos.z + fz * o,
                    r: v.def.radius,
                    level: 'street',
                    hit: v.def.hit
                });
            }
        }
        return list;
    }

    private getIn(v: Vehicle) {
        this.vel.set(0, 0, 0);
        this.fireEvent(v.def.getIn, 50, new Vec3(0, 1, 0));
        this.startHop(new Vec3(v.pos.x, v.def.seat, v.pos.z), () => {
            this.riding = v;
            this.pos.set(v.pos.x, 0, v.pos.z);
            this.state = 'drive';
        });
    }

    private getOut() {
        const v = this.riding!;
        this.vel.set(0, 0, 0);
        this.riding = null;
        this.state = 'free';
        // Get out on the vehicle's left side, or its right if something is in the way
        const keep = this.pos.clone();
        const left = new Vec3(-Math.cos(v.yaw), 0, Math.sin(v.yaw));
        let landing = keep.clone();
        for (const side of [1, -1]) {
            this.pos.set(keep.x + left.x * side * v.def.exit, 0, keep.z + left.z * side * v.def.exit);
            this.collide();
            landing = this.pos.clone();
            if (Math.hypot(landing.x - keep.x, landing.z - keep.z) > v.def.exit * 0.8) break;
        }
        this.pos.copy(keep);
        this.fireEvent(v.def.getOut, 50, new Vec3(landing.x - keep.x, -0.6, landing.z - keep.z).normalize());
        this.startHop(new Vec3(landing.x, BALL_RADIUS, landing.z), () => {
            this.state = 'free';
        });
    }

    private drive(dt: number, ix: number, iz: number) {
        const v = this.riding!;
        // The vehicle turns smoothly towards where it is going
        if (this.speed > 0.3) {
            const target = Math.atan2(-this.vel.x, -this.vel.z);
            let d = target - v.yaw;
            d = Math.atan2(Math.sin(d), Math.cos(d));
            v.yaw += d * Math.min(1, 8 * dt);
        }
        this.roll(dt, ix, iz, v.def.speed, false);
        v.pos.set(this.pos.x, 0, this.pos.z);
        v.entity.setPosition(v.pos);
        v.entity.setEulerAngles(0, (v.yaw * 180) / Math.PI, 0);
    }

    /** The chair, table or bench the ball stands beside, nearest first */
    nearSeat(): Seat | null {
        if (this.state !== 'free' || this.level !== 'street' || this.inFountain) return null;
        let best: Seat | null = null;
        let bestD = Infinity;
        for (const s of SEATS) {
            if (!shapeContains(s.area, this.pos.x, this.pos.z)) continue;
            if (s.exclude && shapeContains(s.exclude, this.pos.x, this.pos.z)) continue;
            const d = Math.hypot(this.pos.x - s.x, this.pos.z - s.z) - (s.kind === 'table' ? 0.6 : 0);
            if (d < bestD) {
                best = s;
                bestD = d;
            }
        }
        return best;
    }

    private sit(seat: Seat) {
        this.vel.set(0, 0, 0);
        this.sitFrom.set(this.pos.x - seat.x, 0, this.pos.z - seat.z);
        if (this.sitFrom.length() < 0.01) this.sitFrom.set(0, 0, 1);
        this.sitFrom.normalize();
        this.fireEvent(seat.enter, 50, new Vec3(0, 1, 0));
        this.startHop(new Vec3(seat.x, seat.top + BALL_RADIUS, seat.z), () => {
            this.state = 'seat';
            this.seat = seat;
        });
    }

    private leaveSeat(ix: number, iz: number) {
        const seat = this.seat!;
        this.fireEvent(seat.leave, 50, new Vec3(ix, -0.6, iz).normalize());
        this.seat = null;
        // Land beside the seat in the direction of the key, then let collisions settle it
        const reach = seat.kind === 'table' ? 1.0 : 0.75;
        const landing = new Vec3(seat.x + ix * reach, BALL_RADIUS, seat.z + iz * reach);
        const keep = this.pos.clone();
        this.pos.set(landing.x, 0, landing.z);
        this.collide();
        landing.x = this.pos.x;
        landing.z = this.pos.z;
        this.pos.copy(keep);
        this.startHop(landing, () => {
            this.state = 'free';
            this.vel.set(ix * 1.2, 0, iz * 1.2);
        });
    }

    private startHop(to: Vec3, then: () => void) {
        const from = this.entity.getPosition().clone();
        this.state = 'hop';
        this.hop = { from, to, t: 0, then };
    }

    private updateHop(dt: number) {
        const hop = this.hop!;
        hop.t = Math.min(1, hop.t + dt / 0.4);
        this.pos.lerp(hop.from, hop.to, hop.t);
        this.pos.y += Math.sin(hop.t * Math.PI) * 0.6;
        if (hop.t >= 1) {
            this.hop = null;
            this.pos.copy(hop.to);
            hop.then();
        }
    }

    private grabLadder(ladder: Ladder, atTop: boolean) {
        this.vel.set(0, 0, 0);
        this.ladder = ladder;
        this.ladderT = atTop ? 1 : 0;
        this.climbDir = 0;
        this.state = 'ladder';
        // Step from where the ball stands onto the ladder
        const y = this.ladderY();
        const from = this.entity.getPosition().clone();
        this.state = 'hop';
        this.hop = {
            from,
            to: new Vec3(ladder.x, y, ladder.z),
            t: 0,
            then: () => {
                this.state = 'ladder';
            }
        };
        this.fireEvent(atTop ? ladder.down : ladder.up, 50, new Vec3(0, atTop ? -1 : 1, 0));
        this.climbDir = atTop ? -1 : 1;
    }

    private ladderY() {
        const l = this.ladder!;
        const y0 = LEVEL_Y[l.bottom.level] + BALL_RADIUS;
        const y1 = LEVEL_Y[l.top.level] + BALL_RADIUS;
        return y0 + (y1 - y0) * this.ladderT;
    }

    private climb(dt: number, iz: number) {
        const l = this.ladder!;
        if (iz === 0) return;
        const dir = iz < 0 ? 1 : -1;
        if (dir !== this.climbDir) {
            this.climbDir = dir;
            this.fireEvent(dir > 0 ? l.up : l.down, 50, new Vec3(0, dir, 0));
        }
        const height = LEVEL_Y[l.top.level] - LEVEL_Y[l.bottom.level];
        this.ladderT += (dir * this.climbSpeed * dt) / height;
        this.pos.set(l.x, this.ladderY(), l.z);
        if (this.ladderT >= 1 || this.ladderT <= 0) {
            const atTop = this.ladderT >= 1;
            const end = atTop ? l.top : l.bottom;
            this.ladderT = atTop ? 1 : 0;
            this.level = end.level;
            this.ladder = null;
            this.fireEvent(atTop ? l.arriveTop : l.arriveBottom, 55);
            this.startHop(new Vec3(end.x, LEVEL_Y[end.level] + BALL_RADIUS, end.z), () => {
                this.state = 'free';
                // Step a little away from the ladder, so space doesn't grab it again by accident
                this.vel
                    .set(end.x - l.x, 0, end.z - l.z)
                    .normalize()
                    .mulScalar(1.2);
            });
        }
    }

    /** Moves the entity to the simulated position */
    private place() {
        let y = this.pos.y;
        if (this.state === 'free') y = this.inFountain ? FOUNTAIN.water - 0.15 : LEVEL_Y[this.level] + BALL_RADIUS;
        else if (this.state === 'seat' && this.seat) y = this.seat.top + BALL_RADIUS;
        else if (this.state === 'drive' && this.riding) y = this.riding.def.seat;
        this.pos.y = y;
        this.entity.setPosition(this.pos.x, y, this.pos.z);
        this.entity.setRotation(this.rot);
    }

    private fireEvent(text: Text, prio: number, dir?: Vec3) {
        const ev: BallEvent = { text, prio, dir };
        this.entity.fire('ball:event', ev);
    }
}
