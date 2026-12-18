"use strict";
(self["rspackChunktraining_videos"] = self["rspackChunktraining_videos"] || []).push([[8581], {
49(__unused_rspack___webpack_module__, __webpack_exports__, __webpack_require__) {
/* import */ var _index_h8garhk2_mjs__rspack_import_0 = __webpack_require__(8777);
/* import */ var remotion__rspack_import_1 = __webpack_require__(3947);


// src/single-pass-runtime.ts

var VERTEX_SHADER = `#version 300 es
layout(location = 0) in vec2 aPos;
layout(location = 1) in vec2 aUv;
out vec2 vUv;

void main() {
	vUv = aUv;
	gl_Position = vec4(aPos, 0.0, 1.0);
}
`;
var setupSinglePass = (target, fragmentShader, effectName, uniformNames) => {
  const gl = target.getContext("webgl2", {
    premultipliedAlpha: true,
    alpha: true,
    preserveDrawingBuffer: true
  });
  if (!gl)
    throw remotion__rspack_import_1.Internals.createWebGL2ContextError(`${effectName} effect`);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
  const shaders = [];
  const program = gl.createProgram();
  const vao = gl.createVertexArray();
  const vbo = gl.createBuffer();
  const texture = gl.createTexture();
  try {
    if (!program || !vao || !vbo || !texture) {
      throw new Error(`Could not allocate ${effectName} WebGL resources`);
    }
    for (const [type, source] of [
      [gl.VERTEX_SHADER, VERTEX_SHADER],
      [gl.FRAGMENT_SHADER, fragmentShader]
    ]) {
      const shader = gl.createShader(type);
      if (!shader)
        throw new Error(`Could not create ${effectName} shader`);
      shaders.push(shader);
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
        throw new Error(`${effectName} shader compile failed: ${gl.getShaderInfoLog(shader)}`);
      }
      gl.attachShader(program, shader);
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      throw new Error(`${effectName} program link failed: ${gl.getProgramInfoLog(program)}`);
    }
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 0, 0, 1, -1, 1, 0, -1, 1, 0, 1, 1, 1, 1, 1]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 16, 0);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 2, gl.FLOAT, false, 16, 8);
    gl.bindVertexArray(null);
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.bindTexture(gl.TEXTURE_2D, null);
    return {
      gl,
      program,
      vao,
      vbo,
      texture,
      uniforms: Object.fromEntries(["uSource", "uContentRect", "uEffectTextureSize", ...uniformNames].map((name) => [name, gl.getUniformLocation(program, name)]))
    };
  } catch (error) {
    gl.deleteTexture(texture);
    gl.deleteBuffer(vbo);
    gl.deleteVertexArray(vao);
    gl.deleteProgram(program);
    throw error;
  } finally {
    for (const shader of shaders)
      gl.deleteShader(shader);
  }
};
var prepareSinglePassSource = ({
  state,
  source,
  width,
  height,
  flipSourceY
}) => {
  const { gl, program, texture, vao, uniforms } = state;
  gl.viewport(0, 0, width, height);
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, flipSourceY);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
  gl.useProgram(program);
  gl.uniform1i(uniforms.uSource, 0);
  if (uniforms.uContentRect !== null || uniforms.uEffectTextureSize !== null) {
    const rect = remotion__rspack_import_1.Internals.getEffectChainLink(gl.canvas)?.contentRect ?? {
      x: 0,
      y: 0,
      width,
      height
    };
    (0,_index_h8garhk2_mjs__rspack_import_0/* .setEffectCoordinateUniforms */.zl)(gl, uniforms.uContentRect, uniforms.uEffectTextureSize, rect, width, height);
  }
  gl.bindVertexArray(vao);
};
var drawSinglePass = ({ gl }) => {
  gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  gl.bindVertexArray(null);
  gl.bindTexture(gl.TEXTURE_2D, null);
  gl.useProgram(null);
};
var cleanupSinglePass = ({
  gl,
  program,
  vao,
  vbo,
  texture
}) => {
  gl.deleteTexture(texture);
  gl.deleteBuffer(vbo);
  gl.deleteProgram(program);
  gl.deleteVertexArray(vao);
};



__webpack_require__.d(__webpack_exports__, {
}, {
  CT: drawSinglePass,
  ww: cleanupSinglePass,
  yc: prepareSinglePassSource,
  zE: setupSinglePass
});


},
6647(__unused_rspack___webpack_module__, __webpack_exports__, __webpack_require__) {
__webpack_require__.r(__webpack_exports__);
/* import */ var _index_zqvy14tj_mjs__rspack_import_0 = __webpack_require__(49);
/* import */ var _index_h8garhk2_mjs__rspack_import_1 = __webpack_require__(8777);
/* import */ var _index_wxhvgv2s_mjs__rspack_import_4 = __webpack_require__(8197);
/* import */ var _index_4fvp93ps_mjs__rspack_import_3 = __webpack_require__(4075);
/* import */ var remotion__rspack_import_2 = __webpack_require__(3947);





// src/iris-wipe.ts

var { createEffect } = remotion__rspack_import_2.Internals;
var DEFAULT_CENTER = [0.5, 0.5];
var DEFAULT_POINTS = 6;
var DEFAULT_OUTER_RADIUS = 0;
var DEFAULT_USE_INNER_RADIUS = false;
var DEFAULT_INNER_RADIUS = 0;
var DEFAULT_ROTATION = 0;
var DEFAULT_FEATHER = 0;
var irisWipeSchema = {
  center: {
    type: "uv-coordinate",
    min: 0,
    max: 1,
    step: 0.01,
    default: DEFAULT_CENTER,
    description: "Center"
  },
  points: {
    type: "number",
    min: 3,
    max: 64,
    step: 1,
    integer: true,
    default: DEFAULT_POINTS,
    description: "Points",
    hiddenFromList: false
  },
  outerRadius: {
    type: "number",
    min: 0,
    max: 2000,
    step: 1,
    default: DEFAULT_OUTER_RADIUS,
    description: "Outer radius",
    hiddenFromList: false
  },
  useInnerRadius: {
    type: "boolean",
    default: DEFAULT_USE_INNER_RADIUS,
    description: "Use inner radius"
  },
  innerRadius: {
    type: "number",
    min: 0,
    max: 2000,
    step: 1,
    default: DEFAULT_INNER_RADIUS,
    description: "Inner radius",
    hiddenFromList: false
  },
  rotation: {
    type: "rotation-degrees",
    step: 1,
    default: DEFAULT_ROTATION,
    description: "Rotation"
  },
  feather: {
    type: "number",
    min: 0,
    max: 500,
    step: 1,
    default: DEFAULT_FEATHER,
    description: "Feather",
    hiddenFromList: false
  }
};
var resolve = (params) => ({
  center: params.center ?? DEFAULT_CENTER,
  points: params.points ?? DEFAULT_POINTS,
  outerRadius: params.outerRadius ?? DEFAULT_OUTER_RADIUS,
  useInnerRadius: params.useInnerRadius ?? DEFAULT_USE_INNER_RADIUS,
  innerRadius: params.innerRadius ?? DEFAULT_INNER_RADIUS,
  rotation: params.rotation ?? DEFAULT_ROTATION,
  feather: params.feather ?? DEFAULT_FEATHER
});
var validateIrisWipeParams = (params) => {
  (0,_index_4fvp93ps_mjs__rspack_import_3/* .assertEffectParamsObject */.db)(params, "Iris wipe");
  (0,_index_wxhvgv2s_mjs__rspack_import_4/* .assertOptionalFiniteNumber */.FC)(params.points, "points");
  (0,_index_wxhvgv2s_mjs__rspack_import_4/* .assertOptionalFiniteNumber */.FC)(params.outerRadius, "outerRadius");
  (0,_index_4fvp93ps_mjs__rspack_import_3/* .assertOptionalBoolean */.fX)(params.useInnerRadius, "useInnerRadius");
  (0,_index_wxhvgv2s_mjs__rspack_import_4/* .assertOptionalFiniteNumber */.FC)(params.innerRadius, "innerRadius");
  (0,_index_wxhvgv2s_mjs__rspack_import_4/* .assertOptionalFiniteNumber */.FC)(params.rotation, "rotation");
  (0,_index_wxhvgv2s_mjs__rspack_import_4/* .assertOptionalFiniteNumber */.FC)(params.feather, "feather");
  if (params.center !== undefined) {
    if (!Array.isArray(params.center) || params.center.length !== 2) {
      throw new TypeError('"center" must be a [number, number] tuple');
    }
    (0,_index_4fvp93ps_mjs__rspack_import_3/* .assertRequiredFiniteNumber */.c1)(params.center[0], "center[0]");
    (0,_index_4fvp93ps_mjs__rspack_import_3/* .assertRequiredFiniteNumber */.c1)(params.center[1], "center[1]");
    (0,_index_wxhvgv2s_mjs__rspack_import_4/* .validateUnitInterval */.yk)(params.center[0], "center[0]");
    (0,_index_wxhvgv2s_mjs__rspack_import_4/* .validateUnitInterval */.yk)(params.center[1], "center[1]");
  }
  const r = resolve(params);
  if (!Number.isInteger(r.points) || r.points < 3 || r.points > 64) {
    throw new TypeError(`"points" must be an integer between 3 and 64, but got ${JSON.stringify(r.points)}`);
  }
  (0,_index_wxhvgv2s_mjs__rspack_import_4/* .validateNonNegative */.XP)(r.outerRadius, "outerRadius");
  (0,_index_wxhvgv2s_mjs__rspack_import_4/* .validateNonNegative */.XP)(r.innerRadius, "innerRadius");
  (0,_index_wxhvgv2s_mjs__rspack_import_4/* .validateNonNegative */.XP)(r.feather, "feather");
};
var FRAGMENT_SHADER = `#version 300 es
precision highp float;
${_index_h8garhk2_mjs__rspack_import_1/* .EFFECT_COORDINATES_GLSL */.lI}

in vec2 vUv;
out vec4 fragColor;

uniform sampler2D uSource;
uniform vec2 uResolution;
uniform vec2 uCenter;
uniform int uPoints;
uniform float uOuterRadius;
uniform bool uUseInnerRadius;
uniform float uInnerRadius;
uniform float uRotation;
uniform float uFeather;

const float TAU = 6.283185307179586;

float cross2d(vec2 a, vec2 b) {
	return a.x * b.y - a.y * b.x;
}

void main() {
	vec4 source = texture(uSource, vUv);
	if (uOuterRadius <= 0.0) {
		fragColor = source;
		return;
	}

	vec2 position = (textureUvToElementUv(vec2(vUv.x, 1.0 - vUv.y), uResolution) - uCenter) * uContentRect.zw;
	float radius = length(position);
	float innerRadius = uUseInnerRadius ? uInnerRadius : uOuterRadius;
	float boundary = min(uOuterRadius, innerRadius);
	if (radius > 0.000001) {
		float vertexCount = float(uPoints) * (uUseInnerRadius ? 2.0 : 1.0);
		float angleStep = TAU / vertexCount;
		float angle = mod(atan(position.x, -position.y) - uRotation, TAU);
		float index = min(floor(angle / angleStep), vertexCount - 1.0);
		float firstRadius = uUseInnerRadius && mod(index, 2.0) == 1.0
			? innerRadius : uOuterRadius;
		float secondRadius = uUseInnerRadius && mod(index + 1.0, 2.0) == 1.0
			? innerRadius : uOuterRadius;
		float firstAngle = uRotation + index * angleStep;
		float secondAngle = firstAngle + angleStep;
		vec2 first = firstRadius * vec2(sin(firstAngle), -cos(firstAngle));
		vec2 second = secondRadius * vec2(sin(secondAngle), -cos(secondAngle));
		vec2 edge = second - first;
		float denominator = cross2d(position / radius, edge);
		boundary = abs(denominator) < 0.000001
			? uOuterRadius : cross2d(first, edge) / denominator;
	}

	float mask = uFeather > 0.0
		? clamp((radius - boundary) / uFeather + 0.5, 0.0, 1.0)
		: step(boundary, radius);
	fragColor = source * mask;
}
`;
var WEBGPU_SHADER = `
${_index_h8garhk2_mjs__rspack_import_1/* .WEBGPU_SINGLE_PASS_VERTEX */.fH}
// Polygon and star geometry adapted from EffectCraft; see THIRD_PARTY_LICENSES.md.
struct Params { resolutionCenter: vec4f, radii: vec4f, controls: vec4f, }
@group(0) @binding(0) var source: texture_2d<f32>;
@group(0) @binding(1) var sourceSampler: sampler;
@group(0) @binding(2) var<uniform> params: Params;
fn cross2d(a: vec2f, b: vec2f) -> f32 { return a.x * b.y - a.y * b.x; }
@fragment fn fragment(input: VertexOutput) -> @location(0) vec4f {
	let color = textureSampleLevel(source, sourceSampler, input.uv, 0);
	let outerRadius = params.radii.y;
	if (outerRadius <= 0.0) { return color; }
	let position = (textureUvToElementUv(input.uv, params.resolutionCenter.xy) - params.resolutionCenter.zw) * effectGeometry.contentRect.zw;
	let radius = length(position);
	let useInnerRadius = params.radii.z != 0.0;
	let innerRadius = select(outerRadius, params.radii.w, useInnerRadius);
	var boundary = min(outerRadius, innerRadius);
	if (radius > 0.000001) {
		let vertexCount = params.radii.x * select(1.0, 2.0, useInnerRadius);
		let angleStep = 6.283185307179586 / vertexCount;
		// Avoid the implementation-dependent atan2 result at a signed-zero X argument.
		var polarAngle = atan2(position.x, -position.y);
		if (position.y == 0.0) { polarAngle = select(-1.5707963267948966, 1.5707963267948966, position.x >= 0.0); }
		let rawAngle = polarAngle - params.controls.x;
		let angle = rawAngle - 6.283185307179586 * floor(rawAngle / 6.283185307179586);
		let index = min(floor(angle / angleStep), vertexCount - 1.0);
		let firstRadius = select(outerRadius, innerRadius, useInnerRadius && index % 2.0 == 1.0);
		let secondRadius = select(outerRadius, innerRadius, useInnerRadius && (index + 1.0) % 2.0 == 1.0);
		let firstAngle = params.controls.x + index * angleStep;
		let secondAngle = firstAngle + angleStep;
		let first = firstRadius * vec2f(sin(firstAngle), -cos(firstAngle));
		let second = secondRadius * vec2f(sin(secondAngle), -cos(secondAngle));
		let edge = second - first;
		let denominator = cross2d(position / radius, edge);
		boundary = outerRadius;
		if (abs(denominator) >= 0.000001) { boundary = cross2d(first, edge) / denominator; }
	}
	var mask = step(boundary, radius);
	if (params.controls.y > 0.0) { mask = clamp((radius - boundary) / params.controls.y + 0.5, 0.0, 1.0); }
	return color * mask;
}
`;
var irisWipe = createEffect({
  type: "remotion/iris-wipe",
  label: "irisWipe()",
  documentationLink: "https://www.remotion.dev/effects/iris-wipe",
  calculateKey: (params) => {
    const r = resolve(params);
    return `iris-wipe-${r.center.join(":")}-${r.points}-${r.outerRadius}-${r.useInnerRadius}-${r.innerRadius}-${r.rotation}-${r.feather}`;
  },
  implementations: {
    webgpu: remotion__rspack_import_2.Internals.createEffectImplementation({
      setup: (target) => (0,_index_h8garhk2_mjs__rspack_import_1/* .setupWebGpuSinglePass */.DS)(target, "iris-wipe"),
      apply: ({ source, width, height, params, state, gpuDevice }) => {
        if (!gpuDevice) {
          throw new Error("A WebGPU device is required for the iris-wipe effect");
        }
        const r = resolve(params);
        (0,_index_h8garhk2_mjs__rspack_import_1/* .applyWebGpuSinglePass */.UI)({
          source,
          width,
          height,
          state,
          device: gpuDevice,
          shader: WEBGPU_SHADER,
          uniformData: new Float32Array([
            width,
            height,
            r.center[0],
            r.center[1],
            r.points,
            r.outerRadius,
            r.useInnerRadius ? 1 : 0,
            r.innerRadius,
            r.rotation % 360 * Math.PI / 180,
            r.feather,
            0,
            0
          ])
        });
      },
      cleanup: _index_h8garhk2_mjs__rspack_import_1/* .cleanupWebGpuSinglePass */.Gl
    }),
    webgl2: remotion__rspack_import_2.Internals.createEffectImplementation({
      setup: (target) => (0,_index_zqvy14tj_mjs__rspack_import_0/* .setupSinglePass */.zE)(target, FRAGMENT_SHADER, "iris wipe", [
        "uResolution",
        "uCenter",
        "uPoints",
        "uOuterRadius",
        "uUseInnerRadius",
        "uInnerRadius",
        "uRotation",
        "uFeather"
      ]),
      apply: ({ source, width, height, params, state, flipSourceY }) => {
        const r = resolve(params);
        const { gl, uniforms } = state;
        (0,_index_zqvy14tj_mjs__rspack_import_0/* .prepareSinglePassSource */.yc)({
          state,
          source,
          width,
          height,
          flipSourceY
        });
        if (uniforms.uResolution)
          gl.uniform2f(uniforms.uResolution, width, height);
        if (uniforms.uCenter)
          gl.uniform2f(uniforms.uCenter, r.center[0], r.center[1]);
        if (uniforms.uPoints)
          gl.uniform1i(uniforms.uPoints, r.points);
        if (uniforms.uOuterRadius)
          gl.uniform1f(uniforms.uOuterRadius, r.outerRadius);
        if (uniforms.uUseInnerRadius)
          gl.uniform1i(uniforms.uUseInnerRadius, r.useInnerRadius ? 1 : 0);
        if (uniforms.uInnerRadius)
          gl.uniform1f(uniforms.uInnerRadius, r.innerRadius);
        if (uniforms.uRotation)
          gl.uniform1f(uniforms.uRotation, r.rotation % 360 * Math.PI / 180);
        if (uniforms.uFeather)
          gl.uniform1f(uniforms.uFeather, r.feather);
        (0,_index_zqvy14tj_mjs__rspack_import_0/* .drawSinglePass */.CT)(state);
      },
      cleanup: _index_zqvy14tj_mjs__rspack_import_0/* .cleanupSinglePass */.ww
    })
  },
  schema: irisWipeSchema,
  validateParams: validateIrisWipeParams
});


__webpack_require__.d(__webpack_exports__, {
}, {
  irisWipe: irisWipe,
  irisWipeSchema: irisWipeSchema
});


},

}]);
//# sourceMappingURL=8581.bundle.js.map