import type { APIRoute } from "astro";
import { ImageResponse } from "takumi-js/response";
import OgTemplate from "../../components/OgTemplate.jsx";

export const prerender = false;

export const GET: APIRoute = async ({ url }) => {
	const chapter = url.searchParams.get("chapter");
	const word = url.searchParams.get("word");

	if (!chapter) {
		return new Response("`chapter` parameter required", { status: 400 });
	}

	const node = OgTemplate({ chapter, word });

	return new ImageResponse(node, {
		width: 1200,
		height: 630,
		fonts: [
			"https://cdn.jsdelivr.net/npm/@fontsource-variable/playfair-display@5.3.1/files/playfair-display-latin-wght-normal.woff2",
			"https://cdn.jsdelivr.net/npm/@fontsource-variable/inter@5.3.2/files/inter-latin-wght-normal.woff2",
		],
		format: "webp",
		headers: {
			"Cache-Control": import.meta.env.DEV
				? "no-cache, no-store"
				: "public, immutable, no-transform, max-age=31536000",
		},
	});
};
