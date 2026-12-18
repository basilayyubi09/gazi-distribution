"use strict";
(self["rspackChunktraining_videos"] = self["rspackChunktraining_videos"] || []).push([[6628], {
3154(__unused_rspack___webpack_module__, __webpack_exports__, __webpack_require__) {
/* import */ var _index_h8garhk2_mjs__rspack_import_0 = __webpack_require__(8777);
/* import */ var remotion__rspack_import_1 = __webpack_require__(3947);


// src/progressive-pixelate-runtime.ts

var { createWebGL2ContextError } = remotion__rspack_import_1.Internals;
var VERTEX_SHADER = `#version 300 es
layout(location = 0) in vec2 aPos;
layout(location = 1) in vec2 aUv;
out vec2 vUv;

void main() {
	vUv = aUv;
	gl_Position = vec4(aPos, 0.0, 1.0);
}
`;
var FRAGMENT_SHADER = `#version 300 es
precision highp float;
${_index_h8garhk2_mjs__rspack_import_0/* .EFFECT_COORDINATES_GLSL */.lI}

in vec2 vUv;
out vec4 fragColor;

uniform sampler2D uSource;
uniform vec2 uResolution;
uniform int uMode;
uniform vec2 uStart;
uniform vec2 uEnd;
uniform vec2 uCenter;
uniform float uWidth;
uniform float uHeight;
uniform float uRotation;
uniform float uRadialStart;
uniform float uStartBlockSize;
uniform float uEndBlockSize;

float linearProgress(vec2 uv) {
	vec2 gradient = uEnd - uStart;
	float gradientLengthSq = dot(gradient, gradient);
	if (gradientLengthSq <= 0.0000001) {
		return 0.0;
	}

	return clamp(dot(uv - uStart, gradient) / gradientLengthSq, 0.0, 1.0);
}

float radialProgress(vec2 uv) {
	vec2 radii = vec2(uWidth, uHeight) * uContentRect.zw * 0.5;
	if (radii.x <= 0.0000001 || radii.y <= 0.0000001) {
		return 0.0;
	}

	vec2 delta = (uv - uCenter) * uContentRect.zw;
	float angle = radians(uRotation);
	float c = cos(angle);
	float s = sin(angle);
	vec2 local = vec2(
		c * delta.x + s * delta.y,
		-s * delta.x + c * delta.y
	);
	float ellipseProgress = clamp(length(local / radii), 0.0, 1.0);
	float distance = 1.0 - uRadialStart;
	return abs(distance) <= 0.0000001
		? step(uRadialStart, ellipseProgress)
		: clamp((ellipseProgress - uRadialStart) / distance, 0.0, 1.0);
}

vec4 samplePixelated(float blockSize) {
	vec2 localUv = textureUvToElementUvBottomLeft(vUv, uResolution);
	vec2 pixelSizeUv = vec2(blockSize) / uContentRect.zw;
	vec2 blockUv = floor(localUv / pixelSizeUv) * pixelSizeUv + pixelSizeUv * 0.5;
	return texture(uSource, elementUvToTextureUvBottomLeft(blockUv, uResolution));
}

void main() {
	// Public UV coordinates use top-left origin, matching canvas/CSS coordinates.
	vec2 publicUv = textureUvToElementUv(vec2(vUv.x, 1.0 - vUv.y), uResolution);
	float progress = uMode == 0
		? linearProgress(publicUv)
		: radialProgress(publicUv);
	float targetBlockSize = max(
		1.0,
		mix(uStartBlockSize, uEndBlockSize, progress)
	);

	// Adjacent power-of-two grids remain aligned as the block size changes.
	float level = log2(targetBlockSize);
	float lowerBlockSize = exp2(floor(level));
	float upperBlockSize = lowerBlockSize * 2.0;
	float levelProgress = fract(level);
	fragColor = mix(
		samplePixelated(lowerBlockSize),
		samplePixelated(upperBlockSize),
		levelProgress
	);
}
`;
var compileShader = (gl, type, source) => {
  const shader = gl.createShader(type);
  if (!shader) {
    throw new Error("Failed to create WebGL shader");
  }
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    const log = gl.getShaderInfoLog(shader);
    gl.deleteShader(shader);
    throw new Error(`Progressive pixelate shader compile failed: ${log ?? "(no log)"}`);
  }
  return shader;
};
var linkProgram = (gl, vs, fs) => {
  const program = gl.createProgram();
  if (!program) {
    throw new Error("Failed to create WebGL program");
  }
  gl.attachShader(program, vs);
  gl.attachShader(program, fs);
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    const log = gl.getProgramInfoLog(program);
    gl.deleteProgram(program);
    throw new Error(`Progressive pixelate program link failed: ${log ?? "(no log)"}`);
  }
  return program;
};
var setupProgressivePixelate = (target) => {
  const gl = target.getContext("webgl2", {
    premultipliedAlpha: true,
    alpha: true,
    preserveDrawingBuffer: true
  });
  if (!gl) {
    throw createWebGL2ContextError("progressive pixelate effect");
  }
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
  const vs = compileShader(gl, gl.VERTEX_SHADER, VERTEX_SHADER);
  const fs = compileShader(gl, gl.FRAGMENT_SHADER, FRAGMENT_SHADER);
  const program = linkProgram(gl, vs, fs);
  gl.deleteShader(vs);
  gl.deleteShader(fs);
  const vao = gl.createVertexArray();
  if (!vao) {
    throw new Error("Failed to create WebGL vertex array");
  }
  gl.bindVertexArray(vao);
  const data = new Float32Array([
    -1,
    -1,
    0,
    0,
    1,
    -1,
    1,
    0,
    -1,
    1,
    0,
    1,
    1,
    1,
    1,
    1
  ]);
  const vbo = gl.createBuffer();
  if (!vbo) {
    throw new Error("Failed to create WebGL buffer");
  }
  gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
  gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 16, 0);
  gl.enableVertexAttribArray(1);
  gl.vertexAttribPointer(1, 2, gl.FLOAT, false, 16, 8);
  gl.bindVertexArray(null);
  const texture = gl.createTexture();
  if (!texture) {
    throw new Error("Failed to create WebGL texture");
  }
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
    uniforms: {
      uSource: gl.getUniformLocation(program, "uSource"),
      uContentRect: gl.getUniformLocation(program, "uContentRect"),
      uResolution: gl.getUniformLocation(program, "uResolution"),
      uMode: gl.getUniformLocation(program, "uMode"),
      uStart: gl.getUniformLocation(program, "uStart"),
      uEnd: gl.getUniformLocation(program, "uEnd"),
      uCenter: gl.getUniformLocation(program, "uCenter"),
      uWidth: gl.getUniformLocation(program, "uWidth"),
      uHeight: gl.getUniformLocation(program, "uHeight"),
      uRotation: gl.getUniformLocation(program, "uRotation"),
      uRadialStart: gl.getUniformLocation(program, "uRadialStart"),
      uStartBlockSize: gl.getUniformLocation(program, "uStartBlockSize"),
      uEndBlockSize: gl.getUniformLocation(program, "uEndBlockSize")
    }
  };
};
var prepareProgressivePixelate = ({
  state,
  source,
  width,
  height,
  contentRect,
  flipSourceY
}) => {
  const { gl, uniforms } = state;
  gl.viewport(0, 0, width, height);
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  gl.clearColor(0, 0, 0, 0);
  gl.clear(gl.COLOR_BUFFER_BIT);
  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_2D, state.texture);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, flipSourceY);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
  gl.useProgram(state.program);
  if (uniforms.uSource)
    gl.uniform1i(uniforms.uSource, 0);
  (0,_index_h8garhk2_mjs__rspack_import_0/* .setEffectCoordinateUniforms */.zl)(gl, uniforms.uContentRect, uniforms.uResolution, contentRect, width, height);
};
var drawProgressivePixelate = (state) => {
  const { gl } = state;
  gl.bindVertexArray(state.vao);
  gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  gl.bindVertexArray(null);
  gl.bindTexture(gl.TEXTURE_2D, null);
  gl.useProgram(null);
};
var cleanupProgressivePixelate = ({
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
var PROGRESSIVE_PIXELATE_WEBGPU_SHADER = `
${_index_h8garhk2_mjs__rspack_import_0/* .WEBGPU_SINGLE_PASS_VERTEX */.fH}
struct Params {
 resolutionModeBlock: vec4f,
 startEnd: vec4f,
 centerSize: vec4f,
 controls: vec4f,
}
@group(0) @binding(0) var source: texture_2d<f32>;
@group(0) @binding(1) var sourceSampler: sampler;
@group(0) @binding(2) var<uniform> params: Params;
fn linearProgress(uv: vec2f) -> f32 {
 let gradient = params.startEnd.zw - params.startEnd.xy;
 let gradientLengthSq = dot(gradient, gradient);
 if (gradientLengthSq <= 0.0000001) { return 0.0; }
 return clamp(dot(uv - params.startEnd.xy, gradient) / gradientLengthSq, 0.0, 1.0);
}
fn radialProgress(uv: vec2f) -> f32 {
 let radii = params.centerSize.zw * effectGeometry.contentRect.zw * 0.5;
 if (radii.x <= 0.0000001 || radii.y <= 0.0000001) { return 0.0; }
 let delta = (uv - params.centerSize.xy) * effectGeometry.contentRect.zw;
 let angle = radians(params.controls.x);
 let c = cos(angle);
 let s = sin(angle);
 let local = vec2f(c * delta.x + s * delta.y, -s * delta.x + c * delta.y);
 let ellipseProgress = clamp(length(local / radii), 0.0, 1.0);
 let distance = 1.0 - params.controls.y;
 if (abs(distance) <= 0.0000001) { return step(params.controls.y, ellipseProgress); }
 return clamp((ellipseProgress - params.controls.y) / distance, 0.0, 1.0);
}
fn samplePixelated(uv: vec2f, blockSize: f32) -> vec4f {
 let pixelSizeUv = vec2f(blockSize) / effectGeometry.contentRect.zw;
 let blockUv = floor(uv / pixelSizeUv) * pixelSizeUv + pixelSizeUv * 0.5;
 return textureSampleLevel(source, sourceSampler, elementUvToTextureUv(vec2f(blockUv.x, 1.0 - blockUv.y), params.resolutionModeBlock.xy), 0);
}
@fragment fn fragment(input: VertexOutput) -> @location(0) vec4f {
 let elementUv = textureUvToElementUv(input.uv, params.resolutionModeBlock.xy);
 var progress: f32;
 if (params.resolutionModeBlock.z == 0.0) { progress = linearProgress(elementUv); }
 else { progress = radialProgress(elementUv); }
 let targetBlockSize = max(1.0, mix(params.resolutionModeBlock.w, params.controls.z, progress));
 let level = log2(targetBlockSize);
 let lowerBlockSize = exp2(floor(level));
 let upperBlockSize = lowerBlockSize * 2.0;
 let levelProgress = fract(level);
 let uv = vec2f(elementUv.x, 1.0 - elementUv.y);
 return mix(samplePixelated(uv, lowerBlockSize), samplePixelated(uv, upperBlockSize), levelProgress);
}
`;



__webpack_require__.d(__webpack_exports__, {
}, {
  Gn: PROGRESSIVE_PIXELATE_WEBGPU_SHADER,
  _p: drawProgressivePixelate,
  bW: prepareProgressivePixelate,
  py: setupProgressivePixelate,
  sc: cleanupProgressivePixelate
});


},
4207(__unused_rspack___webpack_module__, __webpack_exports__, __webpack_require__) {
__webpack_require__.r(__webpack_exports__);
/* import */ var _index_h8garhk2_mjs__rspack_import_0 = __webpack_require__(8777);
/* import */ var _index_xjyv60z5_mjs__rspack_import_1 = __webpack_require__(3154);
/* import */ var _index_wxhvgv2s_mjs__rspack_import_4 = __webpack_require__(8197);
/* import */ var _index_4fvp93ps_mjs__rspack_import_3 = __webpack_require__(4075);
/* import */ var remotion__rspack_import_2 = __webpack_require__(3947);





// src/radial-progressive-pixelate/index.ts

var { createEffect } = remotion__rspack_import_2.Internals;
var DEFAULT_CENTER = [0.5, 0.5];
var DEFAULT_WIDTH = 1;
var DEFAULT_HEIGHT = 1;
var DEFAULT_ROTATION = 0;
var DEFAULT_START = 0;
var DEFAULT_START_BLOCK_SIZE = 1;
var DEFAULT_END_BLOCK_SIZE = 40;
var radialProgressivePixelateSchema = {
  center: {
    type: "uv-coordinate",
    min: -1,
    max: 2,
    step: 0.01,
    default: DEFAULT_CENTER,
    description: "Center",
    visual: {
      type: "ellipse",
      width: "width",
      height: "height",
      rotation: "rotation",
      innerScale: "start"
    }
  },
  width: {
    type: "number",
    min: 0,
    step: 0.01,
    default: DEFAULT_WIDTH,
    description: "Width",
    hiddenFromList: false
  },
  height: {
    type: "number",
    min: 0,
    step: 0.01,
    default: DEFAULT_HEIGHT,
    description: "Height",
    hiddenFromList: false
  },
  rotation: {
    type: "rotation-degrees",
    step: 1,
    default: DEFAULT_ROTATION,
    description: "Rotation"
  },
  start: {
    type: "number",
    min: 0,
    max: 1,
    step: 0.01,
    default: DEFAULT_START,
    description: "Start",
    hiddenFromList: false
  },
  startBlockSize: {
    type: "number",
    min: 1,
    max: 200,
    step: 1,
    default: DEFAULT_START_BLOCK_SIZE,
    description: "Start block size",
    hiddenFromList: false
  },
  endBlockSize: {
    type: "number",
    min: 1,
    max: 200,
    step: 1,
    default: DEFAULT_END_BLOCK_SIZE,
    description: "End block size",
    hiddenFromList: false
  }
};
var resolve = (params) => ({
  center: [
    ...params.center ?? DEFAULT_CENTER
  ],
  width: params.width ?? DEFAULT_WIDTH,
  height: params.height ?? DEFAULT_HEIGHT,
  rotation: params.rotation ?? DEFAULT_ROTATION,
  start: params.start ?? DEFAULT_START,
  startBlockSize: params.startBlockSize ?? DEFAULT_START_BLOCK_SIZE,
  endBlockSize: params.endBlockSize ?? DEFAULT_END_BLOCK_SIZE
});
var assertOptionalUvCoordinate = (value, name) => {
  if (value === undefined) {
    return;
  }
  if (!Array.isArray(value) || value.length !== 2 || value.some((item) => typeof item !== "number" || !Number.isFinite(item))) {
    throw new TypeError(`"${name}" must be a [number, number] tuple`);
  }
};
var validateBlockSize = (value, name) => {
  if (value < 1) {
    throw new TypeError(`"${name}" must be >= 1`);
  }
};
var validateParams = (params) => {
  (0,_index_4fvp93ps_mjs__rspack_import_3/* .assertEffectParamsObject */.db)(params, "Radial progressive pixelate");
  assertOptionalUvCoordinate(params.center, "center");
  (0,_index_wxhvgv2s_mjs__rspack_import_4/* .assertOptionalFiniteNumber */.FC)(params.width, "width");
  (0,_index_wxhvgv2s_mjs__rspack_import_4/* .assertOptionalFiniteNumber */.FC)(params.height, "height");
  (0,_index_wxhvgv2s_mjs__rspack_import_4/* .assertOptionalFiniteNumber */.FC)(params.rotation, "rotation");
  (0,_index_wxhvgv2s_mjs__rspack_import_4/* .validateNonNegative */.XP)(params.width ?? DEFAULT_WIDTH, "width");
  (0,_index_wxhvgv2s_mjs__rspack_import_4/* .validateNonNegative */.XP)(params.height ?? DEFAULT_HEIGHT, "height");
  (0,_index_wxhvgv2s_mjs__rspack_import_4/* .assertOptionalFiniteNumber */.FC)(params.start, "start");
  (0,_index_wxhvgv2s_mjs__rspack_import_4/* .validateUnitInterval */.yk)(params.start ?? DEFAULT_START, "start");
  (0,_index_wxhvgv2s_mjs__rspack_import_4/* .assertOptionalFiniteNumber */.FC)(params.startBlockSize, "startBlockSize");
  (0,_index_wxhvgv2s_mjs__rspack_import_4/* .assertOptionalFiniteNumber */.FC)(params.endBlockSize, "endBlockSize");
  validateBlockSize(params.startBlockSize ?? DEFAULT_START_BLOCK_SIZE, "startBlockSize");
  validateBlockSize(params.endBlockSize ?? DEFAULT_END_BLOCK_SIZE, "endBlockSize");
};
var radialProgressivePixelate = createEffect({
  type: "dev.remotion.effects.radialProgressivePixelate",
  label: "radialProgressivePixelate()",
  documentationLink: "https://www.remotion.dev/effects/radial-progressive-pixelate",
  calculateKey: (params) => {
    const r = resolve(params);
    return `radial-progressive-pixelate-${r.center.join(":")}-${r.width}-${r.height}-${r.rotation}-${r.start}-${r.startBlockSize}-${r.endBlockSize}`;
  },
  implementations: {
    webgpu: remotion__rspack_import_2.Internals.createEffectImplementation({
      setup: (target) => (0,_index_h8garhk2_mjs__rspack_import_0/* .setupWebGpuSinglePass */.DS)(target, "radial-progressive-pixelate"),
      apply: ({ source, width, height, params, state, gpuDevice }) => {
        if (!gpuDevice) {
          throw new Error("A WebGPU device is required for the radial-progressive-pixelate effect");
        }
        const r = resolve(params);
        (0,_index_h8garhk2_mjs__rspack_import_0/* .applyWebGpuSinglePass */.UI)({
          source,
          width,
          height,
          state,
          device: gpuDevice,
          shader: _index_xjyv60z5_mjs__rspack_import_1/* .PROGRESSIVE_PIXELATE_WEBGPU_SHADER */.Gn,
          uniformData: new Float32Array([
            width,
            height,
            1,
            r.startBlockSize,
            0,
            0,
            0,
            0,
            r.center[0],
            r.center[1],
            r.width,
            r.height,
            r.rotation,
            r.start,
            r.endBlockSize,
            0
          ])
        });
      },
      cleanup: _index_h8garhk2_mjs__rspack_import_0/* .cleanupWebGpuSinglePass */.Gl
    }),
    webgl2: remotion__rspack_import_2.Internals.createEffectImplementation({
      setup: _index_xjyv60z5_mjs__rspack_import_1/* .setupProgressivePixelate */.py,
      apply: ({
        source,
        width,
        height,
        contentRect,
        params,
        state,
        flipSourceY
      }) => {
        const r = resolve(params);
        (0,_index_xjyv60z5_mjs__rspack_import_1/* .prepareProgressivePixelate */.bW)({
          state,
          contentRect,
          source,
          width,
          height,
          flipSourceY
        });
        const { gl, uniforms } = state;
        if (uniforms.uMode)
          gl.uniform1i(uniforms.uMode, 1);
        if (uniforms.uCenter)
          gl.uniform2f(uniforms.uCenter, r.center[0], r.center[1]);
        if (uniforms.uWidth)
          gl.uniform1f(uniforms.uWidth, r.width);
        if (uniforms.uHeight)
          gl.uniform1f(uniforms.uHeight, r.height);
        if (uniforms.uRotation)
          gl.uniform1f(uniforms.uRotation, r.rotation);
        if (uniforms.uRadialStart)
          gl.uniform1f(uniforms.uRadialStart, r.start);
        if (uniforms.uStartBlockSize)
          gl.uniform1f(uniforms.uStartBlockSize, r.startBlockSize);
        if (uniforms.uEndBlockSize)
          gl.uniform1f(uniforms.uEndBlockSize, r.endBlockSize);
        (0,_index_xjyv60z5_mjs__rspack_import_1/* .drawProgressivePixelate */._p)(state);
      },
      cleanup: _index_xjyv60z5_mjs__rspack_import_1/* .cleanupProgressivePixelate */.sc
    })
  },
  schema: radialProgressivePixelateSchema,
  validateParams
});


__webpack_require__.d(__webpack_exports__, {
}, {
  radialProgressivePixelate: radialProgressivePixelate
});


},

}]);
//# sourceMappingURL=6628.bundle.js.map