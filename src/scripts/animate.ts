import { Script, Vec3 } from 'playcanvas';

/**
 * Simple animation without code, like A-Frame's `animation` component: moves, turns or scales the
 * entity from its current value to `to`, over `dur` milliseconds.
 *
 * Use in index.html:
 *   <pc-script-instance name="animate" property="rotation" to="0 360 0" dur="8000" loop></pc-script-instance>
 *
 * property: position | rotation | scale (local, rotation in degrees)
 * to:       target value as "x y z"
 * dur:      duration in milliseconds
 * loop:     start again from the beginning when done
 * yoyo:     run back and forth (with loop)
 * easing:   linear | ease-in-out
 */
export class Animate extends Script {
    static scriptName = 'animate';

    /** @attribute */
    property = 'position';

    /** @attribute */
    to = new Vec3();

    /** @attribute */
    dur = 1000;

    /** @attribute */
    loop = false;

    /** @attribute */
    yoyo = false;

    /** @attribute */
    easing = 'ease-in-out';

    private from = new Vec3();

    private elapsed = 0;

    private forward = true;

    private current = new Vec3();

    initialize() {
        this.from.copy(this.read());
    }

    update(dt: number) {
        if (this.dur <= 0) return;
        this.elapsed += dt * 1000;
        let t = Math.min(this.elapsed / this.dur, 1);
        if (this.easing === 'ease-in-out') t = t * t * (3 - 2 * t);
        const [a, b] = this.forward ? [this.from, this.to] : [this.to, this.from];
        this.current.lerp(a, b, t);
        this.write(this.current);
        if (this.elapsed < this.dur) return;
        if (!this.loop) {
            this.enabled = false;
            return;
        }
        this.elapsed = 0;
        if (this.yoyo) this.forward = !this.forward;
    }

    private read(): Vec3 {
        if (this.property === 'rotation') return this.entity.getLocalEulerAngles();
        if (this.property === 'scale') return this.entity.getLocalScale();
        return this.entity.getLocalPosition();
    }

    private write(v: Vec3) {
        if (this.property === 'rotation') this.entity.setLocalEulerAngles(v);
        else if (this.property === 'scale') this.entity.setLocalScale(v);
        else this.entity.setLocalPosition(v);
    }
}
