import { dictionary } from "../lib/dictionary";
import { html } from "../lib/html";
import { romanNumerals } from "../lib/util";

interface Props {
	chapter: string;
	word: string | null;
}

export default function OgTemplate(props: Props): string {
	const chapter = dictionary.chapters[props.chapter];
	const word = props.word ? dictionary.get(props.word) : null;

	const bgVariant = Math.floor(Math.random() * 4 + 1);

	const background = html`
		<img
			tw="absolute size-full"
			src="${import.meta.env.PUBLIC_BASE_URL}/og-background-${bgVariant}.jpg"
			alt=""
			width="1200"
			height="630"
		/>
	`;

	if (word) {
		return html`
			${background}

			<div
				tw="relative flex h-full flex-col justify-center px-16 text-white"
				style="font-family: 'Inter'"
			>
				<h1 tw="mb-0 text-7xl font-black">${word.name}</h1>

				<p tw="text-2xl text-neutral-400">${word.definition.replace(/<[^>]+(>|$)/g, "")}</p>
			</div>
		`.toString();
	}

	return html`
		${background}

		<div tw="relative flex size-full items-center justify-center text-white">
			<div tw="flex flex-col px-16">
				<span tw="text-4xl" style="font-family: 'Playfair Display'">
					${romanNumerals[chapter.id]}
				</span>

				<h1 tw="my-3 text-8xl font-black mb-0" style="font-family: 'Inter'">
					${chapter.name.toUpperCase()}
				</h1>

				<p tw="text-3xl leading-none mb-0" style="font-family: 'Inter'">
					${chapter.description}
				</p>
			</div>
		</div>
	`.toString();
}
