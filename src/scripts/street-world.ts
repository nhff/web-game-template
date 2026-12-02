import type { Entity } from 'playcanvas';
import {
    ADDRESS_CLAMP_TO_EDGE,
    BLEND_NORMAL,
    Color,
    PIXELFORMAT_RGBA8,
    Script,
    StandardMaterial,
    Texture
} from 'playcanvas';

import {
    ARCH,
    BENCH,
    BIN,
    BUILDINGS,
    CAFE,
    CHAIR_OFFSET,
    CHAIR_SEAT,
    FOUNTAIN,
    LADDER_Z,
    LAMP,
    LEVEL_Y,
    MANHOLES,
    ROOF,
    SEWER,
    SOMBRILLA,
    STREET,
    TABLE_RADIUS,
    TABLE_TOP,
    TABLES,
    TREE
} from '../game/level';
import type { Building, Rect } from '../game/level';
import { material, part, register, revealable } from '../game/scene-tools';

/**
 * Builds the street from primitives, following the layout in src/game/level.ts.
 *
 * Use in index.html:
 *   <pc-entity name="world"><pc-script><pc-script-instance name="streetWorld"></pc-script-instance></pc-script></pc-entity>
 */
export class StreetWorld extends Script {
    static scriptName = 'streetWorld';

    private root!: Entity;

    initialize() {
        this.app.scene.ambientLight = new Color(0.42, 0.44, 0.5);
        this.root = this.entity;
        this.buildGround();
        for (const b of BUILDINGS) this.buildBuilding(b);
        this.buildArch();
        this.buildCafe();
        this.buildFurniture();
        this.buildLadders();
        this.buildPatio();
    }

    /** A box spanning a rect from y0 to y1 */
    private slab(r: Rect, y0: number, y1: number, mat: StandardMaterial, id?: string, shadows = true) {
        return part(
            this.root,
            'box',
            [(r.x0 + r.x1) / 2, (y0 + y1) / 2, (r.z0 + r.z1) / 2],
            [r.x1 - r.x0, y1 - y0, r.z1 - r.z0],
            mat,
            { id, shadows }
        );
    }

    private buildGround() {
        const asphalt = material('#4a4d55');
        const walk = material('#b9b3a8');
        const line = material('#f2f2ee');
        // The ground, with the street over the sewer as a lid of its own that can be seen through
        const sw = SEWER;
        for (const r of [
            { x0: -40, x1: sw.x0, z0: -50, z1: 20 },
            { x0: sw.x1, x1: 40, z0: -50, z1: 20 },
            { x0: sw.x0, x1: sw.x1, z0: -50, z1: sw.z0 },
            { x0: sw.x0, x1: sw.x1, z0: sw.z1, z1: 20 }
        ]) {
            this.slab(r, -0.1, 0, asphalt, undefined, false);
        }
        this.slab(sw, -0.1, 0, revealable('sewer', material('#4a4d55')), undefined, false);
        for (const r of [
            STREET.walkL,
            STREET.walkR,
            STREET.walkSouthL,
            STREET.walkSouthR,
            STREET.walkNorth,
            STREET.alley
        ]) {
            this.slab(r, 0, 0.03, walk, undefined, false);
        }
        this.slab(STREET.patio, 0, 0.03, material('#a9b58f'), undefined, false);
        // Centre line of the calle de la Luna and the avenida del Sol
        for (let z = 12; z > -20; z -= 3)
            this.slab({ x0: -0.07, x1: 0.07, z0: z - 1.4, z1: z }, 0, 0.012, line, undefined, false);
        for (const s of [-1, 1]) {
            for (let x = 6; x < 34; x += 3) {
                this.slab({ x0: s * x, x1: s * x + 1.4 * s, z0: -26.32, z1: -26.18 }, 0, 0.012, line, undefined, false);
            }
        }
        // Zebra crossing
        const c = STREET.crossing;
        for (let x = c.x0 + 0.3; x < c.x1; x += 0.9)
            this.slab({ x0: x, x1: x + 0.5, z0: c.z0, z1: c.z1 }, 0, 0.014, line, undefined, false);
        // Sewer tunnel under the street: floor, walls, a channel of water and a pipe
        const y = LEVEL_Y.sewer;
        const stone = material('#56645b', { emissive: '#1b241f' });
        this.slab(sw, y - 0.1, y, material('#3a463f', { emissive: '#141a16' }), undefined, false);
        for (const r of [
            { x0: sw.x0 - 0.2, x1: sw.x0, z0: sw.z0 - 0.2, z1: sw.z1 + 0.2 },
            { x0: sw.x1, x1: sw.x1 + 0.2, z0: sw.z0 - 0.2, z1: sw.z1 + 0.2 },
            { x0: sw.x0, x1: sw.x1, z0: sw.z0 - 0.2, z1: sw.z0 },
            { x0: sw.x0, x1: sw.x1, z0: sw.z1, z1: sw.z1 + 0.2 }
        ]) {
            this.slab(r, y, -0.1, stone, undefined, false);
        }
        const mid = (sw.x0 + sw.x1) / 2;
        this.slab(
            { x0: mid - 0.3, x1: mid + 0.3, z0: sw.z0, z1: sw.z1 },
            y,
            y + 0.02,
            material('#3f7f9f', { emissive: '#10303f' }),
            undefined,
            false
        );
        part(
            this.root,
            'cylinder',
            [sw.x1 - 0.25, y + 2, (sw.z0 + sw.z1) / 2],
            [0.3, sw.z1 - sw.z0, 0.3],
            material('#8a6d52'),
            { rot: [90, 0, 0], shadows: false }
        );
    }

    private sign(text: string, bg: string, fg: string): StandardMaterial {
        const canvas = document.createElement('canvas');
        canvas.width = 512;
        canvas.height = 128;
        const ctx = canvas.getContext('2d')!;
        ctx.fillStyle = bg;
        ctx.fillRect(0, 0, 512, 128);
        ctx.strokeStyle = fg;
        ctx.lineWidth = 8;
        ctx.strokeRect(8, 8, 496, 112);
        ctx.fillStyle = fg;
        ctx.font = 'bold 64px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(text, 256, 68, 470);
        const tex = new Texture(this.app.graphicsDevice, {
            width: 512,
            height: 128,
            format: PIXELFORMAT_RGBA8,
            mipmaps: true,
            addressU: ADDRESS_CLAMP_TO_EDGE,
            addressV: ADDRESS_CLAMP_TO_EDGE
        });
        tex.setSource(canvas);
        const m = new StandardMaterial();
        m.diffuseMap = tex;
        m.emissiveMap = tex;
        m.emissive = new Color(0.55, 0.55, 0.55);
        m.update();
        return m;
    }

    /** A sign hanging out from the facade and facing the camera, so it reads from the street */
    private bladeSign(b: Building, text: string, z = b.r.z1 - 0.6) {
        const m = this.sign(text, '#1d2a44', '#ffe9a8');
        const x = b.side === 'L' ? b.r.x1 + 1.1 : b.r.x0 - 1.1;
        const y = Math.min(b.height - 0.6, 3.1);
        part(this.root, 'box', [x, y, z - 0.04], [2, 0.5, 0.06], material('#1d2a44'), { shadows: true });
        part(this.root, 'plane', [x, y, z], [1.9, 1, 0.46], m, { rot: [90, 0, 0], shadows: false });
        part(
            this.root,
            'box',
            [(x + (b.side === 'L' ? b.r.x1 : b.r.x0)) / 2, y + 0.3, z - 0.04],
            [Math.abs(x - (b.side === 'L' ? b.r.x1 : b.r.x0)), 0.05, 0.05],
            material('#333'),
            { shadows: false }
        );
    }

    private buildBuilding(b: Building) {
        const wall = material(b.color);
        register(b.side === 'none' ? undefined : b.id, wall);
        this.slab(b.r, 0, b.height, wall, b.side === 'none' ? undefined : b.id);
        this.slab(
            { x0: b.r.x0 - 0.15, x1: b.r.x1 + 0.15, z0: b.r.z0 - 0.15, z1: b.r.z1 + 0.15 },
            b.height,
            b.height + 0.25,
            material('#6b6259')
        );
        if (b.side === 'none') return;
        this.facade(b);
        if (b.sign) this.bladeSign(b, b.sign);
    }

    /** Windows, shop windows and a door on the side facing the street */
    private facade(b: Building) {
        const glass = material('#2f4057', { emissive: '#0b1220' });
        const door = material('#5b3b26');
        const [a0, a1] = b.side === 'N' ? [b.r.x0, b.r.x1] : [b.r.z0, b.r.z1];
        const at = (u: number, y: number, du: number, dy: number, m: StandardMaterial) => {
            if (b.side === 'L') part(this.root, 'box', [b.r.x1 + 0.03, y, u], [0.06, dy, du], m, { shadows: false });
            else if (b.side === 'R')
                part(this.root, 'box', [b.r.x0 - 0.03, y, u], [0.06, dy, du], m, { shadows: false });
            else part(this.root, 'box', [u, y, b.r.z1 + 0.03], [du, dy, 0.06], m, { shadows: false });
        };
        const len = a1 - a0;
        const mid = (a0 + a1) / 2;
        // Ground floor: a door in the middle, shop windows either side (the blue house has its arch)
        if (b.id !== 'house') {
            at(mid, 1.1, 1.2, 2.2, door);
            for (let u = a0 + 1.6; u < a1 - 1; u += 3) {
                if (Math.abs(u - mid) > 1.6) at(u, 1.3, 2, 1.5, glass);
            }
        } else {
            for (let u = a0 + 1.2; u < a1 - 0.8; u += 2.2) at(u, 1.5, 1.1, 1.3, glass);
        }
        // Upper floors
        for (let y = 2.9; y + 0.8 < b.height; y += 1.5) {
            const n = Math.max(1, Math.floor(len / 2.2));
            for (let i = 0; i < n; i++) at(a0 + (len / n) * (i + 0.5), y, 1, 0.9, glass);
        }
    }

    private buildArch() {
        const wall = material('#5a7fc4');
        register('house', wall);
        this.slab({ ...ARCH.r }, ARCH.height, 6.5, wall, 'house');
        // A darker band to mark the opening of the archway
        this.slab(
            { x0: ARCH.r.x0 - 0.3, x1: ARCH.r.x1 + 0.3, z0: ARCH.r.z1, z1: ARCH.r.z1 + 0.12 },
            ARCH.height,
            ARCH.height + 0.4,
            material('#3d5a94')
        );
    }

    private buildCafe() {
        const r = CAFE.r;
        const h = CAFE.height;
        const w = CAFE.wall;
        const wall = material('#c9a7d8');
        register('cafe', wall);
        // Roof, front and the wall towards the camera hide the room: they fade while the ball is inside
        const shell = revealable('cafe', material('#c9a7d8'));
        register('cafe', shell);
        const glass = material('#a8d4ff');
        glass.blendType = BLEND_NORMAL;
        glass.opacity = 0.25;
        glass.depthWrite = false;
        glass.update();
        this.slab(r, 0, 0.04, material('#9c7652'), undefined, false);
        this.slab({ x0: r.x0, x1: r.x0 + w, z0: r.z0, z1: r.z1 }, 0, h, wall, 'cafe');
        this.slab({ x0: r.x0, x1: r.x1, z0: r.z1 - w, z1: r.z1 }, 0, h, shell, 'cafe');
        this.slab({ x0: r.x0, x1: r.x1, z0: r.z0, z1: r.z0 + w }, 0, h, wall, 'cafe');
        this.slab(
            { x0: r.x0 - 0.15, x1: r.x1 + 0.15, z0: r.z0 - 0.15, z1: r.z1 + 0.15 },
            h,
            h + 0.2,
            revealable('cafe', material('#6b6259'))
        );
        // Front wall: sill, shop windows, door opening and lintel
        const fx: Rect = { x0: r.x1 - w, x1: r.x1, z0: 0, z1: 0 };
        const { z0: d0, z1: d1 } = CAFE.door;
        const top = 2.6;
        for (const [z0, z1] of [
            [r.z0, d0],
            [d1, r.z1]
        ]) {
            this.slab({ ...fx, z0, z1 }, 0, 0.8, shell, 'cafe');
            this.slab({ ...fx, z0, z1: z0 + 0.4 }, 0, top, shell, 'cafe');
            this.slab({ ...fx, z0: z1 - 0.4, z1 }, 0, top, shell, 'cafe');
            if (z1 - z0 > 1.2)
                part(
                    this.root,
                    'box',
                    [r.x1 - w / 2, (0.8 + top) / 2, (z0 + z1) / 2],
                    [0.05, top - 0.8, z1 - z0 - 0.8],
                    glass,
                    { shadows: false }
                );
        }
        this.slab({ ...fx, z0: r.z0, z1: r.z1 }, top, h, shell, 'cafe');
        this.slab({ x0: r.x0, x1: r.x1, z0: r.z0, z1: r.z1 }, h - 0.2, h, shell, 'cafe');
        // Counter with a coffee machine, and shelves on the back wall
        const counter = material('#7a4a2a');
        this.slab(CAFE.counter, 0, 1.1, counter, 'mostrador');
        const c = CAFE.counter;
        part(this.root, 'box', [(c.x0 + c.x1) / 2, 1.3, c.z0 + 1], [0.5, 0.4, 0.5], material('#b8bcc4'));
        for (const y of [1.6, 2.3])
            this.slab({ x0: r.x0 + w, x1: r.x0 + w + 0.35, z0: c.z0, z1: c.z1 }, y, y + 0.06, counter);
        // Striped awning over the terrace, sloping down towards the street
        const a = CAFE.awning;
        const len = a.r.x1 - a.r.x0;
        const drop = a.yWall - a.yOuter;
        const angle = (Math.atan2(drop, len) * 180) / Math.PI;
        const stripes = [revealable('cafe', material('#d9483b')), revealable('cafe', material('#f4efe6'))];
        stripes.forEach((m) => register('toldo', m));
        const n = 10;
        const sw = (a.r.z1 - a.r.z0) / n;
        for (let i = 0; i < n; i++) {
            part(
                this.root,
                'box',
                [(a.r.x0 + a.r.x1) / 2, (a.yWall + a.yOuter) / 2, a.r.z0 + sw * (i + 0.5)],
                [Math.hypot(len, drop), 0.05, sw],
                stripes[i % 2],
                { rot: [0, 0, -angle], id: 'toldo' }
            );
        }
        // The sign hangs at the far end of the awning, so it doesn't hide the door
        this.bladeSign({ id: 'cafe', r, height: h, color: '', side: 'L' }, 'CAFÉ', a.r.z0 + 0.4);
    }

    private buildFurniture() {
        // Tables with two chairs each
        const wood = material('#8a5a3b');
        for (const tb of TABLES) {
            const top = material('#e8e2d6');
            part(
                this.root,
                'cylinder',
                [tb.x, TABLE_TOP - 0.03, tb.z],
                [TABLE_RADIUS * 2, 0.06, TABLE_RADIUS * 2],
                top,
                { id: `${tb.id}-table` }
            );
            part(this.root, 'cylinder', [tb.x, TABLE_TOP / 2, tb.z], [0.1, TABLE_TOP, 0.1], wood);
            for (const s of [1, -1]) {
                const id = `${tb.id}-chair${s > 0 ? 'a' : 'b'}`;
                const seat = material('#2f6f8f');
                const z = tb.z + s * CHAIR_OFFSET;
                part(this.root, 'box', [tb.x, CHAIR_SEAT - 0.03, z], [0.5, 0.06, 0.5], seat, { id });
                part(this.root, 'cylinder', [tb.x, CHAIR_SEAT / 2, z], [0.08, CHAIR_SEAT, 0.08], wood);
                part(this.root, 'box', [tb.x, CHAIR_SEAT + 0.3, z + s * 0.22], [0.5, 0.6, 0.06], seat, { id });
            }
        }
        // The bakery's sunshade, its pole through the table
        const shade = material('#2e9b6a');
        part(
            this.root,
            'cylinder',
            [SOMBRILLA.x, SOMBRILLA.y / 2 + 0.2, SOMBRILLA.z],
            [0.07, SOMBRILLA.y + 0.4, 0.07],
            material('#ddd')
        );
        part(
            this.root,
            'cone',
            [SOMBRILLA.x, SOMBRILLA.y + 0.3, SOMBRILLA.z],
            [SOMBRILLA.r * 2, 0.6, SOMBRILLA.r * 2],
            shade,
            { id: 'sombrilla' }
        );
        // Bench
        const bench = material('#7b5236');
        const b = BENCH;
        this.slab(b, CHAIR_SEAT - 0.08, CHAIR_SEAT, bench, 'bench');
        this.slab({ x0: b.x1 - 0.08, x1: b.x1, z0: b.z0, z1: b.z1 }, CHAIR_SEAT, CHAIR_SEAT + 0.5, bench, 'bench');
        for (const z of [b.z0 + 0.15, b.z1 - 0.15])
            this.slab(
                { x0: b.x0 + 0.1, x1: b.x1 - 0.1, z0: z - 0.04, z1: z + 0.04 },
                0,
                CHAIR_SEAT - 0.08,
                material('#333')
            );
        // Street lamp
        const lamp = material('#2d3436');
        register('farola', lamp);
        part(this.root, 'cylinder', [LAMP.x, 2, LAMP.z], [0.15, 4, 0.15], lamp, { id: 'farola' });
        part(this.root, 'box', [LAMP.x - 0.5, 3.95, LAMP.z], [1, 0.08, 0.08], lamp, { id: 'farola' });
        part(
            this.root,
            'sphere',
            [LAMP.x - 0.95, 3.8, LAMP.z],
            [0.35, 0.35, 0.35],
            material('#fff3c4', { emissive: '#ffe08a' })
        );
        // Litter bin
        part(this.root, 'cylinder', [BIN.x, 0.4, BIN.z], [BIN.r * 2, 0.8, BIN.r * 2], material('#3c8d4e'), {
            id: 'papelera'
        });
        // Manhole covers
        for (const m of MANHOLES)
            part(this.root, 'cylinder', [m.x, 0.02, m.z], [1.1, 0.04, 1.1], revealable('sewer', material('#2a2a2a')), {
                id: m.id,
                shadows: false
            });
        // Fountain in the middle of the crossing
        const stone = material('#c9c2b4');
        register('fountain', stone);
        part(this.root, 'cylinder', [FOUNTAIN.x, 0.25, FOUNTAIN.z], [FOUNTAIN.r * 2, 0.5, FOUNTAIN.r * 2], stone, {
            id: 'fountain'
        });
        part(
            this.root,
            'cylinder',
            [FOUNTAIN.x, 0.5, FOUNTAIN.z],
            [FOUNTAIN.r * 1.7, 0.04, FOUNTAIN.r * 1.7],
            material('#4aa3df', { emissive: '#0d3350' })
        );
        part(this.root, 'cylinder', [FOUNTAIN.x, 0.95, FOUNTAIN.z], [0.35, 1.4, 0.35], stone, { id: 'fountain' });
        part(this.root, 'cylinder', [FOUNTAIN.x, 1.65, FOUNTAIN.z], [1, 0.15, 1], stone, { id: 'fountain' });
        // Railing around the post office roof
        const rail = material('#7f8c8d');
        const rr = ROOF.r;
        const y = LEVEL_Y.roof;
        for (const r of [
            { x0: rr.x0, x1: rr.x0 + 0.08, z0: rr.z0, z1: rr.z1 },
            { x0: rr.x1 - 0.08, x1: rr.x1, z0: rr.z0, z1: rr.z1 },
            { x0: rr.x0, x1: rr.x1, z0: rr.z0, z1: rr.z0 + 0.08 },
            { x0: rr.x0, x1: rr.x1, z0: rr.z1 - 0.08, z1: rr.z1 }
        ]) {
            this.slab(r, y + 0.2, y + 0.75, rail);
        }
    }

    private ladder(id: string, x: number, z: number, y0: number, y1: number, alongX: boolean) {
        const m = material('#e67e22');
        const half = 0.28;
        for (const s of [-1, 1]) {
            const pos: [number, number, number] = alongX
                ? [x + s * half, (y0 + y1) / 2, z]
                : [x, (y0 + y1) / 2, z + s * half];
            part(this.root, 'box', pos, [0.06, y1 - y0, 0.06], m, { id });
        }
        for (let y = y0 + 0.3; y < y1; y += 0.35) {
            part(this.root, 'box', [x, y, z], alongX ? [half * 2, 0.04, 0.04] : [0.04, 0.04, half * 2], m, {
                id,
                shadows: false
            });
        }
    }

    private buildLadders() {
        this.ladder('ladder-correos', ROOF.r.x0 - 0.08, LADDER_Z, 0, LEVEL_Y.roof + 0.9, false);
        for (const m of MANHOLES) this.ladder(m.id, m.x, m.z - 0.45, LEVEL_Y.sewer, 0, true);
    }

    private buildPatio() {
        const wall = material('#b0a291');
        this.slab({ x0: -10.3, x1: 10.3, z0: -48.3, z1: -48 }, 0, 1.6, wall);
        this.slab({ x0: -10.3, x1: -10, z0: -48.3, z1: -40 }, 0, 1.6, wall);
        this.slab({ x0: 10, x1: 10.3, z0: -48.3, z1: -40 }, 0, 1.6, wall);
        const bark = material('#6d4c35');
        const leaves = material('#3f8f3a');
        register('tree', leaves);
        part(this.root, 'cylinder', [TREE.x, 1.3, TREE.z], [TREE.trunk * 2, 2.6, TREE.trunk * 2], bark, { id: 'tree' });
        part(this.root, 'sphere', [TREE.x, 3.4, TREE.z], [TREE.canopy * 2, 2.2, TREE.canopy * 2], leaves, {
            id: 'tree'
        });
        part(this.root, 'sphere', [TREE.x + 0.6, 4.2, TREE.z - 0.3], [2, 1.6, 2], leaves, { id: 'tree' });
    }
}
