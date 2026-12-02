import { whenReady } from '@playcanvas/web-components';
import { Script } from 'playcanvas';

/**
 * Registers every script class in src/scripts/ with the app, so index.html can attach it by name:
 *   <pc-script><pc-script-instance name="rotate" speed="45"></pc-script-instance></pc-script>
 *
 * One file per behaviour, as in the A-Frame projects. The name is the class's static `scriptName`;
 * without one, it comes from the file name (`float-and-spin.ts` becomes `floatAndSpin`).
 * Vite bundles the files, so they need no <pc-asset> of their own.
 */
const modules = import.meta.glob<Record<string, unknown>>('./scripts/*.ts', { eager: true });

const toCamel = (file: string) =>
    file
        .replace(/^.*\//, '')
        .replace(/\.ts$/, '')
        .replace(/-([a-z0-9])/g, (_, c: string) => c.toUpperCase());

export async function registerScripts() {
    const appElement = await whenReady('pc-app');
    const app = appElement.app;
    if (!app) throw new Error('pc-app has no app');
    for (const [path, mod] of Object.entries(modules)) {
        for (const value of Object.values(mod)) {
            if (typeof value !== 'function' || !(value.prototype instanceof Script)) continue;
            const scriptClass = value as typeof Script & { scriptName?: string };
            if (!scriptClass.scriptName) {
                Object.defineProperty(scriptClass, 'scriptName', { value: toCamel(path) });
            }
            app.scripts.add(scriptClass);
        }
    }
}
