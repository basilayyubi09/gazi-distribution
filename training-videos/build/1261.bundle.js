"use strict";
(self["rspackChunktraining_videos"] = self["rspackChunktraining_videos"] || []).push([[1261], {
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
1788(__unused_rspack___webpack_module__, __webpack_exports__, __webpack_require__) {
__webpack_require__.r(__webpack_exports__);
/* import */ var _index_zqvy14tj_mjs__rspack_import_0 = __webpack_require__(49);
/* import */ var _index_h8garhk2_mjs__rspack_import_1 = __webpack_require__(8777);
/* import */ var _index_wxhvgv2s_mjs__rspack_import_4 = __webpack_require__(8197);
/* import */ var _index_4fvp93ps_mjs__rspack_import_3 = __webpack_require__(4075);
/* import */ var remotion__rspack_import_2 = __webpack_require__(3947);





// src/radial-wipe.ts

var DEFAULT_PROGRESS = 0;
var DEFAULT_START_ANGLE = 0;
var DEFAULT_CENTER = [0.5, 0.5];
var DEFAULT_DIRECTION = "clockwise";
var DEFAULT_FEATHER = 0;
var DIRECTIONS = ["clockwise", "counterclockwise", "both"];
var radialWipeSchema = {
  progress: {
    type: "number",
    min: 0,
    max: 1,
    step: 0.01,
    default: DEFAULT_PROGRESS,
    description: "Progress",
    hiddenFromList: false
  },
  startAngle: {
    type: "rotation-degrees",
    step: 1,
    default: DEFAULT_START_ANGLE,
    description: "Start angle"
  },
  center: {
    type: "uv-coordinate",
    min: 0,
    max: 1,
    step: 0.01,
    default: DEFAULT_CENTER,
    description: "Center"
  },
  direction: {
    type: "enum",
    variants: { clockwise: {}, counterclockwise: {}, both: {} },
    default: DEFAULT_DIRECTION,
    description: "Direction"
  },
  feather: {
    type: "number",
    min: 0,
    max: 360,
    step: 1,
    default: DEFAULT_FEATHER,
    description: "Feather",
    hiddenFromList: false
  }
};
var resolve = (p) => ({
  progress: p.progress ?? DEFAULT_PROGRESS,
  startAngle: p.startAngle ?? DEFAULT_START_ANGLE,
  center: p.center ?? DEFAULT_CENTER,
  direction: p.direction ?? DEFAULT_DIRECTION,
  feather: p.feather ?? DEFAULT_FEATHER
});
var FRAGMENT_SHADER = `#version 300 es
precision highp float;
${_index_h8garhk2_mjs__rspack_import_1/* .EFFECT_COORDINATES_GLSL */.lI}
in vec2 vUv;
out vec4 fragColor;
uniform sampler2D uSource;
uniform vec2 uCenter;
uniform float uStartAngle;
uniform float uProgress;
uniform float uFeather;
uniform int uDirection;

void main() {
	vec4 source = texture(uSource, vUv);
	if (uProgress <= 0.0) { fragColor = source; return; }
	if (uProgress >= 1.0) { fragColor = vec4(0.0); return; }
	vec2 pixel = vec2(gl_FragCoord.x, uEffectTextureSize.y - gl_FragCoord.y) - uContentRect.xy;
	vec2 delta = pixel - uCenter * uContentRect.zw;
	// atan(0, 0) is undefined; the center belongs to the erased sector.
	if (dot(delta, delta) == 0.0) { fragColor = vec4(0.0); return; }
	float polarAngle = delta.y == 0.0 ? (delta.x > 0.0 ? 90.0 : -90.0)
		: degrees(atan(delta.x, -delta.y));
	float angle = mod(polarAngle - uStartAngle, 360.0);
	float sweep = 360.0;
	if (uDirection == 1) angle = 360.0 - angle;
	if (uDirection == 2) { angle = min(angle, 360.0 - angle); sweep = 180.0; }
	float distance = angle - uProgress * sweep;
	float mask = uFeather > 0.0 ? clamp(distance / uFeather + 0.5, 0.0, 1.0) : step(0.0, distance);
	fragColor = source * mask;
}
`;
var WEBGPU_SHADER = `
${_index_h8garhk2_mjs__rspack_import_1/* .WEBGPU_SINGLE_PASS_VERTEX */.fH}
struct Params { controls: vec4f, center: vec2f, }
@group(0) @binding(0) var source: texture_2d<f32>;
@group(0) @binding(1) var sourceSampler: sampler;
@group(0) @binding(2) var<uniform> params: Params;
@fragment fn fragment(input: VertexOutput) -> @location(0) vec4f {
	let color = textureSampleLevel(source, sourceSampler, input.uv, 0);
	let progress = params.controls.y;
	if (progress <= 0.0) { return color; }
	if (progress >= 1.0) { return vec4f(0); }
	let pixel = input.position.xy - effectGeometry.contentRect.xy;
	let delta = pixel - params.center * effectGeometry.contentRect.zw;
	if (dot(delta, delta) == 0.0) { return vec4f(0); }
	// Avoid the implementation-dependent atan2 result at a signed-zero X argument.
	var polarAngle = atan2(delta.x, -delta.y);
	if (delta.y == 0.0) { polarAngle = select(-1.5707963267948966, 1.5707963267948966, delta.x >= 0.0); }
	let rawAngle = degrees(polarAngle) - params.controls.x;
	var angle = rawAngle - 360.0 * floor(rawAngle / 360.0);
	var sweep = 360.0;
	if (params.controls.w == 1.0) { angle = 360.0 - angle; }
	if (params.controls.w == 2.0) { angle = min(angle, 360.0 - angle); sweep = 180.0; }
	let distance = angle - progress * sweep;
	var mask = step(0.0, distance);
	if (params.controls.z > 0.0) { mask = clamp(distance / params.controls.z + 0.5, 0.0, 1.0); }
	return color * mask;
}
`;
var radialWipe = remotion__rspack_import_2.Internals.createEffect({
  type: "remotion/radial-wipe",
  label: "radialWipe()",
  documentationLink: "https://www.remotion.dev/effects/radial-wipe",
  calculateKey: (params) => `radial-wipe-${JSON.stringify(resolve(params))}`,
  implementations: {
    webgpu: remotion__rspack_import_2.Internals.createEffectImplementation({
      setup: (target) => (0,_index_h8garhk2_mjs__rspack_import_1/* .setupWebGpuSinglePass */.DS)(target, "radial-wipe"),
      apply: ({ source, width, height, params, state, gpuDevice }) => {
        if (!gpuDevice) {
          throw new Error("A WebGPU device is required for the radial-wipe effect");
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
            r.startAngle % 360,
            r.progress,
            r.feather,
            DIRECTIONS.indexOf(r.direction),
            r.center[0],
            r.center[1],
            0,
            0
          ])
        });
      },
      cleanup: _index_h8garhk2_mjs__rspack_import_1/* .cleanupWebGpuSinglePass */.Gl
    }),
    webgl2: remotion__rspack_import_2.Internals.createEffectImplementation({
      setup: (target) => (0,_index_zqvy14tj_mjs__rspack_import_0/* .setupSinglePass */.zE)(target, FRAGMENT_SHADER, "radial wipe", [
        "uCenter",
        "uStartAngle",
        "uProgress",
        "uFeather",
        "uDirection"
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
        gl.uniform2f(uniforms.uCenter, r.center[0], r.center[1]);
        gl.uniform1f(uniforms.uStartAngle, r.startAngle % 360);
        gl.uniform1f(uniforms.uProgress, r.progress);
        gl.uniform1f(uniforms.uFeather, r.feather);
        gl.uniform1i(uniforms.uDirection, DIRECTIONS.indexOf(r.direction));
        (0,_index_zqvy14tj_mjs__rspack_import_0/* .drawSinglePass */.CT)(state);
      },
      cleanup: _index_zqvy14tj_mjs__rspack_import_0/* .cleanupSinglePass */.ww
    })
  },
  schema: radialWipeSchema,
  validateParams: (params) => {
    (0,_index_4fvp93ps_mjs__rspack_import_3/* .assertEffectParamsObject */.db)(params, "Radial wipe");
    (0,_index_wxhvgv2s_mjs__rspack_import_4/* .assertOptionalFiniteNumber */.FC)(params.progress, "progress");
    (0,_index_wxhvgv2s_mjs__rspack_import_4/* .assertOptionalFiniteNumber */.FC)(params.startAngle, "startAngle");
    (0,_index_wxhvgv2s_mjs__rspack_import_4/* .assertOptionalFiniteNumber */.FC)(params.feather, "feather");
    if (params.center !== undefined) {
      if (!Array.isArray(params.center) || params.center.length !== 2) {
        throw new TypeError('"center" must be a tuple of two finite numbers');
      }
      (0,_index_4fvp93ps_mjs__rspack_import_3/* .assertRequiredFiniteNumber */.c1)(params.center[0], "center[0]");
      (0,_index_4fvp93ps_mjs__rspack_import_3/* .assertRequiredFiniteNumber */.c1)(params.center[1], "center[1]");
    }
    const r = resolve(params);
    if (params.direction !== undefined && !DIRECTIONS.includes(params.direction)) {
      throw new TypeError('"direction" must be "clockwise", "counterclockwise" or "both"');
    }
    (0,_index_wxhvgv2s_mjs__rspack_import_4/* .validateUnitInterval */.yk)(r.progress, "progress");
    (0,_index_wxhvgv2s_mjs__rspack_import_4/* .validateUnitInterval */.yk)(r.center[0], "center[0]");
    (0,_index_wxhvgv2s_mjs__rspack_import_4/* .validateUnitInterval */.yk)(r.center[1], "center[1]");
    (0,_index_wxhvgv2s_mjs__rspack_import_4/* .validateNonNegative */.XP)(r.feather, "feather");
    if (r.feather > 360)
      throw new TypeError('"feather" must be at most 360');
  }
});


__webpack_require__.d(__webpack_exports__, {
}, {
  radialWipe: radialWipe
});


},

}]);
//# sourceMappingURL=1261.bundle.js.map