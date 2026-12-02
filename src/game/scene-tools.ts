import { BLEND_NONE, Color, DITHER_BAYER4, Entity, Layer, LAYERID_WORLD, StandardMaterial } from 'playcanvas';
import type { AppBase, CameraComponent } from 'playcanvas';

/**
 * Materials of each named object, so the narrator can light up what a sentence talks about.
 * Filled by the street builder, keyed by the ids used in level.ts (`hl`).
 */
export const highlightTargets = new Map<string, StandardMaterial[]>();

export function material(color: string, opts: { emissive?: string; unlit?: boolean } = {}): StandardMaterial {
    const m = new StandardMaterial();
    m.diffuse = new Color().fromString(color);
    if (opts.emissive) m.emissive = new Color().fromString(opts.emissive);
    if (opts.unlit) {
        m.useLighting = false;
        m.emissive = new Color().fromString(color);
        m.diffuse = new Color(0, 0, 0);
    }
    m.gloss = 0.25;
    m.update();
    return m;
}

export function register(id: string | undefined, m: StandardMaterial) {
    if (!id) return;
    let list = highlightTargets.get(id);
    if (!list) highlightTargets.set(id, (list = []));
    if (!list.includes(m)) list.push(m);
}

/**
 * Materials that hide a room from the camera (the café's roof and front, the street over the
 * sewer), by group. While the ball is inside, the room reveal script dithers them away.
 */
export const revealGroups = new Map<string, StandardMaterial[]>();

export function revealable(group: string, m: StandardMaterial): StandardMaterial {
    m.opacityDither = DITHER_BAYER4;
    m.opacityShadowDither = DITHER_BAYER4;
    m.alphaDither = 1;
    m.update();
    let list = revealGroups.get(group);
    if (!list) revealGroups.set(group, (list = []));
    list.push(m);
    return m;
}

export type Primitive = 'box' | 'sphere' | 'cylinder' | 'cone' | 'plane' | 'capsule' | 'torus';

export interface PartOptions {
    /** Euler angles in degrees */
    rot?: [number, number, number];
    shadows?: boolean;
    /** Highlight id this part belongs to */
    id?: string;
}

/** Adds a primitive mesh as a child of `parent`, centred at `pos` with the size `scale` */
export function part(
    parent: Entity,
    type: Primitive,
    pos: [number, number, number],
    scale: [number, number, number],
    mat: StandardMaterial,
    opts: PartOptions = {}
): Entity {
    const e = new Entity(opts.id ?? type);
    e.addComponent('render', { type, castShadows: opts.shadows ?? true, receiveShadows: true });
    e.render!.material = mat;
    e.setLocalPosition(...pos);
    e.setLocalScale(...scale);
    if (opts.rot) e.setLocalEulerAngles(...opts.rot);
    parent.addChild(e);
    register(opts.id, mat);
    return e;
}

/**
 * A layer drawn right after the world's opaque objects, with the camera's depth still in place.
 * The ball's see-through copy and the arrows render in it.
 */
export function overlayLayer(app: AppBase): Layer {
    const layers = app.scene.layers;
    let layer = layers.getLayerByName('Overlay');
    if (!layer) {
        layer = new Layer({ name: 'Overlay' });
        const world = layers.getLayerById(LAYERID_WORLD)!;
        layers.insertOpaque(layer, layers.getOpaqueIndex(world) + 1);
    }
    for (const camera of app.root.findComponents('camera') as CameraComponent[]) {
        if (!camera.layers.includes(layer.id)) camera.layers = [...camera.layers, layer.id];
    }
    return layer;
}

/** A material for the overlay that ignores depth, so arrows stay visible behind walls */
export function overlayMaterial(color: string): StandardMaterial {
    const m = material(color, { unlit: true });
    m.blendType = BLEND_NONE;
    m.depthTest = false;
    m.depthWrite = false;
    m.update();
    return m;
}
