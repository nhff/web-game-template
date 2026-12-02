import { Script } from 'playcanvas';
import type { Entity } from 'playcanvas';

import { CAFE, shapeContains } from '../game/level';
import { revealGroups } from '../game/scene-tools';

import type { BallController } from './ball-controller';

/**
 * Shows the inside of a room while the ball is in it: the parts that hide the room from the
 * camera (see `revealable` in scene-tools) dither away, and come back when the ball leaves.
 *
 * Use in index.html, on the entity with the ballController:
 *   <pc-script-instance name="roomReveal" seen="0.1"></pc-script-instance>
 */
export class RoomReveal extends Script {
    static scriptName = 'roomReveal';

    /**
     * How much of the hiding parts stays visible while the room is shown, from 0 to 1.
     *
     * @attribute
     */
    seen = 0.1;

    /**
     * How fast the parts fade, in full fades per second.
     *
     * @attribute
     */
    speed = 3;

    private ctrl: BallController | null = null;

    private alpha = new Map<string, number>();

    postInitialize() {
        this.ctrl = ((this.entity as Entity).script?.get('ballController') as BallController | null) ?? null;
    }

    /** The rooms the ball is in now */
    private inside(): Set<string> {
        const rooms = new Set<string>();
        const c = this.ctrl;
        if (!c) return rooms;
        const p = this.entity.getPosition();
        // Inside the walls, or in the doorway; not outside against the front wall
        const r = CAFE.r;
        const room = { ...r, x1: r.x1 - CAFE.wall };
        const doorway = { x0: r.x1 - CAFE.wall, x1: r.x1 + 0.4, z0: CAFE.door.z0, z1: CAFE.door.z1 };
        const inCafe =
            shapeContains({ kind: 'rect', r: room }, p.x, p.z) || shapeContains({ kind: 'rect', r: doorway }, p.x, p.z);
        if (c.level === 'street' && inCafe) rooms.add('cafe');
        if (c.level === 'sewer' || c.ladder?.bottom.level === 'sewer') rooms.add('sewer');
        return rooms;
    }

    update(dt: number) {
        const rooms = this.inside();
        for (const [group, materials] of revealGroups) {
            const target = rooms.has(group) ? this.seen : 1;
            const current = this.alpha.get(group) ?? 1;
            if (current === target) continue;
            const step = this.speed * dt;
            const next = Math.abs(target - current) <= step ? target : current + Math.sign(target - current) * step;
            this.alpha.set(group, next);
            for (const m of materials) {
                m.alphaDither = next;
                m.update();
            }
        }
    }
}
