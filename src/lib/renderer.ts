// A single triangle that covers the whole viewport, generated from the vertex
// index so no vertex buffer is needed.
const VERTEX_SOURCE = /* glsl */ `#version 300 es
	void main() {
		vec2 position = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));
		gl_Position = vec4(position * 2.0 - 1.0, 0.0, 1.0);
	}
`;

interface RendererInit {
	container: HTMLElement;
	canvas: HTMLCanvasElement;
	fragmentSource: string;

	/**
	 * Upper bound for the device pixel ratio. The shader is a soft gradient,
	 * so rendering above 1x mostly multiplies fragment cost.
	 */
	maxPixelRatio?: number;
}

interface GLState {
	gl: WebGL2RenderingContext;
	program: WebGLProgram;
	resolutionLocation: WebGLUniformLocation | null;
	timeLocation: WebGLUniformLocation | null;
}

export class Renderer {
	readonly #canvas: HTMLCanvasElement;
	readonly #fragmentSource: string;
	readonly #maxPixelRatio: number;
	readonly #resizeObserver: ResizeObserver;
	readonly #startTime = performance.now();

	readonly #onContextLost = (event: Event): void => {
		// Without preventDefault the browser never fires webglcontextrestored.
		event.preventDefault();

		this.#stop();
		this.#state = undefined;
	};

	readonly #onContextRestored = (): void => {
		this.#state = this.#init();
		this.#start();
	};

	#state: GLState | undefined;
	#cssWidth = 0;
	#cssHeight = 0;
	#rafId: number | undefined;

	public constructor(init: RendererInit) {
		this.#canvas = init.canvas;
		this.#fragmentSource = init.fragmentSource;
		this.#maxPixelRatio = init.maxPixelRatio ?? 1;

		const { width, height } = init.container.getBoundingClientRect();
		this.#cssWidth = width;
		this.#cssHeight = height;

		this.#resizeObserver = new ResizeObserver(([entry]) => {
			this.#cssWidth = entry.contentRect.width;
			this.#cssHeight = entry.contentRect.height;
		});

		this.#resizeObserver.observe(init.container);

		init.canvas.addEventListener("webglcontextlost", this.#onContextLost);
		init.canvas.addEventListener("webglcontextrestored", this.#onContextRestored);

		this.#state = this.#init();
		this.#start();
	}

	public dispose(): void {
		this.#stop();
		this.#resizeObserver.disconnect();

		this.#canvas.removeEventListener("webglcontextlost", this.#onContextLost);
		this.#canvas.removeEventListener("webglcontextrestored", this.#onContextRestored);

		if (this.#state) {
			this.#state.gl.deleteProgram(this.#state.program);
			this.#state = undefined;
		}
	}

	#init(): GLState | undefined {
		const gl = this.#canvas.getContext("webgl2", {
			alpha: false,
			antialias: false,
			depth: false,
			stencil: false,
			premultipliedAlpha: false,
			preserveDrawingBuffer: false,
		});

		if (!gl) {
			console.warn("WebGL2 is not available; skipping background shader.");
			return undefined;
		}

		const program = createProgram(gl, VERTEX_SOURCE, this.#fragmentSource);
		if (!program) return undefined;

		gl.useProgram(program);

		return {
			gl,
			program,
			resolutionLocation: gl.getUniformLocation(program, "u_resolution"),
			timeLocation: gl.getUniformLocation(program, "u_time"),
		};
	}

	#start(): void {
		if (this.#rafId !== undefined || !this.#state) return;

		const frame = (now: number) => {
			this.#rafId = requestAnimationFrame(frame);
			this.#render(now);
		};

		this.#rafId = requestAnimationFrame(frame);
	}

	#stop(): void {
		if (this.#rafId === undefined) return;

		cancelAnimationFrame(this.#rafId);
		this.#rafId = undefined;
	}

	#render(now: number): void {
		if (!this.#state) return;

		const { gl, resolutionLocation, timeLocation } = this.#state;

		const pixelRatio = Math.min(devicePixelRatio, this.#maxPixelRatio);

		const width = Math.max(1, Math.round(this.#cssWidth * pixelRatio));
		const height = Math.max(1, Math.round(this.#cssHeight * pixelRatio));

		if (this.#canvas.width !== width || this.#canvas.height !== height) {
			this.#canvas.width = width;
			this.#canvas.height = height;

			gl.viewport(0, 0, width, height);
		}

		gl.uniform2f(resolutionLocation, width, height);
		gl.uniform1f(timeLocation, (now - this.#startTime) / 1000);
		gl.drawArrays(gl.TRIANGLES, 0, 3);
	}
}

function createProgram(
	gl: WebGL2RenderingContext,
	vertexSource: string,
	fragmentSource: string,
): WebGLProgram | undefined {
	const vertexShader = compileShader(gl, gl.VERTEX_SHADER, vertexSource);
	const fragmentShader = compileShader(gl, gl.FRAGMENT_SHADER, fragmentSource);

	const program = gl.createProgram();

	gl.attachShader(program, vertexShader);
	gl.attachShader(program, fragmentShader);
	gl.linkProgram(program);

	const linked = gl.getProgramParameter(program, gl.LINK_STATUS) as boolean;

	if (!linked) {
		console.error(
			"Shader program failed to link:",
			gl.getProgramInfoLog(program),
			gl.getShaderInfoLog(vertexShader),
			gl.getShaderInfoLog(fragmentShader),
		);
	}

	gl.deleteShader(vertexShader);
	gl.deleteShader(fragmentShader);

	if (!linked) {
		gl.deleteProgram(program);
		return undefined;
	}

	return program;
}

function compileShader(gl: WebGL2RenderingContext, type: GLenum, source: string): WebGLShader {
	const shader = gl.createShader(type)!;

	gl.shaderSource(shader, source);
	gl.compileShader(shader);

	return shader;
}
