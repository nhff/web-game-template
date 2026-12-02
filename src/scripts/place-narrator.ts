import { Color, Entity, Script, Vec3 } from 'playcanvas';
import type { StandardMaterial } from 'playcanvas';

import { exam, markup } from '../game/exam';
import {
    AREAS,
    BALL_RADIUS,
    COLLIDERS,
    FOUNTAIN,
    JUNCTION,
    LADDERS,
    SEATS,
    SIDEWALKS,
    ZONES,
    hitText,
    shapeContains
} from '../game/level';
import type { Area, Ref, Text, Zone } from '../game/level';
import { highlightTargets, overlayLayer, overlayMaterial } from '../game/scene-tools';
import { VEHICLES } from '../game/vehicles';

import type { BallController, BallEvent, Vehicle } from './ball-controller';

/** How far the ball must leave its zone before a neighbouring zone of the same rank takes over */
const ZONE_MARGIN = 0.35;
/** How long the movement arrow shows; the movement sentence stays until the next one replaces it */
const ARROW_TIME = 3.2;

interface Shown {
    text: Text;
    prio: number;
    age: number;
    dir?: Vec3;
}

interface Arrow {
    root: Entity;
    shaft: Entity;
    head: Entity;
}

/** Directions as seen from the camera: forwards (away from us), backwards (towards us), left, right */
type Dir = 'fwd' | 'back' | 'left' | 'right';

const DIR_VEC: Record<Dir, Vec3> = {
    fwd: new Vec3(0, 0, -1),
    back: new Vec3(0, 0, 1),
    left: new Vec3(-1, 0, 0),
    right: new Vec3(1, 0, 0)
};

const dirOf = (d: Vec3): Dir =>
    Math.abs(d.z) >= Math.abs(d.x) ? (d.z < 0 ? 'fwd' : 'back') : d.x < 0 ? 'left' : 'right';

const START_TEXT: Record<Dir, Text> = {
    fwd: {
        es: 'La bola rueda **hacia adelante** y **se aleja de** nosotros.',
        de: 'Die Kugel rollt **vorwärts** und **entfernt sich von** uns.'
    },
    back: {
        es: 'La bola rueda **hacia atrás** y **se acerca a** nosotros.',
        de: 'Die Kugel rollt **rückwärts** und **kommt** auf uns **zu**.'
    },
    left: { es: 'La bola rueda **hacia la izquierda**.', de: 'Die Kugel rollt **nach links**.' },
    right: { es: 'La bola rueda **hacia la derecha**.', de: 'Die Kugel rollt **nach rechts**.' }
};

// Only "sigue todo recto" is asked in the exam; the direction is already in the sentence
const STRAIGHT_TEXT: Record<Dir, Text> = {
    fwd: { es: 'La bola **sigue todo recto** hacia adelante.', de: 'Die Kugel rollt **immer geradeaus** vorwärts.' },
    back: {
        es: 'La bola **sigue todo recto** hacia atrás, hacia nosotros.',
        de: 'Die Kugel rollt **immer geradeaus** rückwärts, auf uns zu.'
    },
    left: {
        es: 'La bola **sigue todo recto** hacia la izquierda.',
        de: 'Die Kugel rollt **immer geradeaus** nach links.'
    },
    right: {
        es: 'La bola **sigue todo recto** hacia la derecha.',
        de: 'Die Kugel rollt **immer geradeaus** nach rechts.'
    }
};

const CROSS_TEXT: Text = { es: 'La bola **cruza** la calle.', de: 'Die Kugel **überquert** die Straße.' };

const ACROSS_TEXT: Text = {
    es: 'La bola **cruza** la avenida del Sol y **sigue recto** hacia la casa azul.',
    de: 'Die Kugel **überquert** die Avenida del Sol und rollt **geradeaus weiter** zum blauen Haus.',
    exam: false
};

const AROUND_TEXT: Text = {
    es: 'La bola **da una vuelta alrededor de** la fuente.',
    de: 'Die Kugel **dreht eine Runde um den** Brunnen.',
    exam: false
};

/** Every sentence the game can show, for the exam mode to know when all were answered */
function allSentences(): Text[] {
    const dirs: Dir[] = ['fwd', 'back', 'left', 'right'];
    const turns = dirs.flatMap((from) =>
        dirs.filter((to) => to !== from).flatMap((to) => [turnText(from, to, false), turnText(from, to, true)])
    );
    const hits = [...COLLIDERS.map((c) => c.hit), ...VEHICLES.map((v) => v.hit)].filter((h): h is Text => !!h);
    return [
        ...ZONES.map((z) => z.text),
        ...SEATS.flatMap((s) => [s.text, s.enter, s.leave]),
        ...LADDERS.flatMap((l) => [l.text, l.up, l.down, l.arriveTop, l.arriveBottom]),
        ...AREAS.flatMap((a) => [a.enter, a.exit]).filter((x): x is Text => !!x),
        ...VEHICLES.flatMap((v) => [v.getIn, v.getOut, ...v.zones.map((z) => z.text)]),
        ...hits.map(hitText),
        ...Object.values(START_TEXT),
        ...Object.values(STRAIGHT_TEXT),
        ...turns,
        CROSS_TEXT,
        ACROSS_TEXT,
        AROUND_TEXT
    ];
}

const SIDE = { left: { es: 'a la izquierda', de: 'links' }, right: { es: 'a la derecha', de: 'rechts' } };

/** What to say when the ball changes from direction `from` to `to` */
/** At the crossing the turns take several actions in a row, so they are only shown, not asked */
function turnText(from: Dir, to: Dir, inJunction: boolean): Text {
    const along = (x: Dir) => (x === 'fwd' || x === 'back' ? 'z' : 'x');
    if (along(from) === along(to)) {
        if (to === 'back')
            return {
                es: 'La bola **da la vuelta** y ahora rueda **hacia atrás**.',
                de: 'Die Kugel **kehrt um** und rollt jetzt **rückwärts**.'
            };
        // "Da la vuelta" only for turning from forwards to backwards; the other way round is a change of direction
        const side = { fwd: 'hacia adelante', back: '', left: 'hacia la izquierda', right: 'hacia la derecha' }[to];
        const seite = { fwd: 'vorwärts', back: '', left: 'nach links', right: 'nach rechts' }[to];
        return {
            es: `La bola **cambia de dirección** y rueda **${side}**.`,
            de: `Die Kugel **wechselt die Richtung** und rollt **${seite}**.`
        };
    }
    if (to === 'left' || to === 'right') {
        const { es, de } = SIDE[to];
        return inJunction
            ? {
                  es: `La bola **gira ${es}** y sigue **por** la avenida del Sol.`,
                  de: `Die Kugel **biegt ${de} ab** und rollt die Avenida del Sol **entlang**.`,
                  exam: false
              }
            : { es: `La bola **gira ${es}**.`, de: `Die Kugel **biegt nach ${de} ab**.` };
    }
    if (to === 'fwd') {
        return inJunction
            ? {
                  es: 'La bola **gira** y rueda **hacia adelante**, **hacia** la casa azul.',
                  de: 'Die Kugel **biegt ab** und rollt **vorwärts, zum** blauen Haus.',
                  exam: false
              }
            : {
                  es: 'La bola **gira** y rueda **hacia adelante**.',
                  de: 'Die Kugel **biegt ab** und rollt **vorwärts**.'
              };
    }
    return inJunction
        ? {
              es: 'La bola **gira** y rueda **hacia atrás**: **entra en** la calle de la Luna.',
              de: 'Die Kugel **biegt ab** und rollt **rückwärts in die** Calle de la Luna.',
              exam: false
          }
        : {
              es: 'La bola **gira** y rueda **hacia atrás**, hacia nosotros.',
              de: 'Die Kugel **biegt ab** und rollt **rückwärts**, auf uns zu.'
          };
}

/**
 * Tells where the ball is in whole Spanish sentences (with a German line below), and what it just
 * did. Draws arrows from the objects a sentence names to the ball, and lights those objects up.
 *
 * The place comes from the zones in src/game/level.ts: the highest-priority zone containing the
 * ball wins, and the ball keeps its zone until it is ZONE_MARGIN outside it.
 *
 * Use in index.html:
 *   <pc-entity name="narrator"><pc-script><pc-script-instance name="placeNarrator" ball="ball"></pc-script-instance></pc-script></pc-entity>
 */
export class PlaceNarrator extends Script {
    static scriptName = 'placeNarrator';

    /**
     * Name of the entity with the ballController script.
     *
     * @attribute
     */
    ball = 'ball';

    /**
     * Name of the camera entity, to place hints next to the ball on screen.
     *
     * @attribute
     */
    camera = 'camera';

    private cameraEntity: Entity | null = null;

    private screen = new Vec3();

    private ctrl: BallController | null = null;

    private ballEntity!: Entity;

    private zone: Zone | null = null;

    private placeText: Text | null = null;

    private event: Shown | null = null;

    private relArrows: Arrow[] = [];

    private moveArrow!: Arrow;

    private lit = new Map<StandardMaterial, Color>();

    private time = 0;

    // Movement tracking
    private rest = 10;

    private heading: Dir | null = null;

    /** Seconds the ball has kept its heading, and whether "sigue recto" was told for it */
    private straight = 0;

    private straightTold = false;

    private wasInJunction = false;

    /** Areas the ball is in; null until the first frame, so starting inside one tells nothing */
    private areas: Set<Area> | null = null;

    private side: 'L' | 'R' | null = null;

    private sideTime = 0;

    private fountainAngle: number | null = null;

    private fountainTurn = 0;

    private ui!: {
        es: HTMLElement;
        de: HTMLElement;
        ev: HTMLElement;
        evEs: HTMLElement;
        evDe: HTMLElement;
        hint: HTMLElement;
    };

    initialize() {
        const el = (id: string) => document.getElementById(id) ?? document.createElement('div');
        this.ui = {
            es: el('say-es'),
            de: el('say-de'),
            ev: el('event'),
            evEs: el('event-es'),
            evDe: el('event-de'),
            hint: el('hint')
        };

        const layer = overlayLayer(this.app);
        this.relArrows = [this.makeArrow('#2f8cff', layer.id), this.makeArrow('#2f8cff', layer.id)];
        this.moveArrow = this.makeArrow('#ff9f1a', layer.id);

        const toggle = (e: KeyboardEvent) => {
            if (e.code === 'KeyT' && !exam.enabled) document.body.classList.toggle('hide-de');
        };
        window.addEventListener('keydown', toggle);
        this.on('destroy', () => window.removeEventListener('keydown', toggle));
    }

    postInitialize() {
        exam.setCatalog(allSentences());
        // The ball's scripts exist once every entity has initialized
        const ballEntity = this.app.root.findByName(this.ball) as Entity | null;
        const ctrl = ballEntity?.script?.get('ballController') as BallController | null | undefined;
        if (!ballEntity || !ctrl) throw new Error(`placeNarrator: no entity "${this.ball}" with ballController`);
        this.ballEntity = ballEntity;
        this.cameraEntity = this.app.root.findByName(this.camera) as Entity | null;
        this.ctrl = ctrl;
        ballEntity.on('ball:event', (ev: BallEvent) => this.show(ev.text, ev.prio, ev.dir));
    }

    update(dt: number) {
        this.time += dt;
        const c = this.ctrl;
        if (!c) return;
        const p = this.ballEntity.getPosition();

        // Where the ball is
        let text: Text | null = this.placeText;
        let refs: Ref[] = [];
        let hl: string[] = [];
        if (c.state === 'seat' && c.seat) {
            text = c.seat.text;
            hl = [c.seat.hl];
            this.zone = null;
        } else if (c.state === 'ladder' && c.ladder) {
            text = c.ladder.text;
            hl = [c.ladder.id.replace(/^ladder-(manhole)/, '$1')];
            this.zone = null;
        } else if (c.state === 'free' || c.state === 'drive') {
            this.updateVehicleZones();
            this.zone = this.pickZone(c.level, p.x, p.z);
            text = this.zone?.text ?? null;
            if (text && c.riding) text = this.inVehicle(text, c.riding);
            refs = this.zone?.refs ?? [];
            hl = this.zone?.hl ?? [];
        } else {
            refs = [];
            hl = [];
        }
        if (text !== this.placeText) {
            this.placeText = text;
            exam.setBox('place', this.ui.es, text);
            this.ui.de.innerHTML = text ? markup(text.de) : '';
            this.ui.es.parentElement?.classList.remove('fresh');
            void this.ui.es.parentElement?.offsetWidth;
            this.ui.es.parentElement?.classList.add('fresh');
        }

        if (c.state === 'free' || c.state === 'drive') this.trackMovement(dt, p);
        else this.heading = null;

        // The latest movement stays on screen; only its arrow fades
        if (this.event) this.event.age += dt;

        this.updateArrows(p, refs);
        this.updateHighlights(hl);
        this.updateHint(p);
    }

    private pickZone(level: string, x: number, z: number): Zone | null {
        let best: Zone | null = null;
        if (this.zone && this.zone.level === level && shapeContains(this.zone.shape, x, z, ZONE_MARGIN))
            best = this.zone;
        for (const zone of ZONES) {
            if (zone.level !== level || zone === best) continue;
            if (!shapeContains(zone.shape, x, z)) continue;
            if (!best || zone.prio > best.prio) best = zone;
        }
        return best;
    }

    /** Zones around each parked vehicle, which move and turn with it */
    private vehicleZones = new Map<Vehicle, Zone[]>();

    private updateVehicleZones() {
        const c = this.ctrl!;
        for (const v of c.vehicles) {
            let zones = this.vehicleZones.get(v);
            if (!zones) {
                zones = v.def.zones.map((z) => ({
                    level: 'street' as const,
                    shape: { kind: 'oriented' as const, x: 0, z: 0, yaw: 0, r: z.r },
                    prio: z.prio,
                    text: z.text,
                    refs: [],
                    hl: [v.def.id]
                }));
                this.vehicleZones.set(v, zones);
            }
            for (const zone of zones) {
                const i = ZONES.indexOf(zone);
                if (v === c.riding) {
                    if (i >= 0) ZONES.splice(i, 1);
                    continue;
                }
                if (i < 0) ZONES.push(zone);
                Object.assign(zone.shape, { x: v.pos.x, z: v.pos.z, yaw: v.yaw });
                zone.refs = [{ at: [v.pos.x, 0.6, v.pos.z] }];
            }
        }
    }

    private vehicleTexts = new Map<Text, Map<Vehicle, Text>>();

    /** The same sentence, said of the ball inside or on a vehicle */
    private inVehicle(text: Text, v: Vehicle): Text {
        let byVehicle = this.vehicleTexts.get(text);
        if (!byVehicle) this.vehicleTexts.set(text, (byVehicle = new Map()));
        let t = byVehicle.get(v);
        if (!t) {
            const d = v.def;
            t = {
                es: text.es.replace(/^La bola está /, d.place.es).replace(/^La bola rueda /, d.move.es),
                de: text.de.replace(/^Die Kugel ist /, d.place.de).replace(/^Die Kugel rollt /, d.move.de),
                exam: text.exam
            };
            byVehicle.set(v, t);
        }
        return t;
    }

    private show(text: Text, prio: number, dir?: Vec3) {
        const riding = this.ctrl?.state === 'drive' ? this.ctrl.riding : null;
        if (riding) text = this.inVehicle(text, riding);
        const cur = this.event;
        if (cur && cur.prio > prio && cur.age < 1) return;
        this.event = { text, prio, age: 0, dir: dir?.clone() };
        exam.setBox('event', this.ui.evEs, text);
        this.ui.evDe.innerHTML = markup(text.de);
        this.ui.ev.classList.remove('visible');
        void this.ui.ev.offsetWidth;
        this.ui.ev.classList.add('visible');
        exam.refresh();
    }

    private trackMovement(dt: number, p: Vec3) {
        const c = this.ctrl!;
        const v = c.vel;
        const speed = c.speed;

        // Directions are told as we see them: forwards is away from us, backwards towards us,
        // and left and right stay the same whichever way the ball rolls.
        const d = speed > 0.01 ? new Vec3(v.x, 0, v.z).normalize() : null;

        // Setting off after a rest
        if (speed < 0.3) this.rest += dt;
        if (d && speed > 1 && this.rest > 1) {
            this.rest = 0;
            this.heading = dirOf(d);
            this.straight = 0;
            this.straightTold = false;
            this.show(START_TEXT[this.heading], 20, d);
        } else if (speed > 1) {
            this.rest = 0;
        }

        // Turning, turning round, or keeping straight on
        const inJunction = c.level === 'street' && shapeContains({ kind: 'rect', r: JUNCTION }, p.x, p.z, 1);
        if (!d || speed <= 1.4) {
            this.straight = 0;
            this.straightTold = false;
        } else {
            if (!this.heading) this.heading = dirOf(d);
            const h = this.heading;
            // Keep the direction until the ball is clearly off it, so diagonals don't flicker
            if (DIR_VEC[h].dot(d) >= 0.34) {
                this.straight += dt;
                if (this.straight > 2 && !this.straightTold) {
                    this.straightTold = true;
                    this.show(STRAIGHT_TEXT[h], 25, DIR_VEC[h]);
                }
                // Straight across the crossing, without turning into the avenida
                if (this.wasInJunction && !inJunction && h === 'fwd' && p.z < JUNCTION.z0) {
                    this.show(ACROSS_TEXT, 38, DIR_VEC[h]);
                }
            } else {
                const n = dirOf(d);
                this.straight = 0;
                this.straightTold = false;
                this.show(turnText(h, n, inJunction), 35, d);
                this.heading = n;
            }
        }
        this.wasInJunction = inJunction;

        if (c.level !== 'street') {
            this.side = null;
            this.fountainAngle = null;
        } else {
            // Crossing from one sidewalk to the other
            this.sideTime += dt;
            const side = shapeContains({ kind: 'rect', r: SIDEWALKS.L }, p.x, p.z)
                ? 'L'
                : shapeContains({ kind: 'rect', r: SIDEWALKS.R }, p.x, p.z)
                  ? 'R'
                  : null;
            if (side) {
                if (this.side && side !== this.side && this.sideTime < 8) {
                    this.show(CROSS_TEXT, 40, new Vec3(side === 'R' ? 1 : -1, 0, 0));
                }
                this.side = side;
                this.sideTime = 0;
            }

            // Circling the fountain
            const dx = p.x - FOUNTAIN.x;
            const dz = p.z - FOUNTAIN.z;
            // Around the fountain from outside; inside the basin the ball circles only the column
            if (Math.hypot(dx, dz) > FOUNTAIN.r && Math.hypot(dx, dz) < 5.5) {
                const a = Math.atan2(dz, dx);
                if (this.fountainAngle !== null) {
                    let da = a - this.fountainAngle;
                    da = Math.atan2(Math.sin(da), Math.cos(da));
                    this.fountainTurn += da;
                    if (Math.abs(this.fountainTurn) >= Math.PI * 2) {
                        this.fountainTurn = 0;
                        this.show(AROUND_TEXT, 45);
                    }
                }
                this.fountainAngle = a;
            } else {
                this.fountainAngle = null;
                this.fountainTurn = 0;
            }
        }

        // Entering and leaving areas
        const now = new Set(AREAS.filter((a) => a.level === c.level && shapeContains(a.shape, p.x, p.z)));
        const dir = speed > 0.3 ? new Vec3(v.x, 0, v.z).normalize() : undefined;
        if (this.areas) {
            for (const a of now) if (!this.areas.has(a) && a.enter) this.show(a.enter, 40, dir);
            for (const a of this.areas) if (!now.has(a) && a.exit) this.show(a.exit, 40, dir);
        }
        this.areas = now;
    }

    // --- Arrows ----------------------------------------------------------------------------

    private makeArrow(color: string, layer: number): Arrow {
        const m = overlayMaterial(color);
        const root = new Entity('arrow');
        const piece = (type: 'cylinder' | 'cone') => {
            const e = new Entity(type);
            e.addComponent('render', { type, castShadows: false, receiveShadows: false, layers: [layer] });
            e.render!.material = m;
            e.setLocalEulerAngles(-90, 0, 0);
            root.addChild(e);
            return e;
        };
        const arrow = { root, shaft: piece('cylinder'), head: piece('cone') };
        this.app.root.addChild(root);
        root.enabled = false;
        return arrow;
    }

    private setArrow(a: Arrow, from: Vec3, to: Vec3) {
        const len = from.distance(to);
        if (len < 0.35) {
            a.root.enabled = false;
            return;
        }
        a.root.enabled = true;
        a.root.setPosition(from);
        const dir = new Vec3().sub2(to, from).normalize();
        if (Math.abs(dir.y) > 0.95) a.root.lookAt(to, Vec3.FORWARD);
        else a.root.lookAt(to, Vec3.UP);
        const head = Math.min(0.45, len * 0.4);
        const shaft = len - head;
        const pulse = 1 + 0.08 * Math.sin(this.time * 6);
        a.shaft.setLocalScale(0.07 * pulse, shaft, 0.07 * pulse);
        a.shaft.setLocalPosition(0, 0, -shaft / 2);
        a.head.setLocalScale(0.26 * pulse, head, 0.26 * pulse);
        a.head.setLocalPosition(0, 0, -(shaft + head / 2));
    }

    private refPoint(ref: Ref, p: Vec3): Vec3 {
        if ('box' in ref) {
            const b = ref.box;
            return new Vec3(Math.max(b.x0, Math.min(p.x, b.x1)), ref.y, Math.max(b.z0, Math.min(p.z, b.z1)));
        }
        if ('above' in ref) return new Vec3(p.x, ref.above, p.z);
        return new Vec3(...ref.at);
    }

    private updateArrows(p: Vec3, refs: Ref[]) {
        this.relArrows.forEach((a, i) => {
            const ref = refs[i];
            if (!ref) {
                a.root.enabled = false;
                return;
            }
            const from = this.refPoint(ref, p);
            const dir = new Vec3().sub2(p, from);
            const len = dir.length();
            dir.normalize();
            // Start just off the object, stop just short of the ball
            const start = new Vec3().add2(from, dir.clone().mulScalar(Math.min(0.15, len * 0.1)));
            const end = new Vec3().sub2(p, dir.clone().mulScalar(BALL_RADIUS + 0.1));
            this.setArrow(a, start, end);
        });

        const ev = this.event;
        if (ev?.dir && ev.age < ARROW_TIME) {
            const d = ev.dir;
            const start = new Vec3().add2(p, d.clone().mulScalar(BALL_RADIUS + 0.12));
            const end = new Vec3().add2(p, d.clone().mulScalar(BALL_RADIUS + 1.7));
            this.setArrow(this.moveArrow, start, end);
        } else {
            this.moveArrow.root.enabled = false;
        }
    }

    // --- Highlights and hints --------------------------------------------------------------

    private updateHighlights(ids: string[]) {
        const want = new Set<StandardMaterial>();
        for (const id of ids) for (const m of highlightTargets.get(id) ?? []) want.add(m);
        for (const [m, base] of this.lit) {
            if (!want.has(m)) {
                m.emissive = base;
                m.update();
                this.lit.delete(m);
            }
        }
        const k = 0.16 + 0.1 * Math.sin(this.time * 4);
        for (const m of want) {
            if (!this.lit.has(m)) this.lit.set(m, m.emissive.clone());
            const base = this.lit.get(m)!;
            m.emissive = new Color(base.r + k, base.g + k * 0.85, base.b + k * 0.3);
            m.update();
        }
    }

    /** A small bubble above the ball, saying which key does something here */
    private updateHint(p: Vec3) {
        const c = this.ctrl!;
        // In the exam mode space types, so Control is the action key
        const space = exam.enabled ? '<kbd>Ctrl</kbd>' : '<kbd>Espacio</kbd>';
        const arrows = '<kbd>←</kbd><kbd>↑</kbd><kbd>→</kbd><kbd>↓</kbd>';
        // What a key does here, in Spanish with the German below
        let key = '';
        let action: Text | null = null;
        if (c.state === 'ladder') {
            key = '<kbd>↑</kbd><kbd>↓</kbd>';
            action = { es: 'subir o bajar', de: 'hinauf- oder hinunterklettern' };
        } else if (c.state === 'seat') {
            key = `${space} ${arrows}`;
            action = { es: 'bajarse', de: 'absteigen' };
        } else if (c.state === 'drive' && c.riding) {
            key = space;
            action = c.riding.def.hintOut;
        } else if (c.state === 'free') {
            key = space;
            const near = c.nearLadder();
            const vehicle = c.nearVehicle();
            const seat = c.nearSeat();
            const fountain = c.fountainAction();
            if (near)
                action = near.atTop
                    ? { es: 'bajar por la escalera', de: 'die Leiter hinunterklettern' }
                    : { es: 'subir por la escalera', de: 'die Leiter hinaufklettern' };
            else if (vehicle) action = vehicle.def.hint;
            else if (seat) action = seat.hint;
            else if (fountain > 0) action = { es: 'meterse en la fuente', de: 'in den Brunnen steigen' };
            else if (fountain < 0) action = { es: 'salir de la fuente', de: 'aus dem Brunnen steigen' };
        }
        const hint = action ? `${key} <span class="es">${action.es}</span><span class="de">${action.de}</span>` : '';
        if (this.ui.hint.innerHTML !== hint) this.ui.hint.innerHTML = hint;
        this.ui.hint.classList.toggle('visible', hint !== '');
        const cam = this.cameraEntity?.camera;
        if (hint && cam) {
            const above = new Vec3(p.x, p.y + BALL_RADIUS + 0.25, p.z);
            cam.worldToScreen(above, this.screen);
            this.ui.hint.style.left = `${this.screen.x}px`;
            this.ui.hint.style.top = `${this.screen.y}px`;
        }
    }
}
