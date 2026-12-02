/**
 * The street as data: one source for the meshes (scripts/street-world.ts), the collisions
 * (scripts/ball-controller.ts) and the sentences (scripts/place-narrator.ts).
 *
 * Coordinates: x runs left to right as seen from the camera, z runs towards the camera, so the
 * street leads away from us along -z. Ground level is y = 0.
 *
 * Sentences mark the words to learn with **double asterisks**.
 */

export type LevelId = 'street' | 'roof' | 'sewer';

export const LEVEL_Y: Record<LevelId, number> = { street: 0, roof: 4.5, sewer: -3 };

export const BALL_RADIUS = 0.3;

export interface Text {
    es: string;
    de: string;
}

const t = (es: string, de: string): Text => ({ es, de });

/** "La bola choca contra …", for something the ball runs against */
export const hitText = (hit: Text): Text => ({
    es: `La bola **choca contra** ${hit.es}.`,
    de: `Die Kugel **stößt gegen** ${hit.de}.`
});

export interface Rect {
    x0: number;
    x1: number;
    z0: number;
    z1: number;
}

export const rect = (x0: number, x1: number, z0: number, z1: number): Rect => ({ x0, x1, z0, z1 });

export type Shape =
    | { kind: 'rect'; r: Rect }
    | { kind: 'circle'; x: number; z: number; r: number }
    /** A slice of a circle around `angle` (radians, atan2 of dz and dx), `half` to each side */
    | { kind: 'sector'; x: number; z: number; r: number; angle: number; half: number }
    /**
     * A rectangle that turns with something, such as a vehicle at (x, z) facing `yaw` (radians
     * around y, 0 = along -z). In `r`, x runs to its right and z runs to its front.
     */
    | { kind: 'oriented'; x: number; z: number; yaw: number; r: Rect };

const R = (r: Rect): Shape => ({ kind: 'rect', r });
const C = (x: number, z: number, r: number): Shape => ({ kind: 'circle', x, z, r });

export function shapeContains(s: Shape, x: number, z: number, margin = 0): boolean {
    switch (s.kind) {
        case 'rect':
            return x >= s.r.x0 - margin && x <= s.r.x1 + margin && z >= s.r.z0 - margin && z <= s.r.z1 + margin;
        case 'circle':
            return Math.hypot(x - s.x, z - s.z) <= s.r + margin;
        case 'oriented': {
            const dx = x - s.x;
            const dz = z - s.z;
            const right = dx * Math.cos(s.yaw) - dz * Math.sin(s.yaw);
            const front = -dx * Math.sin(s.yaw) - dz * Math.cos(s.yaw);
            const r = s.r;
            return right >= r.x0 - margin && right <= r.x1 + margin && front >= r.z0 - margin && front <= r.z1 + margin;
        }
        case 'sector': {
            const dx = x - s.x;
            const dz = z - s.z;
            const d = Math.hypot(dx, dz);
            if (d > s.r + margin) return false;
            let a = Math.atan2(dz, dx) - s.angle;
            a = Math.atan2(Math.sin(a), Math.cos(a));
            return Math.abs(a) <= s.half + margin / Math.max(d, 0.5);
        }
    }
}

// ---------------------------------------------------------------------------------------------
// Layout

export const STREET = {
    road: rect(-4, 4, -23.5, 14),
    walkL: rect(-7.5, -4, -23.5, 14),
    walkR: rect(4, 7.5, -23.5, 14),
    cross: rect(-34, 34, -29, -23.5),
    walkSouthL: rect(-34, -4, -23.5, -20),
    walkSouthR: rect(4, 34, -23.5, -20),
    walkNorth: rect(-34, 34, -32.5, -29),
    crossing: rect(-4, 4, -22.6, -21.2),
    alley: rect(-15, -7.5, 0, 2),
    patio: rect(-10, 10, -48, -40)
};

export interface Building {
    id: string;
    r: Rect;
    height: number;
    color: string;
    sign?: string;
    /** The side of the street its facade faces: 'L' buildings face +x, 'R' face -x, 'N' face +z */
    side: 'L' | 'R' | 'N' | 'none';
    hit?: Text;
}

export const BUILDINGS: Building[] = [
    {
        id: 'super',
        r: rect(-15, -7.5, -20, -9.5),
        height: 4,
        color: '#d9c7a1',
        sign: 'SUPERMERCADO',
        side: 'L',
        hit: t('la pared del supermercado', 'die Wand des Supermarkts')
    },
    {
        id: 'cine',
        r: rect(-15, -7.5, -9.5, 0),
        height: 5.5,
        color: '#b85c5c',
        sign: 'CINE',
        side: 'L',
        hit: t('la pared del cine', 'die Wand des Kinos')
    },
    // The café is built from walls of its own, since it can be entered (see CAFE)
    {
        id: 'farmacia',
        r: rect(7.5, 15, 1, 14),
        height: 4,
        color: '#a8d0b0',
        sign: 'FARMACIA',
        side: 'R',
        hit: t('la pared de la farmacia', 'die Wand der Apotheke')
    },
    {
        id: 'correos',
        r: rect(7.5, 15, -9.5, 1),
        height: 4.5,
        color: '#e6c34d',
        sign: 'CORREOS',
        side: 'R',
        hit: t('la pared de la oficina de correos', 'die Wand der Post')
    },
    {
        id: 'panaderia',
        r: rect(7.5, 15, -20, -9.5),
        height: 4,
        color: '#d99a6c',
        sign: 'PANADERÍA',
        side: 'R',
        hit: t('la pared de la panadería', 'die Wand der Bäckerei')
    },
    // The blue house at the end of the street, with the archway between its two halves
    {
        id: 'house',
        r: rect(-10, -1.8, -40, -32.5),
        height: 6.5,
        color: '#5a7fc4',
        side: 'N',
        hit: t('la pared de la casa azul', 'die Wand des blauen Hauses')
    },
    {
        id: 'house',
        r: rect(1.8, 10, -40, -32.5),
        height: 6.5,
        color: '#5a7fc4',
        side: 'N',
        hit: t('la pared de la casa azul', 'die Wand des blauen Hauses')
    },
    // Blocks around the edges, which nothing refers to
    {
        id: 'fillCafe',
        r: rect(-15, -12.5, 2, 14),
        height: 3.5,
        color: '#9a9488',
        side: 'none',
        hit: t('la pared', 'die Wand')
    },
    {
        id: 'fillL',
        r: rect(-34, -15, -20, 14),
        height: 3.5,
        color: '#9a9488',
        side: 'none',
        hit: t('la pared', 'die Wand')
    },
    {
        id: 'fillR',
        r: rect(15, 34, -20, 14),
        height: 3.5,
        color: '#9a9488',
        side: 'none',
        hit: t('la pared', 'die Wand')
    },
    {
        id: 'fillNL',
        r: rect(-34, -10, -40, -32.5),
        height: 5,
        color: '#a39a8c',
        side: 'none',
        hit: t('la pared', 'die Wand')
    },
    {
        id: 'fillNR',
        r: rect(10, 34, -40, -32.5),
        height: 5,
        color: '#a39a8c',
        side: 'none',
        hit: t('la pared', 'die Wand')
    }
];

export const ARCH = { r: rect(-1.8, 1.8, -40, -32.5), height: 3.2 };

/** The café at the start of the street on the left, which the ball can enter through its door */
export const CAFE = {
    // Narrower than its neighbours, so all of the room stays in the picture
    r: rect(-12.5, -7.5, 2, 14),
    height: 4.2,
    wall: 0.25,
    // The door sits at the front corner, towards the camera; the awning covers only the shop window
    door: { z0: 12.1, z1: 13.6 },
    counter: rect(-11.35, -10.55, 4.5, 10.5),
    awning: { r: rect(-7.5, -5, 2.6, 11.6), yWall: 3, yOuter: 2.4 }
};

/** The fountain: basin radius, the inner radius of its rim, its column, and the water's height */
export const FOUNTAIN = { x: 0, z: -26.25, r: 1.3, inner: 1.1, column: 0.18, water: 0.5 };
export const TREE = { x: 4, z: -44, trunk: 0.35, canopy: 1.9 };
export const LAMP = { x: 4.7, z: -9 };
export const BIN = { x: -4.7, z: -15, r: 0.3 };
export const BENCH = rect(6.5, 7.1, -2.3, -0.3);
export const SOMBRILLA = { x: 5.9, z: -15, r: 1.6, y: 2.3 };
export const MANHOLES = [
    { id: 'manhole1', x: 2, z: -2 },
    { id: 'manhole2', x: 2, z: -16 }
];
export const SEWER = rect(0.8, 3.2, -18, 4);
export const ROOF = { r: rect(7.5, 15, -9.5, 1), rail: 0.2 };
export const LADDER_Z = -6.5;

export interface Table {
    id: string;
    x: number;
    z: number;
    /** Where the table stands, for its sentences */
    where: Text;
    /** The same, said of a chair or the table top */
    whereShort: Text;
}

export const TABLES: Table[] = [
    {
        id: 't1',
        x: -5.9,
        z: 4.6,
        where: t('en la terraza del café', 'auf der Terrasse des Cafés'),
        whereShort: t('**debajo del** toldo del café', '**unter der** Markise des Cafés')
    },
    {
        id: 't3',
        x: SOMBRILLA.x,
        z: SOMBRILLA.z,
        where: t('**debajo de** la sombrilla', '**unter dem** Sonnenschirm'),
        whereShort: t('**debajo de** la sombrilla', '**unter dem** Sonnenschirm')
    },
    {
        id: 't4',
        x: -8.9,
        z: 4.2,
        where: t('**dentro del** café', '**drinnen im** Café'),
        whereShort: t('**dentro del** café', '**drinnen im** Café')
    }
];
export const TABLE_RADIUS = 0.55;
export const TABLE_TOP = 0.8;
export const CHAIR_OFFSET = 1.1;
export const CHAIR_SEAT = 0.45;
export const CHAIR_RADIUS = 0.28;

// ---------------------------------------------------------------------------------------------
// Collisions

export type Collider = ({ kind: 'rect'; r: Rect } | { kind: 'circle'; x: number; z: number; r: number }) & {
    level: LevelId;
    /** What the ball runs against, for "La bola choca contra …" */
    hit?: Text;
};

const box = (level: LevelId, r: Rect, hit?: Text): Collider => ({ kind: 'rect', r, level, hit });
const round = (level: LevelId, x: number, z: number, r: number, hit?: Text): Collider => ({
    kind: 'circle',
    x,
    z,
    r,
    level,
    hit
});

const cafeWall = t('la pared del café', 'die Wand des Cafés');
const w = CAFE.wall;
const cr = CAFE.r;

export const COLLIDERS: Collider[] = [
    ...BUILDINGS.map((b) => box('street', b.r, b.hit)),
    // Café walls, open at the door
    box('street', rect(cr.x0, cr.x0 + w, cr.z0, cr.z1), cafeWall),
    box('street', rect(cr.x0, cr.x1, cr.z1 - w, cr.z1), cafeWall),
    box('street', rect(cr.x0, cr.x1, cr.z0, cr.z0 + w), cafeWall),
    box('street', rect(cr.x1 - w, cr.x1, cr.z0, CAFE.door.z0), cafeWall),
    box('street', rect(cr.x1 - w, cr.x1, CAFE.door.z1, cr.z1), cafeWall),
    box('street', CAFE.counter, t('el mostrador', 'die Theke')),
    // Street furniture
    box('street', BENCH, t('el banco', 'die Sitzbank')),
    round('street', FOUNTAIN.x, FOUNTAIN.z, FOUNTAIN.r, t('la fuente', 'den Brunnen')),
    round('street', LAMP.x, LAMP.z, 0.18, t('la farola', 'die Laterne')),
    round('street', BIN.x, BIN.z, BIN.r, t('la papelera', 'den Mülleimer')),
    round('street', TREE.x, TREE.z, TREE.trunk, t('el árbol', 'den Baum')),
    ...TABLES.flatMap((tb) => [
        round('street', tb.x, tb.z + CHAIR_OFFSET, CHAIR_RADIUS, t('la silla', 'den Stuhl')),
        round('street', tb.x, tb.z - CHAIR_OFFSET, CHAIR_RADIUS, t('la silla', 'den Stuhl'))
    ]),
    // Patio walls
    box('street', rect(-10.3, 10.3, -48.3, -48), t('el muro del patio', 'die Mauer des Hofs')),
    box('street', rect(-10.3, -10, -48.3, -40), t('el muro del patio', 'die Mauer des Hofs')),
    box('street', rect(10, 10.3, -48.3, -40), t('el muro del patio', 'die Mauer des Hofs')),
    // Invisible bounds: towards us, and where the avenida leaves the picture
    box('street', rect(-7.5, 7.5, 14, 15)),
    box('street', rect(-35, -34, -32.5, -20)),
    box('street', rect(34, 35, -32.5, -20)),
    // The roof railing of the post office
    ...[
        rect(ROOF.r.x0, ROOF.r.x0 + ROOF.rail, ROOF.r.z0, ROOF.r.z1),
        rect(ROOF.r.x1 - ROOF.rail, ROOF.r.x1, ROOF.r.z0, ROOF.r.z1),
        rect(ROOF.r.x0, ROOF.r.x1, ROOF.r.z0, ROOF.r.z0 + ROOF.rail),
        rect(ROOF.r.x0, ROOF.r.x1, ROOF.r.z1 - ROOF.rail, ROOF.r.z1)
    ].map((r) => box('roof', r, t('la barandilla', 'das Geländer'))),
    // The sewer tunnel
    ...[
        rect(SEWER.x0 - 1, SEWER.x0, SEWER.z0 - 1, SEWER.z1 + 1),
        rect(SEWER.x1, SEWER.x1 + 1, SEWER.z0 - 1, SEWER.z1 + 1),
        rect(SEWER.x0, SEWER.x1, SEWER.z0 - 1, SEWER.z0),
        rect(SEWER.x0, SEWER.x1, SEWER.z1, SEWER.z1 + 1)
    ].map((r) => box('sewer', r, t('la pared de la alcantarilla', 'die Wand der Kanalisation')))
];

// ---------------------------------------------------------------------------------------------
// Seats: chairs, tables and the bench, which the ball climbs onto when it rests beside them

export interface Seat {
    id: string;
    kind: 'chair' | 'table' | 'bench';
    x: number;
    z: number;
    top: number;
    /** The ball sits down when it rests inside `area` but outside `exclude` */
    area: Shape;
    exclude?: Shape;
    text: Text;
    enter: Text;
    leave: Text;
    hl: string;
}

export const SEATS: Seat[] = [
    ...TABLES.flatMap((tb): Seat[] => [
        {
            id: `${tb.id}-table`,
            kind: 'table',
            x: tb.x,
            z: tb.z,
            top: TABLE_TOP,
            area: C(tb.x, tb.z, 1.0),
            exclude: C(tb.x, tb.z, TABLE_RADIUS + 0.02),
            text: t(
                `La bola está **encima de** la mesa, ${tb.whereShort.es}.`,
                `Die Kugel ist **auf dem** Tisch, ${tb.whereShort.de}.`
            ),
            enter: t('La bola **se sube a** la mesa.', 'Die Kugel **klettert auf den** Tisch.'),
            leave: t('La bola **se baja de** la mesa.', 'Die Kugel **springt vom** Tisch **herunter**.'),
            hl: `${tb.id}-table`
        },
        ...[1, -1].map((s): Seat => ({
            id: `${tb.id}-chair${s > 0 ? 'a' : 'b'}`,
            kind: 'chair',
            x: tb.x,
            z: tb.z + s * CHAIR_OFFSET,
            top: CHAIR_SEAT,
            area: C(tb.x, tb.z + s * CHAIR_OFFSET, 0.8),
            text: t(
                `La bola está **sentada en** la silla, ${tb.whereShort.es}.`,
                `Die Kugel **sitzt auf dem** Stuhl, ${tb.whereShort.de}.`
            ),
            enter: t('La bola **se sienta en** la silla.', 'Die Kugel **setzt sich auf den** Stuhl.'),
            leave: t('La bola **se baja de** la silla.', 'Die Kugel **steigt vom** Stuhl **herunter**.'),
            hl: `${tb.id}-chair${s > 0 ? 'a' : 'b'}`
        }))
    ]),
    {
        id: 'bench',
        kind: 'bench',
        x: (BENCH.x0 + BENCH.x1) / 2,
        z: (BENCH.z0 + BENCH.z1) / 2,
        top: CHAIR_SEAT,
        area: R(rect(BENCH.x0 - 0.75, BENCH.x1, BENCH.z0 - 0.5, BENCH.z1 + 0.5)),
        text: t(
            'La bola está **sentada en el** banco, **delante de** la oficina de correos.',
            'Die Kugel **sitzt auf der** Sitzbank, **vor der** Post.'
        ),
        enter: t('La bola **se sienta en el** banco.', 'Die Kugel **setzt sich auf die** Sitzbank.'),
        leave: t('La bola **se levanta del** banco.', 'Die Kugel **steht von der** Sitzbank **auf**.'),
        hl: 'bench'
    }
];

// ---------------------------------------------------------------------------------------------
// Ladders: up to the post office roof, and down into the sewer under each manhole

export interface LadderEnd {
    level: LevelId;
    x: number;
    z: number;
}

export interface Ladder {
    id: string;
    /** Where the ball hangs while it climbs */
    x: number;
    z: number;
    bottom: LadderEnd;
    top: LadderEnd;
    text: Text;
    up: Text;
    down: Text;
    arriveTop: Text;
    arriveBottom: Text;
}

export const LADDERS: Ladder[] = [
    {
        id: 'ladder-correos',
        x: ROOF.r.x0 - BALL_RADIUS - 0.05,
        z: LADDER_Z,
        bottom: { level: 'street', x: 6.9, z: LADDER_Z },
        top: { level: 'roof', x: 8.2, z: LADDER_Z },
        text: t(
            'La bola está **en la** escalera, **entre** la calle y el tejado.',
            'Die Kugel ist **auf der** Leiter, **zwischen der** Straße und dem Dach.'
        ),
        up: t('La bola **sube por** la escalera.', 'Die Kugel **klettert** die Leiter **hinauf**.'),
        down: t('La bola **baja por** la escalera.', 'Die Kugel **klettert** die Leiter **hinunter**.'),
        arriveTop: t(
            'La bola **llega arriba**, al tejado de la oficina de correos.',
            'Die Kugel **kommt oben** auf dem Dach der Post **an**.'
        ),
        arriveBottom: t('La bola **llega abajo**, a la calle.', 'Die Kugel **kommt unten** auf der Straße **an**.')
    },
    ...MANHOLES.map((m): Ladder => ({
        id: `ladder-${m.id}`,
        x: m.x,
        z: m.z,
        bottom: { level: 'sewer', x: m.x, z: m.z },
        top: { level: 'street', x: m.x, z: m.z },
        text: t(
            'La bola está **en la** escalera, **entre** la calle y la alcantarilla.',
            'Die Kugel ist **auf der** Leiter, **zwischen der** Straße und der Kanalisation.'
        ),
        up: t(
            'La bola **sube por** la escalera **hacia** la calle.',
            'Die Kugel **klettert** die Leiter **hinauf, zur** Straße.'
        ),
        down: t(
            'La bola **baja por** la escalera **a la** alcantarilla.',
            'Die Kugel **klettert** die Leiter **hinunter in die** Kanalisation.'
        ),
        arriveTop: t('La bola **sale de** la alcantarilla.', 'Die Kugel **kommt aus der** Kanalisation **heraus**.'),
        arriveBottom: t(
            'La bola **llega abajo**, a la alcantarilla.',
            'Die Kugel **kommt unten** in der Kanalisation **an**.'
        )
    }))
];

// ---------------------------------------------------------------------------------------------
// Zones: where the ball is. The zone with the highest priority that contains the ball wins, and
// the ball keeps its zone until it is clearly outside it (see the narrator), so neighbouring
// zones don't flicker. Broad areas have low priorities; objects inside them have higher ones.

/** Where a relation arrow starts: the nearest point of a box, a point above the ball, or a fixed point */
export type Ref = { box: Rect; y: number } | { above: number } | { at: [number, number, number] };

export interface Zone {
    level: LevelId;
    shape: Shape;
    prio: number;
    text: Text;
    refs?: Ref[];
    hl?: string[];
}

const facade = (id: string): Ref => ({ box: BUILDINGS.find((b) => b.id === id)!.r, y: 1.2 });
const houseFront: Ref = { box: rect(-10, 10, -40, -32.5), y: 1.5 };
const cafeBox: Ref = { box: CAFE.r, y: 1.2 };

const zone = (
    level: LevelId,
    shape: Shape,
    prio: number,
    es: string,
    de: string,
    refs: Ref[] = [],
    hl: string[] = []
): Zone => ({
    level,
    shape,
    prio,
    text: t(es, de),
    refs,
    hl
});

const S = 'street';

/** The three stretches of the street, each with a building on either side */
const BANDS = [
    {
        z0: 1,
        z1: 14,
        L: 'cafe',
        R: 'farmacia',
        esL: 'el café',
        esR: 'la farmacia',
        deL: 'Café',
        deR: 'Apotheke',
        gL: 'n',
        gR: 'f'
    },
    {
        z0: -9.5,
        z1: 1,
        L: 'cine',
        R: 'correos',
        esL: 'el cine',
        esR: 'la oficina de correos',
        deL: 'Kino',
        deR: 'Post',
        gL: 'n',
        gR: 'f'
    },
    {
        z0: -20,
        z1: -9.5,
        L: 'super',
        R: 'panaderia',
        esL: 'el supermercado',
        esR: 'la panadería',
        deL: 'Supermarkt',
        deR: 'Bäckerei',
        gL: 'm',
        gR: 'f'
    }
] as const;

/** ("delante", "el cine") → "**delante del** cine": the preposition marked, the noun not */
const esPrep = (prep: string, np: string) =>
    np.startsWith('el ') ? `**${prep} del** ${np.slice(3)}` : `**${prep} de la** ${np.slice(3)}`;
/** ("vor", "f", "Apotheke") → "**vor der** Apotheke", with the dative article */
const dePrep = (prep: string, g: 'm' | 'f' | 'n', n: string) => `**${prep} ${g === 'f' ? 'der' : 'dem'}** ${n}`;
const deDat = (g: 'm' | 'f' | 'n', n: string) => `${g === 'f' ? 'der' : 'dem'} ${n}`;

const bandRefs = (id: string): Ref => (id === 'cafe' ? cafeBox : facade(id));

const bandZones: Zone[] = BANDS.flatMap((b) => [
    zone(
        S,
        R(rect(-7.5, -4, b.z0, b.z1)),
        10,
        `La bola está ${esPrep('delante', b.esL)}, ${esPrep('enfrente', b.esR)}.`,
        `Die Kugel ist ${dePrep('vor', b.gL, b.deL)}, ${dePrep('gegenüber', b.gR, b.deR)}.`,
        [bandRefs(b.L), bandRefs(b.R)],
        [b.L, b.R]
    ),
    zone(
        S,
        R(rect(4, 7.5, b.z0, b.z1)),
        10,
        `La bola está ${esPrep('delante', b.esR)}, ${esPrep('enfrente', b.esL)}.`,
        `Die Kugel ist ${dePrep('vor', b.gR, b.deR)}, ${dePrep('gegenüber', b.gL, b.deL)}.`,
        [bandRefs(b.R), bandRefs(b.L)],
        [b.R, b.L]
    ),
    zone(
        S,
        R(rect(-4, 4, b.z0, b.z1)),
        10,
        `La bola está **en medio de** la calle, **entre** ${b.esL} y ${b.esR}.`,
        `Die Kugel ist **mitten auf der** Straße, ${dePrep('zwischen', b.gL, b.deL)} und ${deDat(b.gR, b.deR)}.`,
        [bandRefs(b.L), bandRefs(b.R)],
        [b.L, b.R]
    )
]);

const fountainSector = (angle: number) => ({
    kind: 'sector' as const,
    x: FOUNTAIN.x,
    z: FOUNTAIN.z,
    r: 2.7,
    angle,
    half: Math.PI / 4
});
const fountainRef: Ref = { at: [FOUNTAIN.x, 0.6, FOUNTAIN.z] };

const tableZones: Zone[] = TABLES.map((tb) =>
    zone(
        S,
        C(tb.x, tb.z, TABLE_RADIUS),
        45,
        `La bola está **debajo de** la mesa, ${tb.where.es}.`,
        `Die Kugel ist **unter dem** Tisch, ${tb.where.de}.`,
        [{ above: TABLE_TOP }],
        [`${tb.id}-table`]
    )
);

export const ZONES: Zone[] = [
    ...bandZones,
    zone(
        S,
        R(rect(-4, 4, 10, 14)),
        12,
        'La bola está **al principio de** la calle de la Luna, **cerca de** nosotros y **lejos de** la casa azul.',
        'Die Kugel ist **am Anfang der** Calle de la Luna, **nah bei** uns und **weit weg vom** blauen Haus.',
        [],
        ['house']
    ),
    // The end of the street and the crossing
    zone(
        S,
        R(rect(-7.5, -4, -23.5, -20)),
        10,
        'La bola está **en la esquina**, **al lado del** supermercado.',
        'Die Kugel ist **an der Ecke**, **neben dem** Supermarkt.',
        [facade('super')],
        ['super']
    ),
    zone(
        S,
        R(rect(4, 7.5, -23.5, -20)),
        10,
        'La bola está **en la esquina**, **al lado de** la panadería.',
        'Die Kugel ist **an der Ecke**, **neben der** Bäckerei.',
        [facade('panaderia')],
        ['panaderia']
    ),
    zone(
        S,
        R(rect(-4, 4, -23.5, -20)),
        10,
        'La bola está **al final de** la calle de la Luna, **cerca de** la fuente.',
        'Die Kugel ist **am Ende der** Calle de la Luna, **nahe beim** Brunnen.',
        [fountainRef],
        ['fountain']
    ),
    zone(
        S,
        R(STREET.crossing),
        20,
        'La bola está **en el** paso de cebra, **al final de** la calle.',
        'Die Kugel ist **auf dem** Zebrastreifen, **am Ende der** Straße.'
    ),
    zone(
        S,
        R(rect(-4, 4, -29, -23.5)),
        10,
        'La bola está **en el** cruce, **al final de** la calle de la Luna.',
        'Die Kugel ist **auf der** Kreuzung, **am Ende der** Calle de la Luna.'
    ),
    zone(
        S,
        R(rect(-34, -4, -32.5, -20)),
        9,
        'La bola está **en la** avenida del Sol, **a la izquierda de** la fuente.',
        'Die Kugel ist **auf der** Avenida del Sol, **links vom** Brunnen.',
        [fountainRef],
        ['fountain']
    ),
    zone(
        S,
        R(rect(4, 34, -32.5, -20)),
        9,
        'La bola está **en la** avenida del Sol, **a la derecha de** la fuente.',
        'Die Kugel ist **auf der** Avenida del Sol, **rechts vom** Brunnen.',
        [fountainRef],
        ['fountain']
    ),
    zone(
        S,
        R(rect(-34, -16, -32.5, -20)),
        11,
        'La bola está **lejos de** la fuente, **a la izquierda**, en la avenida del Sol.',
        'Die Kugel ist **weit weg vom** Brunnen, **links**, auf der Avenida del Sol.',
        [fountainRef],
        ['fountain']
    ),
    zone(
        S,
        R(rect(16, 34, -32.5, -20)),
        11,
        'La bola está **lejos de** la fuente, **a la derecha**, en la avenida del Sol.',
        'Die Kugel ist **weit weg vom** Brunnen, **rechts**, auf der Avenida del Sol.',
        [fountainRef],
        ['fountain']
    ),
    zone(
        S,
        R(rect(-10, 10, -32.5, -29)),
        11,
        'La bola está **delante de** la casa azul, **al otro lado de** la avenida del Sol.',
        'Die Kugel ist **vor dem** blauen Haus, **auf der anderen Seite der** Avenida del Sol.',
        [houseFront],
        ['house']
    ),
    // Around the fountain, as we see it
    zone(
        S,
        fountainSector(Math.PI / 2),
        30,
        'La bola está **delante de** la fuente.',
        'Die Kugel ist **vor dem** Brunnen.',
        [fountainRef],
        ['fountain']
    ),
    zone(
        S,
        fountainSector(-Math.PI / 2),
        30,
        'La bola está **detrás de** la fuente.',
        'Die Kugel ist **hinter dem** Brunnen.',
        [fountainRef],
        ['fountain']
    ),
    zone(
        S,
        fountainSector(Math.PI),
        30,
        'La bola está **a la izquierda de** la fuente.',
        'Die Kugel ist **links vom** Brunnen.',
        [fountainRef],
        ['fountain']
    ),
    zone(
        S,
        fountainSector(0),
        30,
        'La bola está **a la derecha de** la fuente.',
        'Die Kugel ist **rechts vom** Brunnen.',
        [fountainRef],
        ['fountain']
    ),
    // In the fountain's basin; the ball can only be this close to the fountain once it climbed in
    zone(
        S,
        C(FOUNTAIN.x, FOUNTAIN.z, FOUNTAIN.inner),
        50,
        'La bola está **dentro de** la fuente, **rodeada de** agua.',
        'Die Kugel ist **im** Brunnen, **von** Wasser **umgeben**.',
        [],
        ['fountain']
    ),
    // The blue house, its archway and the patio behind it
    zone(
        S,
        R(ARCH.r),
        30,
        'La bola está **debajo del** arco, en el pasaje de la casa azul.',
        'Die Kugel ist **unter dem** Torbogen, in der Durchfahrt des blauen Hauses.',
        [{ above: ARCH.height }],
        ['house']
    ),
    zone(
        S,
        R(STREET.patio),
        20,
        'La bola está **detrás de** la casa azul, en el patio.',
        'Die Kugel ist **hinter dem** blauen Haus, im Hof.',
        [houseFront],
        ['house']
    ),
    zone(
        S,
        C(TREE.x, TREE.z, TREE.canopy),
        30,
        'La bola está **debajo del** árbol, en el patio.',
        'Die Kugel ist **unter dem** Baum, im Hof.',
        [{ above: 2.6 }],
        ['tree']
    ),
    // Café terrace and the bakery's sunshade
    zone(
        S,
        R(CAFE.awning.r),
        25,
        'La bola está **debajo del** toldo, **delante del** café.',
        'Die Kugel ist **unter der** Markise, **vor dem** Café.',
        [{ above: 2.6 }],
        ['toldo']
    ),
    zone(
        S,
        C(SOMBRILLA.x, SOMBRILLA.z, SOMBRILLA.r),
        25,
        'La bola está **debajo de** la sombrilla, **delante de** la panadería.',
        'Die Kugel ist **unter dem** Sonnenschirm, **vor der** Bäckerei.',
        [{ above: SOMBRILLA.y }],
        ['sombrilla']
    ),
    ...tableZones,
    // Street furniture
    zone(
        S,
        C(LAMP.x, LAMP.z, 1.2),
        30,
        'La bola está **junto a** la farola.',
        'Die Kugel ist **neben der** Laterne.',
        [{ at: [LAMP.x, 1, LAMP.z] }],
        ['farola']
    ),
    zone(
        S,
        C(BIN.x, BIN.z, 1.1),
        30,
        'La bola está **junto a** la papelera, **delante del** supermercado.',
        'Die Kugel ist **neben dem** Mülleimer, **vor dem** Supermarkt.',
        [{ at: [BIN.x, 0.6, BIN.z] }],
        ['papelera']
    ),
    zone(
        S,
        R(rect(BENCH.x0 - 0.8, BENCH.x1, BENCH.z0 - 0.6, BENCH.z1 + 0.6)),
        30,
        'La bola está **al lado del** banco, **delante de** la oficina de correos.',
        'Die Kugel ist **neben der** Sitzbank, **vor der** Post.',
        [{ at: [6.8, 0.5, -1.3] }],
        ['bench']
    ),
    zone(
        S,
        R(rect(6.4, 7.5, LADDER_Z - 0.7, LADDER_Z + 0.7)),
        35,
        'La bola está **al pie de** la escalera de la oficina de correos.',
        'Die Kugel ist **am Fuß der** Leiter an der Post.',
        [{ at: [7.4, 2.5, LADDER_Z] }],
        ['ladder-correos']
    ),
    ...MANHOLES.map((m) =>
        zone(
            S,
            C(m.x, m.z, 0.65),
            35,
            'La bola está **sobre** la tapa de la alcantarilla.',
            'Die Kugel ist **auf dem** Gullydeckel.',
            [{ at: [m.x, 0.05, m.z] }],
            [m.id]
        )
    ),
    // The alley between the café and the cinema
    zone(
        S,
        R(STREET.alley),
        30,
        'La bola está **en el** callejón, **entre** el café y el cine.',
        'Die Kugel ist **in der** Gasse, **zwischen dem** Café und dem Kino.',
        [cafeBox, facade('cine')],
        ['cafe', 'cine']
    ),
    // Inside the café
    zone(
        S,
        R(rect(cr.x0, cr.x1 - w, cr.z0, cr.z1)),
        30,
        'La bola está **dentro del** café.',
        'Die Kugel ist **drinnen im** Café.',
        [],
        ['cafe']
    ),
    zone(
        S,
        R(rect(cr.x1 - 1.2, cr.x1 - w, cr.z0, cr.z1)),
        38,
        'La bola está **dentro del** café, **junto a** la ventana.',
        'Die Kugel ist **drinnen im** Café, **am** Fenster.',
        [],
        ['cafe']
    ),
    zone(
        S,
        R(rect(cr.x0, CAFE.counter.x0, CAFE.counter.z0, CAFE.counter.z1)),
        40,
        'La bola está **detrás del** mostrador.',
        'Die Kugel ist **hinter der** Theke.',
        [{ box: CAFE.counter, y: 0.9 }],
        ['mostrador']
    ),
    zone(
        S,
        R(rect(CAFE.counter.x1, CAFE.counter.x1 + 1.1, CAFE.counter.z0, CAFE.counter.z1)),
        40,
        'La bola está **delante del** mostrador, **dentro del** café.',
        'Die Kugel ist **vor der** Theke, **drinnen im** Café.',
        [{ box: CAFE.counter, y: 0.9 }],
        ['mostrador']
    ),
    zone(
        S,
        R(rect(cr.x1 - 0.7, cr.x1 + 0.3, CAFE.door.z0, CAFE.door.z1)),
        46,
        'La bola está **en la puerta del** café.',
        'Die Kugel ist **in der Tür des** Cafés.',
        [],
        ['cafe']
    ),
    // Up on the roof
    zone(
        'roof',
        R(ROOF.r),
        10,
        'La bola está **arriba, en el** tejado de la oficina de correos.',
        'Die Kugel ist **oben, auf dem** Dach der Post.',
        [],
        ['correos']
    ),
    zone(
        'roof',
        R(rect(ROOF.r.x0, ROOF.r.x0 + 1.2, LADDER_Z - 0.8, LADDER_Z + 0.8)),
        35,
        'La bola está **en el** tejado, **al lado de** la escalera.',
        'Die Kugel ist **auf dem** Dach, **neben der** Leiter.',
        [{ at: [7.4, 5, LADDER_Z] }],
        ['ladder-correos']
    ),
    // Down in the sewer
    zone(
        'sewer',
        R(SEWER),
        10,
        'La bola está **abajo, en la** alcantarilla, **debajo de** la calle.',
        'Die Kugel ist **unten in der** Kanalisation, **unter der** Straße.',
        [{ above: 0.1 }]
    ),
    ...MANHOLES.map((m) =>
        zone(
            'sewer',
            C(m.x, m.z, 0.8),
            35,
            'La bola está **en la** alcantarilla, **debajo de** la tapa.',
            'Die Kugel ist **in der** Kanalisation, **unter dem** Gullydeckel.',
            [{ above: 0.05 }],
            [m.id]
        )
    )
];

// ---------------------------------------------------------------------------------------------
// Areas: entering or leaving them is told as a movement

export interface Area {
    level: LevelId;
    shape: Shape;
    enter?: Text;
    exit?: Text;
}

export const AREAS: Area[] = [
    {
        level: S,
        shape: R(rect(cr.x0, cr.x1 - w, cr.z0, cr.z1)),
        enter: t('La bola **entra en** el café.', 'Die Kugel **geht ins** Café **hinein**.'),
        exit: t(
            'La bola **sale del** café: ahora está **fuera**.',
            'Die Kugel **kommt aus dem** Café: jetzt ist sie **draußen**.'
        )
    },
    {
        level: S,
        shape: R(STREET.alley),
        enter: t('La bola **entra en** el callejón.', 'Die Kugel rollt **in die** Gasse.'),
        exit: t('La bola **sale del** callejón.', 'Die Kugel rollt **aus der** Gasse.')
    },
    {
        level: S,
        shape: C(FOUNTAIN.x, FOUNTAIN.z, FOUNTAIN.inner),
        enter: t('La bola **se mete en** la fuente.', 'Die Kugel **steigt in den** Brunnen.'),
        exit: t('La bola **sale de** la fuente.', 'Die Kugel **steigt aus dem** Brunnen.')
    },
    {
        level: S,
        shape: R(ARCH.r),
        enter: t('La bola **pasa por debajo del** arco.', 'Die Kugel rollt **unter dem** Torbogen **hindurch**.')
    },
    {
        level: S,
        shape: R(STREET.patio),
        enter: t(
            'La bola **pasa a través del** arco y llega al patio.',
            'Die Kugel rollt **durch den** Torbogen und kommt in den Hof.'
        )
    },
    {
        level: S,
        shape: R(CAFE.awning.r),
        enter: t('La bola **se mete debajo del** toldo.', 'Die Kugel rollt **unter die** Markise.')
    },
    {
        level: S,
        shape: C(SOMBRILLA.x, SOMBRILLA.z, SOMBRILLA.r),
        enter: t('La bola **se mete debajo de** la sombrilla.', 'Die Kugel rollt **unter den** Sonnenschirm.')
    },
    ...TABLES.map((tb): Area => ({
        level: S,
        shape: C(tb.x, tb.z, TABLE_RADIUS),
        enter: t('La bola **se mete debajo de** la mesa.', 'Die Kugel rollt **unter den** Tisch.')
    })),
    {
        level: S,
        shape: R(rect(-4, 4, -29, -21)),
        enter: t('La bola **llega hasta el final de** la calle.', 'Die Kugel rollt **bis zum Ende der** Straße.')
    }
];

/** The two sidewalks of the calle de la Luna, for "La bola cruza la calle" */
export const SIDEWALKS = { L: rect(-7.5, -4, -20, 14), R: rect(4, 7.5, -20, 14) };

/** The crossing, where turning left or right leads into the avenida del Sol */
export const JUNCTION = rect(-4, 4, -29.5, -21);
