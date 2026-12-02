import { rect } from './level';
import type { Rect, Text } from './level';

/**
 * The vehicles the ball can get into, and everything said about them. Each one is an entity in
 * index.html (named `entity`), built by its own model script and pointing along its -z. The
 * ballController moves it while the ball drives, and leaves it where the ball gets out.
 */
export interface VehicleDef {
    id: string;
    entity: string;
    /** Height of the ball's centre while it rides */
    seat: number;
    /** Top speed in metres per second */
    speed: number;
    /** The body, as circles along its length: offsets to the front (+) and back (-), and their radius */
    samples: number[];
    radius: number;
    /** Where the ball can get in, around the vehicle (x to its right, z to its front) */
    reach: Rect;
    /** How far to the side the ball lands when it gets out */
    exit: number;
    hit: Text;
    getIn: Text;
    getOut: Text;
    /** Replaces "La bola está" and "Die Kugel ist" in the place sentence while riding */
    place: Text;
    /** Replaces "La bola rueda" and "Die Kugel rollt" in movement sentences while riding */
    move: Text;
    /** Hint bubble texts for getting in and out, as infinitives */
    hint: Text;
    hintOut: Text;
    /** Zones around the parked vehicle, turning with it */
    zones: { r: Rect; prio: number; text: Text }[];
}

const t = (es: string, de: string): Text => ({ es, de });

export const CAR_SIZE = { halfWidth: 0.8, halfLength: 2 };

export const VEHICLES: VehicleDef[] = [
    {
        id: 'moto',
        entity: 'moto',
        seat: 1.15,
        speed: 8,
        samples: [-0.5, 0.5],
        radius: 0.3,
        reach: rect(-1.3, 1.3, -1.5, 1.5),
        exit: 0.9,
        hit: t('la moto', 'das Motorrad'),
        getIn: t('La bola **se monta en** la moto.', 'Die Kugel **steigt aufs** Motorrad.'),
        getOut: t('La bola **se baja de** la moto.', 'Die Kugel **steigt vom** Motorrad **ab**.'),
        place: t('La bola está **montada en** la moto, ', 'Die Kugel sitzt **auf dem** Motorrad, '),
        move: t('La bola **va en moto** ', 'Die Kugel **fährt** '),
        hint: t('montarse en la moto', 'aufs Motorrad steigen'),
        hintOut: t('bajarse de la moto', 'absteigen'),
        zones: [
            {
                r: rect(-1.3, 1.3, -1.5, 1.5),
                prio: 32,
                text: t('La bola está **al lado de** la moto.', 'Die Kugel ist **neben dem** Motorrad.')
            }
        ]
    },
    {
        id: 'car',
        entity: 'car',
        seat: 0.85,
        speed: 9,
        samples: [-1.2, 0, 1.2],
        radius: CAR_SIZE.halfWidth,
        reach: rect(-2.1, 2.1, -2.6, 2.6),
        exit: 1.4,
        hit: t('el coche', 'das Auto'),
        getIn: t('La bola **se sube al** coche.', 'Die Kugel **steigt ins** Auto **ein**.'),
        getOut: t('La bola **se baja del** coche.', 'Die Kugel **steigt aus dem** Auto **aus**.'),
        place: t('La bola está **dentro del** coche, ', 'Die Kugel sitzt **im** Auto, '),
        move: t('La bola **va en coche** ', 'Die Kugel **fährt mit dem Auto** '),
        hint: t('subir al coche', 'ins Auto einsteigen'),
        hintOut: t('bajarse del coche', 'aussteigen'),
        // The car's front is where it points, not the side nearer to us
        zones: [
            {
                r: rect(-1.3, 1.3, 2, 3.4),
                prio: 35,
                text: t('La bola está **delante del** coche.', 'Die Kugel ist **vor dem** Auto.')
            },
            {
                r: rect(-1.3, 1.3, -3.4, -2),
                prio: 35,
                text: t('La bola está **detrás del** coche.', 'Die Kugel ist **hinter dem** Auto.')
            },
            {
                r: rect(-2, -0.8, -2, 2),
                prio: 35,
                text: t('La bola está **al lado del** coche.', 'Die Kugel ist **neben dem** Auto.')
            },
            {
                r: rect(0.8, 2, -2, 2),
                prio: 35,
                text: t('La bola está **al lado del** coche.', 'Die Kugel ist **neben dem** Auto.')
            }
        ]
    }
];
