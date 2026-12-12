import { animate, inView } from "motion";

/*
 * The site's one motion grammar: things arrive out of the static.
 * - scramble: a name resolves from flickering glyphs, left-biased.
 * - focus:    a sentence pulls into focus word by word, out of blur.
 * - fade:     a passage of prose pulls into focus as one block.
 */

const LOWER = "abcdefghijklmnopqrstuvwxyz";
const NOISE = `${LOWER}§¶†‡*~/<>{}[]`;
const UPPER = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";

export const prefersReducedMotion = () =>
	matchMedia("(prefers-reduced-motion: reduce)").matches;

function pick(set: string) {
	return set[Math.floor(Math.random() * set.length)];
}

function noiseFor(char: string) {
	if (/\s/.test(char)) return char;
	if (char !== char.toLowerCase()) return pick(UPPER);

	return pick(NOISE);
}

function textNodes(root: Node) {
	const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
	const nodes: Text[] = [];

	while (walker.nextNode()) nodes.push(walker.currentNode as Text);

	return nodes;
}

/*
 * Assistive tech must never read the noise: the animated copy is hidden from
 * it and the real text sits beside it, visually hidden. Done once per element.
 */
function shield(el: HTMLElement) {
	const existing = el.querySelector<HTMLElement>(":scope > [data-tune-visual]");
	if (existing) return existing;

	const label = document.createElement("span");
	label.className = "sr-only";
	label.textContent = (el.textContent ?? "").replace(/\s+/g, " ").trim();

	const visual = document.createElement("span");
	visual.dataset.tuneVisual = "";
	visual.setAttribute("aria-hidden", "true");
	visual.append(...el.childNodes);

	el.append(visual, label);

	return visual;
}

export function scramble(el: HTMLElement, { duration = 1.6, delay = 0, fadeIn = true } = {}) {
	const visual = shield(el);
	const nodes = textNodes(visual).map((node) => ({ node, text: node.textContent ?? "" }));
	const total = nodes.reduce((sum, { text }) => sum + text.length, 0);

	// Each character settles at its own moment, earlier toward the start.
	let index = 0;
	const settleAt = nodes.map(({ text }) =>
		Array.from(text, () => {
			const position = total > 1 ? index++ / (total - 1) : 0;

			return 0.15 + position * 0.55 + Math.random() * 0.3;
		}),
	);

	const render = (progress: number) => {
		nodes.forEach(({ node, text }, n) => {
			let out = "";

			for (let i = 0; i < text.length; i++) {
				out += progress >= settleAt[n][i] ? text[i] : noiseFor(text[i]);
			}

			node.textContent = out;
		});
	};

	render(0);
	el.dataset.tuned = "";
	el.dataset.tuning = "";

	const start = performance.now() + delay * 1000;
	let raf = 0;
	let lastFrame = 0;

	if (fadeIn) animate(el, { opacity: [0, 1] }, { duration: 0.6, delay });

	const frame = (now: number) => {
		const progress = Math.max(0, (now - start) / (duration * 1000));

		// Flicker at ~20fps; a 60fps shuffle reads as a blur, not as static.
		if (now - lastFrame > 50 || progress >= 1) {
			lastFrame = now;
			render(Math.min(progress, 1));
		}

		if (progress < 1) raf = requestAnimationFrame(frame);
		else delete el.dataset.tuning;
	};

	raf = requestAnimationFrame(frame);

	return () => {
		cancelAnimationFrame(raf);
		render(1);
		delete el.dataset.tuning;
	};
}

function splitWords(el: HTMLElement) {
	const words: HTMLElement[] = [];

	for (const node of textNodes(el)) {
		const parts = (node.textContent ?? "").split(/(\s+)/);
		const fragment = document.createDocumentFragment();

		for (const part of parts) {
			if (!part) continue;

			if (/^\s+$/.test(part)) {
				fragment.append(part);
			} else {
				const span = document.createElement("span");
				span.className = "inline-block";
				span.textContent = part;
				words.push(span);
				fragment.append(span);
			}
		}

		node.replaceWith(fragment);
	}

	return words;
}

export function focus(el: HTMLElement, { delay = 0 } = {}) {
	const words = splitWords(el);

	for (const word of words) {
		word.style.opacity = "0";
	}

	el.dataset.tuned = "";

	const step = Math.min(0.06, 1.1 / Math.max(words.length, 1));

	const controls = words.map((word, i) =>
		animate(
			word,
			{ opacity: [0, 1], filter: ["blur(12px)", "blur(0px)"], y: ["0.15em", "0em"] },
			{ duration: 1.1, delay: delay + i * step, ease: [0.16, 1, 0.3, 1] },
		),
	);

	return () => controls.forEach((c) => c.complete());
}

export function fade(el: HTMLElement, { delay = 0 } = {}) {
	el.dataset.tuned = "";

	const control = animate(
		el,
		{ opacity: [0, 1], filter: ["blur(8px)", "blur(0px)"] },
		{ duration: 1.4, delay, ease: [0.16, 1, 0.3, 1] },
	);

	return () => control.complete();
}

type Effect = (el: HTMLElement, options: { delay?: number; duration?: number }) => () => void;

/** A name inside a link briefly loses the signal again when pointed at. */
function retuneOnHover(el: HTMLElement) {
	const link = el.closest("a");
	if (!link) return () => {};

	const onEnter = () => {
		if (el.dataset.tuning === undefined) scramble(el, { duration: 0.55, fadeIn: false });
	};

	link.addEventListener("pointerenter", onEnter);

	return () => link.removeEventListener("pointerenter", onEnter);
}

const effects: Record<string, Effect> = { scramble, focus, fade };

/**
 * Wire every `[data-tune]` element on the page. `data-tune` names the effect;
 * `data-tune-on="load"` runs it immediately, otherwise it waits until the
 * element scrolls into view. Returns a cleanup for the next page swap.
 */
export function tuneAll(root: ParentNode = document) {
	const targets = root.querySelectorAll<HTMLElement>("[data-tune]");
	const stops: (() => void)[] = [];

	if (prefersReducedMotion()) {
		targets.forEach((el) => (el.dataset.tuned = ""));

		return () => {};
	}

	targets.forEach((el) => {
		const effect = effects[el.dataset.tune ?? ""] ?? fade;
		const delay = Number(el.dataset.tuneDelay ?? 0);
		const duration = el.dataset.tuneDuration ? Number(el.dataset.tuneDuration) : undefined;
		const run = () => {
			stops.push(effect(el, { delay, ...(duration ? { duration } : {}) }));
		};

		if (el.dataset.tune === "scramble") stops.push(retuneOnHover(el));

		if (el.dataset.tuneOn === "load") {
			run();
		} else {
			const stop = inView(
				el,
				() => {
					stop();
					run();
				},
				{ amount: 0.35 },
			);

			stops.push(stop);
		}
	});

	return () => stops.forEach((stop) => stop());
}
