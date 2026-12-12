const SAFE = Symbol("safe-html");

export interface SafeHtml {
	readonly [SAFE]: true;
	toString(): string;
}

type Value = SafeHtml | string | number | false | null | undefined | Value[];

const ESCAPES: Record<string, string> = {
	"&": "&amp;",
	"<": "&lt;",
	">": "&gt;",
	'"': "&quot;",
	"'": "&#39;",
};

function isSafe(value: unknown): value is SafeHtml {
	return typeof value === "object" && value !== null && SAFE in value;
}

function render(value: Value): string {
	if (value == null || value === false) {
		return "";
	}

	if (Array.isArray(value)) {
		return value.map(render).join("");
	}

	if (isSafe(value)) {
		return value.toString();
	}

	return String(value).replace(/[&<>"']/g, (char) => ESCAPES[char]);
}

export function html(strings: TemplateStringsArray, ...values: Value[]): SafeHtml {
	let result = strings[0];

	for (let i = 0; i < values.length; i++) {
		result += render(values[i]) + strings[i + 1];
	}

	return {
		[SAFE]: true,
		toString: () => result,
	};
}
