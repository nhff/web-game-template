import { Script } from 'playcanvas';

import { material, part } from '../game/scene-tools';
import { CAR_SIZE } from '../game/vehicles';

/**
 * A small car built from primitives, pointing along the entity's -z. See src/game/vehicles.ts for
 * how the ball drives it.
 *
 * Use in index.html:
 *   <pc-entity name="car" position="2.9 0 6"><pc-script><pc-script-instance name="carModel"></pc-script-instance></pc-script></pc-entity>
 */
export class CarModel extends Script {
    static scriptName = 'carModel';

    initialize() {
        const e = this.entity;
        const id = 'car';
        const w = CAR_SIZE.halfWidth;
        const l = CAR_SIZE.halfLength;
        part(e, 'box', [0, 0.65, 0], [w * 2, 0.7, l * 2], material('#c0392b'), { id });
        part(e, 'box', [0, 1.27, 0.1], [w * 2 - 0.3, 0.55, 2], material('#8fb3cf'), { id });
        const tyre = material('#1e1e1e');
        for (const x of [-w, w]) {
            for (const z of [-l + 0.7, l - 0.7])
                part(e, 'cylinder', [x, 0.3, z], [0.6, 0.25, 0.6], tyre, { rot: [0, 0, 90] });
        }
        const head = material('#fff6c0', { emissive: '#887a40' });
        const tail = material('#ff3b30', { emissive: '#601010' });
        for (const x of [-w + 0.3, w - 0.3]) {
            part(e, 'box', [x, 0.75, -l - 0.01], [0.3, 0.15, 0.04], head, { shadows: false });
            part(e, 'box', [x, 0.75, l + 0.01], [0.3, 0.15, 0.04], tail, { shadows: false });
        }
    }
}
