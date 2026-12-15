import type {
	CustomLayerInterface,
	CustomRenderMethodInput,
	Map as MapLibreMap
} from 'maplibre-gl';
import { PigmentField } from './pigment-field';

const vertex = `#version 300 es
precision highp float;
out vec2 v_uv;
void main() {
  vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));
  v_uv = p;
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}`;

const fragment = `#version 300 es
precision highp float;
uniform sampler2D u_map;
uniform sampler2D u_field;
uniform vec2 u_resolution;
uniform float u_amount;
uniform float u_painterly;
uniform float u_zoom;
uniform float u_pixel_ratio;
in vec2 v_uv;
out vec4 out_color;

float hash(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
}
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x),
             mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
vec4 sampleMap(vec2 uv) {
  vec4 c = texture(u_map, clamp(uv, vec2(0.0), vec2(1.0)));
  // Keep flattening fully on until the physical raster has faded out at z10;
  // otherwise its mountain shadows would reappear during the handoff to vectors.
  float physical = 1.0 - smoothstep(10.0, 12.0, u_zoom);
  if (physical > .001 && c.a > .99) {
    // Keep geographic color variation, not the physical raster's directional light.
    // Chromaticity is largely independent of illumination: gray shadow and white
    // summit both become pale paper; vegetation and arid land keep distinct washes.
    float light = max(dot(c.rgb, vec3(.299, .587, .114)), .01);
    vec3 chroma = c.rgb / light;
    float water = smoothstep(.015, .09, chroma.b - chroma.r);
    float green = smoothstep(.015, .14, chroma.g - chroma.r);
    float warm = smoothstep(.03, .28, chroma.r - chroma.b);
    vec3 land = mix(vec3(.96, .93, .85), vec3(.90, .76, .54), warm * .8);
    land = mix(land, vec3(.65, .77, .51), green * .88);
    // Strong orange road ink is not terrain illumination. Preserve its color
    // during the regional-to-city transition, without changing Illustrated mode.
    float ink = smoothstep(.22, .4, chroma.r - chroma.g) * u_painterly * smoothstep(7.0, 9.0, u_zoom);
    c.rgb = mix(c.rgb, land, physical * (1.0 - water) * (1.0 - ink));
  }
  return c;
}
vec3 colorAt(vec2 uv, vec3 fallback) {
  vec4 c = sampleMap(uv);
  return c.a > .99 ? c.rgb : fallback;
}
float waterMask(vec3 color) {
  return smoothstep(.045, .12, color.b - color.r) * smoothstep(.015, .065, color.b - color.g);
}
void main() {
  // Brush sizes and paper tooth are CSS-pixel sized, including on Retina displays.
  vec2 px = u_pixel_ratio / u_resolution;
  vec2 p = gl_FragCoord.xy / u_pixel_ratio;
  vec4 original = sampleMap(v_uv);
  // Do not paint the space outside the globe.
  if (original.a < .01) { out_color = original; return; }
  float strength = u_amount * u_painterly;
  vec4 field = strength > .001 ? texture(u_field, v_uv) : vec4(.5);
  float detail = smoothstep(13.0, 18.0, u_zoom);
  // Broad pigment at regional scales; small blooms on the globe and at street level.
  float brushScale = mix(.6, 1.0, smoothstep(2.0, 7.0, u_zoom)) * mix(1.0, .4, detail);
  vec3 c = original.rgb;
  float coast = 0.0;
  float water = waterMask(c);
  if (strength > .001) {
    vec2 warp = field.ab - .5;
    vec2 uv = v_uv + warp * px * 5.5 * strength * brushScale;
    c = colorAt(uv, original.rgb);
    vec3 center = c;
    // A restrained fringe keeps small lakes/inlets blue instead of outlining
    // most of their interior. The larger-scale blooms supply the watercolor wash.
    vec2 radius = px * (.9 + strength * 1.1) * brushScale;
    vec3 n = colorAt(uv + vec2(0, radius.y), c);
    vec3 s = colorAt(uv - vec2(0, radius.y), c);
    vec3 e = colorAt(uv + vec2(radius.x, 0), c);
    vec3 w = colorAt(uv - vec2(radius.x, 0), c);
    vec3 wash = (n + s + e + w + c * 4.0) / 8.0;
    // Soft diffusion plus pigment pooling at boundaries, not just a global blur.
    c = mix(c, wash, strength * mix(.38, .25, detail));
    vec3 darkest = min(min(n, s), min(e, w));
    float edge = length(center - wash);
    c = mix(c, min(c, darkest), strength * .2);
    c -= edge * strength * .12;

    water = waterMask(center);
    float ln = 1.0 - waterMask(n), ls = 1.0 - waterMask(s);
    float le = 1.0 - waterMask(e), lw = 1.0 - waterMask(w);
    // Leave a little unpainted paper along shores. Suppress it in narrow canals
    // with land on opposite sides, so fine waterways do not turn entirely white.
    float thin = max(ln * ls, le * lw);
    coast = water * max(max(ln, ls), max(le, lw)) * (1.0 - thin);

    // Pigment is projected with the map, not painted onto the screen.
    // The same blooms stay with their coast through pans, pitch and rotation.
    float bloom = field.r;
    float tide = field.g;
    float bluePool = smoothstep(.46, .73, bloom);
    float tealPool = smoothstep(.35, .7, tide);
    vec3 blue = vec3(.20, .47, .74);
    vec3 teal = vec3(.28, .66, .63);
    c = mix(c, blue, water * bluePool * strength * .78);
    c = mix(c, teal, water * tealPool * strength * .65);
    float backrun = smoothstep(.58, .8, field.b);
    c = mix(c, vec3(.68, .86, .84), water * backrun * strength * .42);
    float lifted = smoothstep(.52, .78, bloom);
    c = mix(c, vec3(.99, .96, .88), (1.0 - water) * lifted * strength * .16);
    c *= 1.0 - (1.0 - water) * bluePool * strength * .055;
  }

  float cloud = field.g;
  float granulation = field.a;
  float tooth = hash(p);
  float fibers = noise(vec2(p.x * .7, p.y * 2.7));
  float paper = (tooth - .5) * .038 + (fibers - .5) * .022;
  float pigment = (cloud - .5) * .2 + (granulation - .5) * .09;
  // Darker pigments granulate more than the unpainted paper.
  float density = 1.0 - dot(c, vec3(.299, .587, .114));
  c += paper * u_amount * mix(1.0, .7, detail) * (1.0 + u_painterly * .65);
  // Vary pigment density multiplicatively: adding gray washed out the colors.
  c *= exp(-pigment * strength * (.7 + density));
  float luminance = dot(c, vec3(.299, .587, .114));
  c = mix(vec3(luminance), c, 1.0 + strength * .12);
  c = mix(c, vec3(.98, .95, .88), max(0.0, cloud - .55) * strength * .035);
  c = mix(c, vec3(1.0, .982, .925), coast * clamp(strength * 1.35, 0.0, 1.0));
  out_color = vec4(clamp(c, 0.0, 1.0), original.a);
}`;

/** Fullscreen drawing effects before labels, in the same map/context.
 * A geographically projected pigment/hatch field follows the map's camera;
 * only paper tooth stays screen-fixed. No additional tiles or animation loop.
 */
export class WatercolorLayer implements CustomLayerInterface {
	readonly id = 'atlas-watercolor';
	type = 'custom' as const;
	renderingMode = '2d' as const;
	amount = 0.8;
	private map?: MapLibreMap;
	private program?: WebGLProgram;
	private texture?: WebGLTexture;
	private vao?: WebGLVertexArrayObject;
	private width = 0;
	private height = 0;
	private field = new PigmentField();
	private uniforms: Record<string, WebGLUniformLocation | null> = {};

	onAdd(map: MapLibreMap, gl: WebGL2RenderingContext) {
		this.map = map;
		const compile = (type: number, source: string) => {
			const shader = gl.createShader(type)!;
			gl.shaderSource(shader, source);
			gl.compileShader(shader);
			if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
				const log = gl.getShaderInfoLog(shader);
				gl.deleteShader(shader);
				throw new Error(`Watercolor shader: ${log}`);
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
			throw new Error(`Watercolor program: ${log}`);
		}
		this.program = program;
		this.texture = gl.createTexture()!;
		this.vao = gl.createVertexArray()!;
		for (const name of [
			'u_map',
			'u_field',
			'u_resolution',
			'u_amount',
			'u_painterly',
			'u_zoom',
			'u_pixel_ratio'
		]) {
			this.uniforms[name] = gl.getUniformLocation(program, name);
		}
	}

	render(gl: WebGL2RenderingContext, args: CustomRenderMethodInput) {
		if (!this.program || !this.texture) return;
		const viewport = gl.getParameter(gl.VIEWPORT) as Int32Array;
		const [x, y, width, height] = viewport;
		gl.activeTexture(gl.TEXTURE0);
		gl.bindTexture(gl.TEXTURE_2D, this.texture);
		if (this.width !== width || this.height !== height) {
			this.width = width;
			this.height = height;
			gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, width, height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
			gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
			gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
			gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
			gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
		}
		gl.copyTexSubImage2D(gl.TEXTURE_2D, 0, 0, 0, x, y, width, height);
		const field =
			this.map && this.amount > 0.001
				? this.field.render(gl, this.map, args, viewport)
				: this.texture;
		gl.activeTexture(gl.TEXTURE1);
		gl.bindTexture(gl.TEXTURE_2D, field);
		gl.activeTexture(gl.TEXTURE0);
		gl.bindTexture(gl.TEXTURE_2D, this.texture);
		gl.useProgram(this.program);
		gl.bindVertexArray(this.vao!);
		gl.disable(gl.DEPTH_TEST);
		gl.disable(gl.STENCIL_TEST);
		gl.disable(gl.BLEND);
		gl.disable(gl.CULL_FACE);
		gl.depthMask(false);
		gl.colorMask(true, true, true, true);
		gl.uniform1i(this.uniforms.u_map, 0);
		gl.uniform1i(this.uniforms.u_field, 1);
		gl.uniform2f(this.uniforms.u_resolution, width, height);
		gl.uniform1f(this.uniforms.u_amount, this.amount);
		gl.uniform1f(this.uniforms.u_painterly, 1);
		gl.uniform1f(this.uniforms.u_zoom, this.map?.getZoom() ?? 12);
		gl.uniform1f(
			this.uniforms.u_pixel_ratio,
			width / Math.max(1, this.map?.getCanvas().clientWidth ?? width)
		);
		gl.drawArrays(gl.TRIANGLES, 0, 3);
		gl.bindVertexArray(null);
	}

	onRemove(_map: MapLibreMap, gl: WebGL2RenderingContext) {
		this.field.destroy(gl);
		if (this.texture) gl.deleteTexture(this.texture);
		if (this.program) gl.deleteProgram(this.program);
		if (this.vao) gl.deleteVertexArray(this.vao);
		this.map = undefined;
	}
}
