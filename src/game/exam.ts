import type { Text } from './level';

/**
 * The exam mode: the marked Spanish words of the sentences on screen become gaps to type into.
 *
 * Every **marked** phrase is one gap. The gaps of the place sentence (top) come first, then those
 * of the movement sentence (bottom), each from left to right. Enter checks the gap being typed
 * into, Tab skips to the next open gap and wraps around.
 *
 * A gap is the same wherever the same words are said of the same object, or of the same kind of
 * object: "debajo de | mesa" is one gap in every sentence about being under a table, and
 * "delante del | building" one for the café, the cinema and the supermarket; "choca contra",
 * "junto a" and "al lado del/de" are one gap each, whatever they are said of. Once a gap was
 * answered right it is solved everywhere for this round, and shows in its usual colour. A wrong
 * answer shows the right words in red while the sentence is on screen, and is asked again next
 * time. Green and red only show for what was just answered.
 */

type BoxId = 'place' | 'event';

interface Gap {
    answer: string;
    key: string;
    state: 'open' | 'right' | 'wrong';
    /** Answered while the sentence is on screen, so it shows green or red */
    fresh: boolean;
}

interface Box {
    el: HTMLElement;
    text: Text | null;
    gaps: Gap[];
}

/** Lower case, without accents, spaces or punctuation, so small slips still count */
const norm = (s: string) =>
    s
        .normalize('NFD')
        .replace(/[̀-ͯ]/g, '')
        .toLowerCase()
        .replace(/[^a-z0-9]/g, '');

const escape = (s: string) => s.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]!);

/** "La bola está **delante del** cine." → plain text and marked phrases, alternating */
const split = (es: string) => es.split(/\*\*(.+?)\*\*/);

/** The usual look: marked phrases in bold */
export const markup = (s: string) => escape(s).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>');

/**
 * Phrases that are one gap whatever they are said of: "choca contra", "junto a", and "al lado
 * del" (masculine) and "al lado de" (feminine) as one gap each
 */
const ANY_OBJECT = new Set(['chocacontra', 'juntoa', 'alladodel', 'alladode']);

/**
 * Kinds of objects that count as the same thing, so the same words said of any of them are one
 * gap: buildings (shops, the cinema, the post office, the blue house …), walls, furniture
 * (including the sunshade and the awning) and vehicles.
 */
const KINDS: [string, string[]][] = [
    ['building', ['cafe', 'cine', 'supermercado', 'farmacia', 'oficina de correos', 'panaderia', 'casa azul']],
    ['wall', ['pared', 'muro']],
    ['furniture', ['mesa', 'silla', 'banco', 'mostrador', 'sombrilla', 'toldo']],
    ['vehicle', ['coche', 'moto']]
];

/**
 * The kind of object a gap is about, from the words after it: "la pared del cine" → "wall",
 * "el café y la farmacia" → "building", "la fuente." → "fuente". Empty when nothing follows, or
 * when the next words only join on the rest of the sentence ("… y se aleja de nosotros").
 */
function objectKind(after: string): string {
    const words = after
        .split(/[,.:;]/)[0]
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .trim()
        .replace(/^(el|la|los|las|al|del|a la|de la|de|a)\s+/, '');
    if (/^(y|e|o|u)(\s|$)/.test(words)) return '';
    for (const [kind, nouns] of KINDS) if (nouns.some((n) => words.startsWith(n))) return kind;
    return words.split(/\s+/)[0] ?? '';
}

/** The gaps of a sentence, each with the key it shares with the same gap in other sentences */
function gapsOf(es: string): { answer: string; key: string }[] {
    const parts = split(es);
    const gaps: { answer: string; key: string }[] = [];
    for (let i = 1; i < parts.length; i += 2) {
        const answer = norm(parts[i]);
        const kind = ANY_OBJECT.has(answer) ? '*' : objectKind(parts[i + 1] ?? '');
        gaps.push({ answer: parts[i], key: `${answer}|${kind}` });
    }
    return gaps;
}

class Exam {
    enabled = false;

    /** Gaps answered right this round, by key */
    private solved = new Set<string>();

    /** What was typed into gaps not yet checked, per sentence, so it waits for the sentence's return */
    private drafts = new Map<string, string[]>();

    /** Every gap the game can ask; when all are solved, the exam is over */
    private catalog = new Set<string>();

    /** Every answer checked this round, and how many of them were right */
    private checked = 0;

    private rightAnswers = 0;

    private boxes = new Map<BoxId, Box>();

    private active: { box: BoxId; index: number } | null = null;

    private listeners = new Set<() => void>();

    constructor() {
        window.addEventListener('keydown', (e) => this.onKey(e), { capture: true });
        // A click on an open gap makes it the one to type into, as Tab would
        document.addEventListener('pointerdown', (e) => this.onPointer(e));
    }

    /** Called when the mode is switched on or off, and as answers are checked */
    onChange(fn: () => void) {
        this.listeners.add(fn);
    }

    /** Tells the exam every sentence the game can show */
    setCatalog(all: Text[]) {
        // Sentences that take several actions in a row are shown, not asked
        const texts = all.filter((t) => t.exam !== false);
        this.catalog = new Set(texts.flatMap((t) => gapsOf(t.es).map((g) => g.key)));
        this.examples.clear();
        for (const t of texts) {
            for (const g of gapsOf(t.es)) {
                const list = this.examples.get(g.key) ?? [];
                if (!list.includes(t)) list.push(t);
                this.examples.set(g.key, list);
            }
        }
        this.changed();
    }

    /** The sentences each gap appears in, for hints */
    private examples = new Map<string, Text[]>();

    /** When something was last typed, in milliseconds (performance.now) */
    private lastInput = performance.now();

    /** Seconds since anything was typed, or since the exam started */
    idleSeconds() {
        return (performance.now() - this.lastInput) / 1000;
    }

    /** The gaps of the sentences on screen right now */
    shownKeys(): Set<string> {
        const keys = new Set<string>();
        for (const box of this.boxes.values()) {
            if (box.text && this.visible(box)) for (const g of box.gaps) keys.add(g.key);
        }
        return keys;
    }

    /** Gaps not solved yet, each with the sentences it appears in */
    openGapsLeft(): { key: string; sentences: Text[] }[] {
        return [...this.catalog]
            .filter((key) => !this.solved.has(key))
            .map((key) => ({ key, sentences: this.examples.get(key) ?? [] }));
    }

    /** Gaps solved out of all there are; and the answers right, out of all checked */
    progress() {
        let done = 0;
        for (const key of this.catalog) if (this.solved.has(key)) done++;
        return { done, total: this.catalog.size, right: this.rightAnswers, gaps: this.checked };
    }

    private changed() {
        for (const fn of this.listeners) fn();
    }

    /** Everything answered: congratulate, with the score, and end the exam */
    private finish() {
        const { right, gaps } = this.progress();
        const el = document.getElementById('congrats');
        if (el) {
            el.querySelector('.score-es')!.textContent = `Aciertos: ${right} de ${gaps}`;
            el.querySelector('.score-de')!.textContent = `Richtig: ${right} von ${gaps}`;
            el.classList.add('visible');
            const close = () => {
                el.classList.remove('visible');
                window.removeEventListener('keydown', close);
            };
            el.onclick = close;
            setTimeout(() => window.addEventListener('keydown', close), 300);
        }
        this.toggle();
    }

    toggle() {
        this.enabled = !this.enabled;
        this.lastInput = performance.now();
        this.solved.clear();
        this.drafts.clear();
        this.checked = 0;
        this.rightAnswers = 0;
        this.active = null;
        // Both boxes get their gaps first, then they are drawn together
        for (const [id, box] of this.boxes) this.boxes.set(id, { ...box, gaps: this.gapsFor(box.text) });
        this.ensureActive();
        this.render();
        document.body.classList.toggle('exam', this.enabled);
        this.changed();
    }

    /** Shows a sentence in one of the two boxes, with gaps while the exam is on */
    setBox(id: BoxId, el: HTMLElement, text: Text | null) {
        this.boxes.set(id, { el, text, gaps: this.gapsFor(text) });
        if (this.active?.box === id) this.active = null;
        this.ensureActive();
        this.render();
    }

    private gapsFor(text: Text | null): Gap[] {
        if (!text || !this.enabled || text.exam === false) return [];
        return gapsOf(text.es).map((g) => ({ ...g, state: this.solved.has(g.key) ? 'right' : 'open', fresh: false }));
    }

    private draft(box: Box, index: number): string {
        return this.drafts.get(box.text!.es)?.[index] ?? '';
    }

    private setDraft(box: Box, index: number, value: string) {
        const es = box.text!.es;
        let list = this.drafts.get(es);
        if (!list) this.drafts.set(es, (list = []));
        list[index] = value;
    }

    /** Every open gap on screen, in order: top box first, each from left to right */
    private openGaps(): { box: BoxId; index: number }[] {
        const list: { box: BoxId; index: number }[] = [];
        for (const id of ['place', 'event'] as const) {
            const box = this.boxes.get(id);
            if (!box || !this.visible(box)) continue;
            box.gaps.forEach((g, index) => {
                if (g.state === 'open' && !this.solved.has(g.key)) list.push({ box: id, index });
            });
        }
        return list;
    }

    private visible(box: Box) {
        const caption = box.el.closest('.caption');
        return !caption || !caption.classList.contains('event') || caption.classList.contains('visible');
    }

    private ensureActive() {
        const open = this.openGaps();
        if (this.active && open.some((g) => g.box === this.active!.box && g.index === this.active!.index)) return;
        this.active = open[0] ?? null;
    }

    /** Moves to the open gap after the active one, wrapping round to the first */
    private next() {
        const open = this.openGaps();
        if (open.length === 0) {
            this.active = null;
            return;
        }
        const i = this.active
            ? open.findIndex((g) => g.box === this.active!.box && g.index === this.active!.index)
            : -1;
        this.active = open[(i + 1) % open.length];
    }

    private onPointer(e: PointerEvent) {
        if (!this.enabled) return;
        const el = (e.target as HTMLElement | null)?.closest<HTMLElement>('.gap');
        if (!el) return;
        const box = el.dataset.box as BoxId | undefined;
        const index = Number(el.dataset.index);
        if (!box || !this.openGaps().some((g) => g.box === box && g.index === index)) return;
        e.preventDefault();
        this.active = { box, index };
        this.lastInput = performance.now();
        this.render();
    }

    private onKey(e: KeyboardEvent) {
        if (e.code === 'F2') {
            e.preventDefault();
            this.toggle();
            return;
        }
        if (!this.enabled || e.ctrlKey || e.metaKey || e.altKey) return;
        if (e.key.startsWith('Arrow')) return;
        const typing = e.key.length === 1 || e.key === 'Backspace' || e.key === 'Enter' || e.key === 'Tab';
        if (!typing) return;
        // These keys belong to the typing now, not to the game or other shortcuts
        e.preventDefault();
        e.stopImmediatePropagation();
        this.lastInput = performance.now();
        this.ensureActive();
        const box = this.active ? this.boxes.get(this.active.box) : undefined;
        const index = this.active?.index ?? -1;
        const gap = box?.gaps[index];
        if (e.key === 'Tab') {
            this.next();
        } else if (box && gap && e.key === 'Enter') {
            const right = norm(this.draft(box, index)) === norm(gap.answer);
            gap.state = right ? 'right' : 'wrong';
            gap.fresh = true;
            this.setDraft(box, index, '');
            this.checked++;
            if (right) {
                this.rightAnswers++;
                // Solved here, so solved wherever the same words are said of the same kind of thing
                this.solved.add(gap.key);
            }
            this.next();
            this.changed();
            const { done, total } = this.progress();
            if (total > 0 && done === total) {
                this.render();
                this.finish();
                return;
            }
        } else if (box && gap && e.key === 'Backspace') {
            this.setDraft(box, index, this.draft(box, index).slice(0, -1));
        } else if (box && gap && e.key.length === 1) {
            this.setDraft(box, index, this.draft(box, index) + e.key);
        }
        this.render();
    }

    private render() {
        for (const [id, box] of this.boxes) {
            const text = box.text;
            if (!text) {
                box.el.innerHTML = '';
                continue;
            }
            if (!this.enabled) {
                box.el.innerHTML = markup(text.es);
                continue;
            }
            box.el.innerHTML = split(text.es)
                .map((part, i) => {
                    if (i % 2 === 0) return escape(part);
                    const index = (i - 1) / 2;
                    const gap = box.gaps[index];
                    if (!gap) return `<b>${escape(part)}</b>`;
                    const answer = escape(gap.answer);
                    if (gap.state === 'wrong') return `<b class="wrong">${answer}</b>`;
                    if (gap.state === 'right' && gap.fresh) return `<b class="right">${answer}</b>`;
                    // Solved before, here or in another sentence: its usual colour
                    if (gap.state === 'right' || this.solved.has(gap.key)) return `<b>${answer}</b>`;
                    const active = this.active?.box === id && this.active.index === index;
                    const width = `${Math.max(3, gap.answer.length * 0.55)}em`;
                    const draft = escape(this.draft(box, index));
                    return `<span class="gap${active ? ' active' : ''}" data-box="${id}" data-index="${index}" style="min-width:${width}">${draft}</span>`;
                })
                .join('');
        }
    }

    /** Call when the movement box appears or hides, so its gaps join or leave the order */
    refresh() {
        this.ensureActive();
        this.render();
    }
}

export const exam = new Exam();
