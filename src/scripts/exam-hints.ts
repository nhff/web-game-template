import { Entity, Script, Vec3 } from 'playcanvas';

import { exam, markup } from '../game/exam';
import { AREAS, FOUNTAIN, JUNCTION, LADDERS, LEVEL_Y, SEATS, ZONES } from '../game/level';
import type { LevelId, Shape, Text } from '../game/level';
import { overlayLayer, overlayMaterial } from '../game/scene-tools';

import type { BallController } from './ball-controller';

/** A place where a sentence can be found: fixed, or following a vehicle */
type Place = { level: LevelId; x: number; z: number } | { vehicle: string };

const centre = (s: Shape): { x: number; z: number } => {
    switch (s.kind) {
        case 'rect':
            return { x: (s.r.x0 + s.r.x1) / 2, z: (s.r.z0 + s.r.z1) / 2 };
        case 'sector':
            return { x: s.x + Math.cos(s.angle) * s.r * 0.6, z: s.z + Math.sin(s.angle) * s.r * 0.6 };
        default:
            return { x: s.x, z: s.z };
    }
};

/**
 * Hints for the exam mode: once enough gaps are solved (`minSolved`) and nothing was typed for a
 * while (`delay`), shows the German sentence of a gap
 * still open (its meaning, not the Spanish words) and points a bobbing arrow at where it is told.
 * The nearest open gap with a place is chosen; gaps told anywhere (rolling straight on, running
 * into something) get the sentence alone.
 *
 * Use in index.html:
 *   <pc-script-instance name="examHints" ball="ball" delay="120" min-solved="70"></pc-script-instance>
 */
export class ExamHints extends Script {
    static scriptName = 'examHints';

    /**
     * Name of the entity with the ballController script.
     *
     * @attribute
     */
    ball = 'ball';

    /**
     * Seconds without typing before a hint shows.
     *
     * @attribute
     */
    delay = 120;

    /**
     * Gaps that must be solved before any hint shows.
     *
     * @attribute
     */
    minSolved = 70;

    private ctrl: BallController | null = null;

    private places = new Map<string, Place>();

    private target: { key: string; text: Text; place?: Place } | null = null;

    private marker!: Entity;

    private el: HTMLElement | null = null;

    private time = 0;

    initialize() {
        this.el = document.getElementById('exam-hint');
        // The marker: an arrow pointing down at the place, drawn over everything
        const layer = overlayLayer(this.app);
        const m = overlayMaterial('#ffd23f');
        this.marker = new Entity('hint-marker');
        const add = (
            type: 'cone' | 'cylinder',
            pos: [number, number, number],
            scale: [number, number, number],
            rot = 0
        ) => {
            const e = new Entity(type);
            e.addComponent('render', { type, castShadows: false, receiveShadows: false, layers: [layer.id] });
            e.render!.material = m;
            e.setLocalPosition(...pos);
            e.setLocalScale(...scale);
            e.setLocalEulerAngles(rot, 0, 0);
            this.marker.addChild(e);
        };
        add('cone', [0, 0.35, 0], [0.7, 0.7, 0.7], 180);
        add('cylinder', [0, 1.3, 0], [0.22, 1.3, 0.22]);
        this.marker.enabled = false;
        this.app.root.addChild(this.marker);
    }

    postInitialize() {
        const ball = this.app.root.findByName(this.ball) as Entity | null;
        this.ctrl = (ball?.script?.get('ballController') as BallController | null) ?? null;
        this.collectPlaces();
    }

    /** Where each sentence is told, from the level's zones, areas, seats and ladders */
    private collectPlaces() {
        const put = (text: Text | undefined, place: Place) => {
            if (text && !this.places.has(text.es)) this.places.set(text.es, place);
        };
        for (const z of ZONES) put(z.text, { level: z.level, ...centre(z.shape) });
        for (const a of AREAS) {
            put(a.enter, { level: a.level, ...centre(a.shape) });
            put(a.exit, { level: a.level, ...centre(a.shape) });
        }
        for (const s of SEATS) for (const t of [s.text, s.enter, s.leave]) put(t, { level: 'street', x: s.x, z: s.z });
        for (const l of LADDERS) {
            for (const t of [l.text, l.up, l.down, l.arriveTop, l.arriveBottom]) put(t, { ...l.bottom });
        }
        for (const v of this.ctrl?.vehicles ?? []) {
            for (const t of [v.def.getIn, v.def.getOut, ...v.def.zones.map((z) => z.text)])
                put(t, { vehicle: v.def.id });
        }
    }

    /** A place for a sentence told while moving: around the fountain, or turning at the crossing */
    private placeOf(text: Text): Place | undefined {
        const known = this.places.get(text.es);
        if (known) return known;
        if (text.es.includes('la fuente')) return { level: 'street', x: FOUNTAIN.x, z: FOUNTAIN.z };
        if (text.es.includes('**gira') && /avenida|calle de la Luna|casa azul/.test(text.es)) {
            return { level: 'street', x: (JUNCTION.x0 + JUNCTION.x1) / 2, z: (JUNCTION.z0 + JUNCTION.z1) / 2 };
        }
        return undefined;
    }

    private position(place: Place): Vec3 | null {
        if ('vehicle' in place) {
            const v = this.ctrl?.vehicles.find((x) => x.def.id === place.vehicle);
            return v ? new Vec3(v.pos.x, 0, v.pos.z) : null;
        }
        return new Vec3(place.x, LEVEL_Y[place.level], place.z);
    }

    /** The open gap to hint at: the nearest one with a place, or else any */
    private choose() {
        const ball = this.app.root.findByName(this.ball)?.getPosition() ?? new Vec3();
        const level = this.ctrl?.level ?? 'street';
        let best: { key: string; text: Text; place?: Place } | null = null;
        let bestD = Infinity;
        // Gaps on screen right now need no hint
        const shown = exam.shownKeys();
        for (const gap of exam.openGapsLeft()) {
            if (shown.has(gap.key)) continue;
            for (const text of gap.sentences) {
                const place = this.placeOf(text);
                const pos = place ? this.position(place) : null;
                // Places on another level count as further away; no place at all counts as furthest
                const d = pos
                    ? pos.distance(ball) + (place && 'level' in place && place.level !== level ? 30 : 0)
                    : 1e6;
                if (d < bestD) {
                    best = { key: gap.key, text, place };
                    bestD = d;
                }
            }
        }
        this.target = best;
    }

    update(dt: number) {
        this.time += dt;
        const show = exam.enabled && exam.idleSeconds() >= this.delay && exam.progress().done >= this.minSolved;
        if (!show) {
            this.target = null;
            this.marker.enabled = false;
            this.el?.classList.remove('visible');
            return;
        }
        if (!this.target || !exam.openGapsLeft().some((g) => g.key === this.target!.key)) {
            this.choose();
            if (this.el && this.target) {
                const where = this.target.place ? ' Der gelbe Pfeil zeigt, wo.' : '';
                this.el.innerHTML = `💡 Tipp: Dir fehlt noch ein Satz wie „${markup(this.target.text.de)}“${where}`;
            }
        }
        if (!this.target) {
            this.marker.enabled = false;
            this.el?.classList.remove('visible');
            return;
        }
        this.el?.classList.add('visible');
        const pos = this.target.place ? this.position(this.target.place) : null;
        this.marker.enabled = !!pos;
        if (pos) this.marker.setPosition(pos.x, pos.y + 0.6 + Math.sin(this.time * 3) * 0.25, pos.z);
    }
}
