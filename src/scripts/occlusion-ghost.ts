import {
    BLEND_NONE,
    Color,
    DepthState,
    DITHER_BAYER4,
    Entity,
    FUNC_GREATER,
    Script,
    StandardMaterial
} from 'playcanvas';

import { overlayLayer } from '../game/scene-tools';

/**
 * Keeps the entity visible behind walls: a dithered, half-transparent copy of its sphere is drawn
 * only where something hides the real one (depth test GREATER, after the world's opaque objects).
 *
 * Use in index.html:
 *   <pc-script-instance name="occlusionGhost" color="#ff5a36" opacity="0.55"></pc-script-instance>
 */
export class OcclusionGhost extends Script {
    static scriptName = 'occlusionGhost';

    /**
     * Colour of the see-through copy.
     *
     * @attribute
     */
    color = new Color(1, 0.35, 0.21);

    /**
     * How much of the copy is drawn, from 0 (nothing) to 1 (solid).
     *
     * @attribute
     */
    opacity = 0.55;

    initialize() {
        const layer = overlayLayer(this.app);
        const m = new StandardMaterial();
        m.useLighting = false;
        m.diffuse = new Color(0, 0, 0);
        m.emissive = this.color;
        m.opacity = this.opacity;
        m.blendType = BLEND_NONE;
        m.opacityDither = DITHER_BAYER4;
        m.depthState = new DepthState(FUNC_GREATER, false);
        m.update();

        const ghost = new Entity('ghost');
        ghost.addComponent('render', { type: 'sphere', castShadows: false, receiveShadows: false, layers: [layer.id] });
        ghost.render!.material = m;
        this.entity.addChild(ghost);
    }

    postInitialize() {
        // Cameras created after this script still need the overlay layer
        overlayLayer(this.app);
    }
}
