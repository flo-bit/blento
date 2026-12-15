import { createTileMesh, type CustomRenderMethodInput, type Map as MapLibreMap } from 'maplibre-gl';

const fragment = `#version 300 es
precision highp float;
precision highp int;
in vec2 v_local;
uniform ivec2 u_origin;
uniform float u_span;
uniform vec2 u_offset;
uniform int u_period;
uniform float u_lod;
out vec4 out_color;

// Integer hashing avoids the precision loss of sin(large world coordinates).
// Both axes are periodic, so the ocean has no seam at the date line.
float hashCell(ivec2 cell, int period) {
  uvec2 p = uvec2(cell) & uvec2(uint(period - 1));
  uint h = p.x * 1597334677u ^ p.y * 3812015801u;
  h = (h ^ (h >> 16u)) * 2246822519u;
  h = (h ^ (h >> 13u)) * 3266489917u;
  return float(h ^ (h >> 16u)) / 4294967295.0;
}
float noise(vec2 p, ivec2 origin, int period) {
  ivec2 i = ivec2(floor(p)) + origin;
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hashCell(i, period), hashCell(i + ivec2(1, 0), period), f.x),
             mix(hashCell(i + ivec2(0, 1), period), hashCell(i + ivec2(1, 1), period), f.x), f.y);
}
float fbm(vec2 p, ivec2 origin, int period) {
  return noise(p, origin, period) * .57
    + noise(p * 2.0 + 7.0, origin * 2, period * 2) * .28
    + noise(p * 4.0 + 17.0, origin * 4, period * 4) * .15;
}
float stroke(float phase, float width) {
  float distance = abs(fract(phase) - .5);
  float aa = max(fwidth(phase) * .5, .015);
  return 1.0 - smoothstep(width - aa, width + aa, distance);
}
vec4 field(vec2 q, ivec2 origin, int period) {
  // Integer shear gives elongated blooms without breaking world wrapping.
  q = vec2(q.x + q.y, q.y - q.x);
  origin = ivec2(origin.x + origin.y, origin.y - origin.x);
  vec2 drift = vec2(fbm(q, origin, period), fbm(q + 47.0, origin, period));
  float bloom = fbm(q * 2.0 + drift * 3.8, origin * 2, period * 2);
  float tide = fbm(q + drift * 2.6 + 19.0, origin, period);
  float backrun = fbm(q * 4.0 + drift * 2.0, origin * 4, period * 4);
  float granulation = noise(q * 64.0, origin * 64, period * 64);
  return vec4(bloom, tide, backrun, granulation);
}
void main() {
  vec2 q = v_local * u_span + u_offset;
  // Crossfade fixed geographic octaves, rather than sliding their coordinates
  // with fractional zoom. New detail emerges smoothly as the camera zooms in.
  vec4 coarse = field(q, u_origin, u_period);
  vec4 fine = field(q * 2.0, u_origin * 2, u_period * 2);
  out_color = mix(coarse, fine, u_lod);
}`;

type Shader = { program: WebGLProgram; uniforms: Record<string, WebGLUniformLocation | null> };
type Mesh = {
	vao: WebGLVertexArrayObject;
	vertices: WebGLBuffer;
	indices: WebGLBuffer;
	count: number;
};

/** A small offscreen geographic pigment field, projected by MapLibre itself.
 * Uses only procedural tile meshes, NOT a second map or additional map tiles.
 * Tile-local coordinates preserve street-scale precision; MapLibre handles
 * bearing, pitch, globe/mercator transitions, world wraps and the horizon.
 */
export class PigmentField {
	private shaders = new Map<string, Shader>();
	private meshes = new Map<string, Mesh>();
	private framebuffer?: WebGLFramebuffer;
	private texture?: WebGLTexture;
	private width = 0;
	private height = 0;

	private shader(gl: WebGL2RenderingContext, data: CustomRenderMethodInput['shaderData']): Shader {
		const cached = this.shaders.get(data.variantName);
		if (cached) return cached;
		const vertex = `#version 300 es
${data.vertexShaderPrelude}
${data.define}
layout(location=0) in vec2 a_pos;
out highp vec2 v_local;
void main() {
  gl_Position = projectTile(a_pos, a_pos);
  v_local = clamp(a_pos / 8192.0, 0.0, 1.0);
}`;
		const compile = (type: number, source: string) => {
			const shader = gl.createShader(type)!;
			gl.shaderSource(shader, source);
			gl.compileShader(shader);
			if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
				const log = gl.getShaderInfoLog(shader);
				gl.deleteShader(shader);
				throw new Error(`Geographic pigment shader: ${log}`);
			}
			return shader;
		};
		const vert = compile(gl.VERTEX_SHADER, vertex);
		const frag = compile(gl.FRAGMENT_SHADER, fragment);
		const program = gl.createProgram()!;
		gl.attachShader(program, vert);
		gl.attachShader(program, frag);
		gl.linkProgram(program);
		gl.deleteShader(vert);
		gl.deleteShader(frag);
		if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
			const log = gl.getProgramInfoLog(program);
			gl.deleteProgram(program);
			throw new Error(`Geographic pigment program: ${log}`);
		}
		const uniforms: Shader['uniforms'] = {};
		for (const name of [
			'u_projection_matrix',
			'u_projection_fallback_matrix',
			'u_projection_clipping_plane',
			'u_projection_transition',
			'u_projection_tile_mercator_coords',
			'u_origin',
			'u_span',
			'u_offset',
			'u_period',
			'u_lod'
		]) {
			uniforms[name] = gl.getUniformLocation(program, name);
		}
		const result = { program, uniforms };
		this.shaders.set(data.variantName, result);
		return result;
	}

	private mesh(gl: WebGL2RenderingContext, z: number, y: number, globe: boolean): Mesh {
		const granularity = globe ? Math.max(1, 128 >> Math.min(z, 7)) : 1;
		const north = globe && y === 0;
		const south = globe && y === 2 ** z - 1;
		const key = `${granularity}/${north}/${south}`;
		const cached = this.meshes.get(key);
		if (cached) return cached;
		const data = createTileMesh(
			{ granularity, extendToNorthPole: north, extendToSouthPole: south },
			'16bit'
		);
		const vao = gl.createVertexArray()!;
		const vertices = gl.createBuffer()!;
		const indices = gl.createBuffer()!;
		gl.bindVertexArray(vao);
		gl.bindBuffer(gl.ARRAY_BUFFER, vertices);
		gl.bufferData(gl.ARRAY_BUFFER, data.vertices, gl.STATIC_DRAW);
		gl.enableVertexAttribArray(0);
		gl.vertexAttribPointer(0, 2, gl.SHORT, false, 0, 0);
		gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, indices);
		gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, data.indices, gl.STATIC_DRAW);
		const result = { vao, vertices, indices, count: data.indices.byteLength / 2 };
		this.meshes.set(key, result);
		return result;
	}

	render(
		gl: WebGL2RenderingContext,
		map: MapLibreMap,
		args: CustomRenderMethodInput,
		viewport: Int32Array
	): WebGLTexture {
		const { program, uniforms: u } = this.shader(gl, args.shaderData);
		const drawFramebuffer = gl.getParameter(gl.DRAW_FRAMEBUFFER_BINDING) as WebGLFramebuffer | null;
		const readFramebuffer = gl.getParameter(gl.READ_FRAMEBUFFER_BINDING) as WebGLFramebuffer | null;
		const clearColor = gl.getParameter(gl.COLOR_CLEAR_VALUE) as Float32Array;
		const scissor = gl.isEnabled(gl.SCISSOR_TEST);
		this.texture ??= gl.createTexture()!;
		this.framebuffer ??= gl.createFramebuffer()!;
		const scale = 0.5;
		const width = Math.ceil(viewport[2] * scale),
			height = Math.ceil(viewport[3] * scale);
		gl.activeTexture(gl.TEXTURE1);
		gl.bindTexture(gl.TEXTURE_2D, this.texture);
		gl.bindFramebuffer(gl.FRAMEBUFFER, this.framebuffer);
		if (width !== this.width || height !== this.height) {
			this.width = width;
			this.height = height;
			gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, width, height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
			gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
			gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
			gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
			gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
			gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.texture, 0);
			if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) {
				throw new Error('Geographic pigment framebuffer is incomplete');
			}
		}
		gl.viewport(0, 0, width, height);
		gl.disable(gl.SCISSOR_TEST);
		gl.disable(gl.DEPTH_TEST);
		gl.disable(gl.STENCIL_TEST);
		gl.disable(gl.BLEND);
		gl.disable(gl.CULL_FACE);
		gl.colorMask(true, true, true, true);
		gl.clearColor(0.5, 0.5, 0.5, 0.5);
		gl.clear(gl.COLOR_BUFFER_BIT);
		gl.useProgram(program);
		const zoom = Math.max(0, map.getZoom());
		const period = 2 ** Math.floor(zoom);
		const fraction = zoom % 1;
		gl.uniform1i(u.u_period, period);
		gl.uniform1f(u.u_lod, fraction * fraction * (3 - 2 * fraction));
		const globe = args.shaderData.variantName === 'globe';
		for (const tile of map.coveringTiles({ tileSize: 512, minzoom: 0, maxzoom: 18 })) {
			if (globe && tile.wrap !== 0) continue;
			const { x, y, z } = tile.canonical;
			const projection = args.getProjectionData({ tileID: tile, applyGlobeMatrix: true });
			gl.uniformMatrix4fv(u.u_projection_matrix, false, projection.mainMatrix);
			gl.uniformMatrix4fv(u.u_projection_fallback_matrix, false, projection.fallbackMatrix);
			gl.uniform4fv(u.u_projection_clipping_plane, projection.clippingPlane);
			gl.uniform4fv(u.u_projection_tile_mercator_coords, projection.tileMercatorCoords);
			gl.uniform1f(u.u_projection_transition, projection.projectionTransition);
			// A tile is normally one noise cell; distant, lower-LOD tiles span more.
			// Work relative to an integer origin instead of sending large world floats.
			const span = period / 2 ** z;
			const originX = x * span,
				originY = y * span;
			gl.uniform2i(u.u_origin, Math.floor(originX), Math.floor(originY));
			// coveringTiles can choose a higher tile zoom than floor(camera zoom).
			// Keep any fractional cell origin separate from the integer hash origin.
			gl.uniform2f(u.u_offset, originX % 1, originY % 1);
			gl.uniform1f(u.u_span, span);
			const mesh = this.mesh(gl, z, y, globe);
			gl.bindVertexArray(mesh.vao);
			gl.drawElements(gl.TRIANGLES, mesh.count, gl.UNSIGNED_SHORT, 0);
		}
		gl.bindVertexArray(null);
		gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, drawFramebuffer);
		gl.bindFramebuffer(gl.READ_FRAMEBUFFER, readFramebuffer);
		gl.viewport(viewport[0], viewport[1], viewport[2], viewport[3]);
		gl.clearColor(clearColor[0], clearColor[1], clearColor[2], clearColor[3]);
		if (scissor) gl.enable(gl.SCISSOR_TEST);
		return this.texture;
	}

	destroy(gl: WebGL2RenderingContext) {
		for (const { program } of this.shaders.values()) gl.deleteProgram(program);
		for (const mesh of this.meshes.values()) {
			gl.deleteVertexArray(mesh.vao);
			gl.deleteBuffer(mesh.vertices);
			gl.deleteBuffer(mesh.indices);
		}
		if (this.texture) gl.deleteTexture(this.texture);
		if (this.framebuffer) gl.deleteFramebuffer(this.framebuffer);
		this.shaders.clear();
		this.meshes.clear();
		this.texture = undefined;
		this.framebuffer = undefined;
		this.width = this.height = 0;
	}
}
