#version 300 es

precision highp float;

uniform vec2 u_resolution;
uniform float u_time;

out vec4 outColor;

#define HEX(r, g, b) (vec3(r, g, b) / 255.0)
#define SRGB_TO_LINEAR(c) mix( \
	pow((c) * 0.9478672986 + 0.0521327014, vec3(2.4)), \
	(c) * 0.0773993808, \
	vec3(lessThanEqual(c, vec3(0.04045))) \
)

const vec3 BLUE = SRGB_TO_LINEAR(HEX(0x33, 0x68, 0x9c));
const vec3 TEAL = SRGB_TO_LINEAR(HEX(0x1d, 0x91, 0x7f));
const vec3 PURPLE = SRGB_TO_LINEAR(HEX(0x82, 0x32, 0xaa));
const vec3 YELLOW = SRGB_TO_LINEAR(HEX(0x99, 0x9c, 0x36));
const vec3 PINK = SRGB_TO_LINEAR(HEX(0xd1, 0x29, 0x75));
const vec3 NEON = SRGB_TO_LINEAR(HEX(0xe6, 0xff, 0x07));

// These are already linear, so the extra 2.2 power double-corrects them.
// That darker, more saturated gradient is the intended look.
const vec3 GRADIENT_BOTTOM_LEFT = pow(BLUE, vec3(2.2));
const vec3 GRADIENT_BOTTOM_RIGHT = pow(TEAL, vec3(2.2));
const vec3 GRADIENT_TOP_RIGHT = pow(PURPLE, vec3(2.2));
const vec3 GRADIENT_TOP_LEFT = pow(YELLOW, vec3(2.2));

const vec3 ACCENT_START = NEON * 0.01;
const vec3 ACCENT_END = PINK * 0.1;

const vec3 GLOW_COLOR = TEAL;

const float SPEED = 1.0;

const float DISTORT_SEED = 50.0;
const float DISTORT_INTENSITY = 0.12;

const float GOLDEN_PHASE = DISTORT_SEED * 1.618033988749895;
const float EULER_PHASE = DISTORT_SEED * 2.718281828459045;

const float FREQUENCY_X = 0.5 * (sin(DISTORT_SEED) + 2.0) * 5.0;
const float FREQUENCY_Y = 0.5 * (cos(DISTORT_SEED) + 2.0) * 5.0;

vec2 distort(vec2 uv, float t) {
	float slow = t * 0.1;
	float slower = t * 0.05;

	vec2 dist1 = vec2(
		sin(uv.x * FREQUENCY_X + slow + GOLDEN_PHASE),
		cos(uv.y * FREQUENCY_X + slow + EULER_PHASE)
	);
	vec2 dist2 = vec2(
		sin(uv.y * FREQUENCY_Y + slower + EULER_PHASE),
		cos(uv.x * FREQUENCY_Y + slower + GOLDEN_PHASE)
	);

	return uv + (dist1 + dist2) * DISTORT_INTENSITY;
}

// Vignette centred slightly right of and above the middle: 1 at the centre,
// fading to 0 towards the edges.
float edgeMask(vec2 uv) {
	float distance = length(uv - vec2(0.7, 0.6)) * 4.0;

	return 1.0 - smoothstep(0.6, 1.6, distance);
}

float grain(vec2 uv) {
	return fract(sin(dot(uv, vec2(12.12345, 78.12345))) * 40000.12345) * 0.050061725;
}

vec3 linearToSRGB(vec3 color) {
	color = clamp(color, 0.0, 1.0);

	return mix(
		pow(color, vec3(1.0 / 2.4)) * 1.055 - 0.055,
		color * 12.92,
		vec3(lessThanEqual(color, vec3(0.0031308)))
	);
}

void main() {
	// Only the middle half of UV space is shown; the effect is designed
	// around that zoomed-in framing.
	vec2 uv = 0.25 + 0.5 * gl_FragCoord.xy / u_resolution;
	vec2 distorted = distort(uv, u_time) - 0.5;

	vec3 gradient = mix(
		mix(GRADIENT_BOTTOM_LEFT, GRADIENT_BOTTOM_RIGHT, uv.x),
		mix(GRADIENT_TOP_LEFT, GRADIENT_TOP_RIGHT, uv.x),
		uv.y
	);

	// -2xy around the centre gives hyperbolic bands.
	float wave = 1.0 + 0.5 * sin(distorted.x * distorted.y * -80.0 + u_time * SPEED);
	float waveWithEdge = wave * edgeMask(uv) * 1.5;

	vec3 accent = mix(ACCENT_START, ACCENT_END, uv.x * uv.y);

	vec2 squareUV = vec2(uv.x * (u_resolution.x / u_resolution.y), uv.y);
	vec3 color = accent + gradient * waveWithEdge - grain(squareUV);

	float brightness = max(max(color.r, color.g), color.b);
	color += GLOW_COLOR * smoothstep(0.15, 0.45, brightness) * 2.0;

	outColor = vec4(linearToSRGB(color), 1.0);
}
