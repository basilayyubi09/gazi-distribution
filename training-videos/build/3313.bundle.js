"use strict";
(self["rspackChunktraining_videos"] = self["rspackChunktraining_videos"] || []).push([[3313], {
5245(__unused_rspack___webpack_module__, __webpack_exports__, __webpack_require__) {
__webpack_require__.r(__webpack_exports__);
/* import */ var _index_h8garhk2_mjs__rspack_import_0 = __webpack_require__(8777);
/* import */ var _index_wxhvgv2s_mjs__rspack_import_3 = __webpack_require__(8197);
/* import */ var _index_4fvp93ps_mjs__rspack_import_2 = __webpack_require__(4075);
/* import */ var remotion__rspack_import_1 = __webpack_require__(3947);




// src/white-noise.ts


// src/white-noise-webgpu-shader.ts
var WHITE_NOISE_WEBGPU_SHADER = `
${_index_h8garhk2_mjs__rspack_import_0/* .WEBGPU_SINGLE_PASS_VERTEX */.fH}
@group(0) @binding(0) var source: texture_2d<f32>;
@group(0) @binding(1) var sourceSampler: sampler;
@group(0) @binding(2) var<uniform> params: Params;

struct Params { size: vec2f, amount: f32, seed: f32, }
fn random(co: vec2f) -> f32 {
  return fract(sin(dot(co, vec2f(12.9898, 78.233)) + params.seed * 37.719) * 43758.5453);
}
@fragment fn fragment(input: VertexOutput) -> @location(0) vec4f {
  let color = textureSampleLevel(source, sourceSampler, input.uv, 0);
  let noise = random(texturePixelToElementPixelBottomLeft(vec2f(input.position.x, params.size.y - input.position.y), params.size.y));
  var rgb = vec3f(0);
  if (color.a != 0.0) { rgb = color.rgb / color.a; }
  return vec4f(mix(rgb, vec3f(noise), params.amount) * color.a, color.a);
}

`;

// src/white-noise.ts
var { createEffect, createWebGL2ContextError } = remotion__rspack_import_1.Internals;
var DEFAULT_AMOUNT = 1;
var DEFAULT_SEED = 0;
var whiteNoiseSchema = {
  amount: {
    type: "number",
    min: 0,
    max: 1,
    step: 0.01,
    default: DEFAULT_AMOUNT,
    description: "Amount",
    hiddenFromList: false
  },
  seed: {
    type: "number",
    step: 1,
    default: DEFAULT_SEED,
    description: "Seed",
    hiddenFromList: false
  }
};
var resolve = (params) => ({
  amount: params.amount ?? DEFAULT_AMOUNT,
  seed: params.seed ?? DEFAULT_SEED
});
var validateWhiteNoiseParams = (params) => {
  (0,_index_4fvp93ps_mjs__rspack_import_2/* .assertEffectParamsObject */.db)(params, "White noise");
  (0,_index_wxhvgv2s_mjs__rspack_import_3/* .assertOptionalFiniteNumber */.FC)(params.amount, "amount");
  (0,_index_wxhvgv2s_mjs__rspack_import_3/* .assertOptionalFiniteNumber */.FC)(params.seed, "seed");
  (0,_index_wxhvgv2s_mjs__rspack_import_3/* .validateUnitInterval */.yk)(params.amount ?? DEFAULT_AMOUNT, "amount");
};
var VERTEX_SHADER = `#version 300 es
in vec2 aPos;
in vec2 aUv;
out vec2 vUv;

void main() {
	vUv = aUv;
	gl_Position = vec4(aPos, 0.0, 1.0);
}
`;
var FRAGMENT_SHADER = `#version 300 es
precision highp float;

in vec2 vUv;
out vec4 fragColor;

uniform vec2 uElementOrigin;
uniform sampler2D uSource;
uniform float uAmount;
uniform float uSeed;

float random(vec2 co) {
	return fract(sin(dot(co, vec2(12.9898, 78.233)) + uSeed * 37.719) * 43758.5453);
}

void main() {
	vec4 color = texture(uSource, vUv);
	float noise = random(gl_FragCoord.xy - uElementOrigin);
	vec3 unpremultiplied = color.a == 0.0 ? vec3(0.0) : color.rgb / color.a;
	vec3 mixed = mix(unpremultiplied, vec3(noise), uAmount);
	fragColor = vec4(mixed * color.a, color.a);
}
`;
var compileShader = (gl, type, source) => {
  const shader = gl.createShader(type);
  if (!shader) {
    throw new Error("Failed to create shader");
  }
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    const info = gl.getShaderInfoLog(shader) ?? "Unknown shader compile error";
    gl.deleteShader(shader);
    throw new Error(info);
  }
  return shader;
};
var createProgram = (gl, vertexSource, fragmentSource) => {
  const vertex = compileShader(gl, gl.VERTEX_SHADER, vertexSource);
  const fragment = compileShader(gl, gl.FRAGMENT_SHADER, fragmentSource);
  const program = gl.createProgram();
  if (!program) {
    throw new Error("Failed to create program");
  }
  gl.attachShader(program, vertex);
  gl.attachShader(program, fragment);
  gl.linkProgram(program);
  gl.deleteShader(vertex);
  gl.deleteShader(fragment);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    const info = gl.getProgramInfoLog(program) ?? "Unknown program link error";
    gl.deleteProgram(program);
    throw new Error(info);
  }
  return program;
};
var createWhiteNoiseState = (gl, vertexSource, fragmentSource) => {
  const program = createProgram(gl, vertexSource, fragmentSource);
  const vao = gl.createVertexArray();
  const vbo = gl.createBuffer();
  const texture = gl.createTexture();
  if (!vao || !vbo || !texture) {
    throw new Error("Failed to create WebGL resources");
  }
  gl.bindVertexArray(vao);
  gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 0, 0, 1, -1, 1, 0, -1, 1, 0, 1, 1, 1, 1, 1]), gl.STATIC_DRAW);
  const aPos = gl.getAttribLocation(program, "aPos");
  const aUv = gl.getAttribLocation(program, "aUv");
  gl.enableVertexAttribArray(aPos);
  gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 16, 0);
  gl.enableVertexAttribArray(aUv);
  gl.vertexAttribPointer(aUv, 2, gl.FLOAT, false, 16, 8);
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  return {
    gl,
    program,
    vao,
    vbo,
    texture,
    uSource: gl.getUniformLocation(program, "uSource"),
    uElementOrigin: gl.getUniformLocation(program, "uElementOrigin"),
    uAmount: gl.getUniformLocation(program, "uAmount"),
    uSeed: gl.getUniformLocation(program, "uSeed")
  };
};
var whiteNoise = createEffect({
  type: "dev.remotion.effects.whiteNoise",
  label: "whiteNoise()",
  documentationLink: "https://www.remotion.dev/effects/white-noise",
  calculateKey: (params) => {
    const resolved = resolve(params);
    return `white-noise-${resolved.amount}-${resolved.seed}`;
  },
  implementations: {
    webgpu: remotion__rspack_import_1.Internals.createEffectImplementation({
      setup: (target) => (0,_index_h8garhk2_mjs__rspack_import_0/* .setupWebGpuSinglePass */.DS)(target, "white-noise"),
      apply: ({ source, width, height, params, state, gpuDevice }) => {
        if (!gpuDevice)
          throw new Error("A WebGPU device is required for the white-noise effect");
        const r = resolve(params);
        const uniformData = new Float32Array([width, height, r.amount, r.seed]);
        (0,_index_h8garhk2_mjs__rspack_import_0/* .applyWebGpuSinglePass */.UI)({
          state,
          source,
          width,
          height,
          device: gpuDevice,
          shader: WHITE_NOISE_WEBGPU_SHADER,
          uniformData
        });
      },
      cleanup: _index_h8garhk2_mjs__rspack_import_0/* .cleanupWebGpuSinglePass */.Gl
    }),
    webgl2: remotion__rspack_import_1.Internals.createEffectImplementation({
      setup: (target) => {
        const gl = target.getContext("webgl2", {
          premultipliedAlpha: true,
          alpha: true,
          preserveDrawingBuffer: true
        });
        if (!gl) {
          throw createWebGL2ContextError("white noise effect");
        }
        gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
        return createWhiteNoiseState(gl, VERTEX_SHADER, FRAGMENT_SHADER);
      },
      apply: ({
        source,
        width,
        height,
        contentRect,
        params,
        state,
        flipSourceY
      }) => {
        const resolved = resolve(params);
        state.gl.viewport(0, 0, width, height);
        state.gl.bindFramebuffer(state.gl.FRAMEBUFFER, null);
        state.gl.activeTexture(state.gl.TEXTURE0);
        state.gl.bindTexture(state.gl.TEXTURE_2D, state.texture);
        state.gl.pixelStorei(state.gl.UNPACK_FLIP_Y_WEBGL, flipSourceY);
        state.gl.texImage2D(state.gl.TEXTURE_2D, 0, state.gl.RGBA, state.gl.RGBA, state.gl.UNSIGNED_BYTE, source);
        state.gl.useProgram(state.program);
        state.gl.uniform2f(state.uElementOrigin, contentRect.x, height - contentRect.y - contentRect.height);
        if (state.uSource) {
          state.gl.uniform1i(state.uSource, 0);
        }
        if (state.uAmount) {
          state.gl.uniform1f(state.uAmount, resolved.amount);
        }
        if (state.uSeed) {
          state.gl.uniform1f(state.uSeed, resolved.seed);
        }
        state.gl.bindVertexArray(state.vao);
        state.gl.drawArrays(state.gl.TRIANGLE_STRIP, 0, 4);
      },
      cleanup: ({ gl, program, vao, vbo, texture }) => {
        gl.deleteTexture(texture);
        gl.deleteBuffer(vbo);
        gl.deleteProgram(program);
        gl.deleteVertexArray(vao);
      }
    })
  },
  schema: whiteNoiseSchema,
  validateParams: validateWhiteNoiseParams
});


__webpack_require__.d(__webpack_exports__, {
}, {
  whiteNoise: whiteNoise
});


},

}]);
//# sourceMappingURL=3313.bundle.js.map