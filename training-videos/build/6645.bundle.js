"use strict";
(self["rspackChunktraining_videos"] = self["rspackChunktraining_videos"] || []).push([[6645], {
9988(__unused_rspack___webpack_module__, __webpack_exports__, __webpack_require__) {
__webpack_require__.r(__webpack_exports__);
/* import */ var _index_h8garhk2_mjs__rspack_import_0 = __webpack_require__(8777);
/* import */ var _index_wxhvgv2s_mjs__rspack_import_3 = __webpack_require__(8197);
/* import */ var _index_4fvp93ps_mjs__rspack_import_2 = __webpack_require__(4075);
/* import */ var remotion__rspack_import_1 = __webpack_require__(3947);




// src/mirror/index.ts


// src/mirror/mirror-runtime.ts


// src/mirror/mirror-shaders.ts
var MIRROR_VS = `#version 300 es
layout(location = 0) in vec2 aPos;
layout(location = 1) in vec2 aUv;
out vec2 vUv;
void main() {
	vUv = aUv;
	gl_Position = vec4(aPos, 0.0, 1.0);
}
`;
var MIRROR_FS = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 fragColor;

uniform sampler2D uSource;
uniform float uPosition;
uniform int uDirection;
uniform bool uInvert;

void main() {
	vec2 srcUv = vUv;
	float coord = uDirection == 0 ? vUv.x : vUv.y;
	bool shouldMirror = uInvert ? coord < uPosition : coord > uPosition;

	if (shouldMirror) {
		float mirrored = 2.0 * uPosition - coord;
		if (uDirection == 0) {
			srcUv.x = mirrored;
		} else {
			srcUv.y = mirrored;
		}
	}

	fragColor = texture(uSource, clamp(srcUv, vec2(0.0), vec2(1.0)));
}
`;

// src/mirror/mirror-runtime.ts
var { createWebGL2ContextError } = remotion__rspack_import_1.Internals;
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
    throw new Error(`Shader compile failed: ${log ?? "(no log)"}`);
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
    throw new Error(`Program link failed: ${log ?? "(no log)"}`);
  }
  return program;
};
var createProgram = (gl, vertexSource, fragmentSource) => {
  const vs = compileShader(gl, gl.VERTEX_SHADER, vertexSource);
  const fs = compileShader(gl, gl.FRAGMENT_SHADER, fragmentSource);
  const program = linkProgram(gl, vs, fs);
  gl.deleteShader(vs);
  gl.deleteShader(fs);
  return program;
};
var createRgbaTexture = (gl) => {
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
  return texture;
};
var setupMirror = (target) => {
  const gl = target.getContext("webgl2", {
    premultipliedAlpha: true,
    alpha: true,
    preserveDrawingBuffer: true
  });
  if (!gl) {
    throw createWebGL2ContextError("mirror effect");
  }
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
  const program = createProgram(gl, MIRROR_VS, MIRROR_FS);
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
  const textureSource = createRgbaTexture(gl);
  return {
    gl,
    program,
    vao,
    vbo,
    textureSource,
    uniforms: {
      uSource: gl.getUniformLocation(program, "uSource"),
      uPosition: gl.getUniformLocation(program, "uPosition"),
      uDirection: gl.getUniformLocation(program, "uDirection"),
      uInvert: gl.getUniformLocation(program, "uInvert")
    }
  };
};
var cleanupMirror = (state) => {
  const { gl, program, vao, vbo, textureSource } = state;
  gl.deleteTexture(textureSource);
  gl.deleteBuffer(vbo);
  gl.deleteProgram(program);
  gl.deleteVertexArray(vao);
};
var drawFullscreenQuad = (state) => {
  const { gl, vao } = state;
  gl.bindVertexArray(vao);
  gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  gl.bindVertexArray(null);
};
var applyMirror = ({
  state,
  source,
  width,
  height,
  position,
  direction,
  invert,
  flipSourceY
}) => {
  const { gl, program, textureSource, uniforms } = state;
  gl.viewport(0, 0, width, height);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, flipSourceY);
  gl.bindTexture(gl.TEXTURE_2D, textureSource);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
  gl.bindTexture(gl.TEXTURE_2D, null);
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  gl.clearColor(0, 0, 0, 0);
  gl.clear(gl.COLOR_BUFFER_BIT);
  gl.useProgram(program);
  if (uniforms.uSource)
    gl.uniform1i(uniforms.uSource, 0);
  if (uniforms.uPosition)
    gl.uniform1f(uniforms.uPosition, position);
  if (uniforms.uDirection)
    gl.uniform1i(uniforms.uDirection, direction === "horizontal" ? 0 : 1);
  if (uniforms.uInvert)
    gl.uniform1i(uniforms.uInvert, invert ? 1 : 0);
  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_2D, textureSource);
  drawFullscreenQuad(state);
  gl.bindTexture(gl.TEXTURE_2D, null);
  gl.useProgram(null);
};

// src/mirror/webgpu-shader.ts
var MIRROR_WEBGPU_SHADER = `
${_index_h8garhk2_mjs__rspack_import_0/* .WEBGPU_SINGLE_PASS_VERTEX */.fH}
@group(0) @binding(0) var source: texture_2d<f32>;
@group(0) @binding(1) var sourceSampler: sampler;
@group(0) @binding(2) var<uniform> params: Params;
struct Params { values: vec4f, }
@fragment fn fragment(input: VertexOutput) -> @location(0) vec4f {
  var uv = vec2f(input.uv.x, 1.0 - input.uv.y);
  let vertical = params.values.y != 0.0;
  let coord = select(uv.x, uv.y, vertical);
  let position = params.values.x;
  let shouldMirror = select(coord > position, coord < position, params.values.z != 0.0);
  if (shouldMirror) {
    let mirrored = 2.0 * position - coord;
    if (vertical) { uv.y = mirrored; } else { uv.x = mirrored; }
  }
  return textureSampleLevel(source, sourceSampler, clamp(vec2f(uv.x, 1.0 - uv.y), vec2f(0), vec2f(1)), 0);
}
`;

// src/mirror/index.ts
var { createEffect } = remotion__rspack_import_1.Internals;
var mirrorSchema = {
  direction: {
    type: "enum",
    variants: {
      horizontal: {},
      vertical: {}
    },
    default: "horizontal",
    description: "Direction"
  },
  position: {
    type: "number",
    min: 0,
    max: 1,
    step: 0.01,
    default: 0.5,
    description: "Position",
    hiddenFromList: false
  },
  invert: {
    type: "boolean",
    default: false,
    description: "Invert"
  }
};
var resolve = (p) => ({
  direction: p.direction ?? "horizontal",
  position: p.position ?? 0.5,
  invert: p.invert ?? false
});
var mirrorPositionInTexture = (params, contentRect, width, height) => {
  return params.direction === "horizontal" ? (contentRect.x + params.position * contentRect.width) / width : 1 - (contentRect.y + (1 - params.position) * contentRect.height) / height;
};
var validateMirrorParams = (params) => {
  (0,_index_4fvp93ps_mjs__rspack_import_2/* .assertEffectParamsObject */.db)(params, "Mirror");
  (0,_index_wxhvgv2s_mjs__rspack_import_3/* .assertOptionalFiniteNumber */.FC)(params.position, "position");
  if (params.direction !== undefined && params.direction !== "horizontal" && params.direction !== "vertical") {
    throw new TypeError(`"direction" must be "horizontal" or "vertical", but got ${JSON.stringify(params.direction)}`);
  }
  if (params.invert !== undefined && typeof params.invert !== "boolean") {
    throw new TypeError(`"invert" must be a boolean, but got ${JSON.stringify(params.invert)}`);
  }
  const { position } = resolve(params);
  (0,_index_wxhvgv2s_mjs__rspack_import_3/* .validateUnitInterval */.yk)(position, "position");
};
var mirror = createEffect({
  type: "dev.remotion.effects.mirror",
  label: "mirror()",
  documentationLink: "https://www.remotion.dev/effects/mirror",
  calculateKey: (params) => {
    const r = resolve(params);
    return `mirror-${r.direction}-${r.position}-${r.invert ? 1 : 0}`;
  },
  implementations: {
    webgpu: remotion__rspack_import_1.Internals.createEffectImplementation({
      setup: (target) => (0,_index_h8garhk2_mjs__rspack_import_0/* .setupWebGpuSinglePass */.DS)(target, "mirror"),
      apply: ({
        source,
        width,
        height,
        contentRect,
        params,
        state,
        gpuDevice
      }) => {
        if (!gpuDevice) {
          throw new Error("A WebGPU device is required for the mirror effect");
        }
        const r = resolve(params);
        const uniformData = new Float32Array([
          mirrorPositionInTexture(r, contentRect, width, height),
          r.direction === "horizontal" ? 0 : 1,
          r.invert ? 1 : 0,
          0
        ]);
        (0,_index_h8garhk2_mjs__rspack_import_0/* .applyWebGpuSinglePass */.UI)({
          state,
          source,
          width,
          height,
          device: gpuDevice,
          shader: MIRROR_WEBGPU_SHADER,
          uniformData
        });
      },
      cleanup: _index_h8garhk2_mjs__rspack_import_0/* .cleanupWebGpuSinglePass */.Gl
    }),
    webgl2: remotion__rspack_import_1.Internals.createEffectImplementation({
      setup: (target) => setupMirror(target),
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
        applyMirror({
          state,
          source,
          width,
          height,
          position: mirrorPositionInTexture(r, contentRect, width, height),
          direction: r.direction,
          invert: r.invert,
          flipSourceY
        });
      },
      cleanup: (state) => cleanupMirror(state)
    })
  },
  schema: mirrorSchema,
  validateParams: validateMirrorParams
});


__webpack_require__.d(__webpack_exports__, {
}, {
  mirror: mirror
});


},

}]);
//# sourceMappingURL=6645.bundle.js.map