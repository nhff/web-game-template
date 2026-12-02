import { Script } from 'playcanvas';

import { material, part } from '../game/scene-tools';

/** Height of the seat's top above the ground */
const MOTO_SEAT = 0.85;

/**
 * A motorcycle built from primitives, pointing along the entity's -z. See src/game/vehicles.ts for
 * how the ball rides it.
 *
 * Use in index.html:
 *   <pc-entity name="moto" position="6.2 0 9"><pc-script><pc-script-instance name="motorcycle"></pc-script-instance></pc-script></pc-entity>
 */
export class Motorcycle extends Script {
    static scriptName = 'motorcycle';

    initialize() {
        const e = this.entity;
        const id = 'moto';
        const paint = material('#d62828');
        const black = material('#1c1c1c');
        const chrome = material('#c8ccd2');
        // Wheels: a torus lies flat around y, so it is turned upright into the y-z plane
        for (const z of [-0.62, 0.62]) {
            part(e, 'torus', [0, 0.34, z], [0.62, 0.55, 0.62], black, { rot: [0, 0, 90], id });
            part(e, 'cylinder', [0, 0.34, z], [0.3, 0.14, 0.3], chrome, { rot: [0, 0, 90] });
        }
        // Engine, tank, seat and rear fender
        part(e, 'box', [0, 0.42, 0.02], [0.34, 0.34, 0.5], chrome, { id });
        part(e, 'box', [0, 0.72, -0.22], [0.36, 0.26, 0.5], paint, { id });
        part(e, 'box', [0, MOTO_SEAT - 0.06, 0.28], [0.32, 0.12, 0.6], black, { id });
        part(e, 'box', [0, 0.66, 0.62], [0.26, 0.06, 0.45], paint, { rot: [-12, 0, 0], id });
        // Exhaust along the right side
        part(e, 'cylinder', [0.22, 0.3, 0.35], [0.1, 0.7, 0.1], chrome, { rot: [80, 0, 0] });
        // Fork, handlebar and headlight
        part(e, 'box', [0, 0.62, -0.58], [0.06, 0.62, 0.06], chrome, { rot: [-20, 0, 0], id });
        part(e, 'box', [0, 0.98, -0.5], [0.7, 0.05, 0.05], black, { id });
        part(e, 'cylinder', [0, 0.82, -0.72], [0.16, 0.08, 0.16], material('#fff6c0', { emissive: '#b8a860' }), {
            rot: [90, 0, 0]
        });
    }
}
