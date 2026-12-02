import { Script } from 'playcanvas';

/**
 * Turns the entity around its own axes, in degrees per second.
 *
 * Use in index.html:
 *   <pc-script><pc-script-instance name="rotate" speed="45"></pc-script-instance></pc-script>
 */
export class Rotate extends Script {
    static scriptName = 'rotate';

    /**
     * Degrees per second around the y axis.
     *
     * @attribute
     */
    speed = 30;

    /**
     * Extra tilt in degrees per second around x and z, as "x z".
     *
     * @attribute
     */
    wobble = 0;

    update(dt: number) {
        this.entity.rotate(this.wobble * dt, this.speed * dt, this.wobble * dt);
    }
}
