"use strict";
(self["rspackChunktraining_videos"] = self["rspackChunktraining_videos"] || []).push([[5702], {
2737(__unused_rspack___webpack_module__, __webpack_exports__, __webpack_require__) {
/* import */ var _index_zqvy14tj_mjs__rspack_import_0 = __webpack_require__(49);
/* import */ var _index_h8garhk2_mjs__rspack_import_1 = __webpack_require__(8777);
/* import */ var remotion__rspack_import_2 = __webpack_require__(3947);



// src/rect-transform-runtime.ts

var WEBGL_SHADER = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 fragColor;
uniform sampler2D uSource;
uniform vec2 uResolution;
uniform vec4 uRect;
void main() {
	vec2 p = vec2(gl_FragCoord.x, uResolution.y - gl_FragCoord.y);
	vec2 coverage = clamp(min(p + 0.5, uRect.xy + uRect.zw) - max(p - 0.5, uRect.xy), 0.0, 1.0);
	vec2 uv = (p - uRect.xy) / uRect.zw;
	if (any(lessThanEqual(uv, vec2(0.0))) || any(greaterThan(uv, vec2(1.0)))) { fragColor = vec4(0.0); return; }
	fragColor = texture(uSource, vec2(uv.x, 1.0 - uv.y)) * min(coverage.x, coverage.y);
}
`;
var WEBGPU_SHADER = `
${_index_h8garhk2_mjs__rspack_import_1/* .WEBGPU_SINGLE_PASS_VERTEX */.fH}
struct Params {
	resolution: vec2f,
	padding: vec2f,
	rect: vec4f,
}
@group(0) @binding(0) var source: texture_2d<f32>;
@group(0) @binding(1) var sourceSampler: sampler;
@group(0) @binding(2) var<uniform> params: Params;
@fragment fn fragment(input: VertexOutput) -> @location(0) vec4f {
	let p = input.position.xy;
	let coverage = clamp(min(p + vec2f(0.5), params.rect.xy + params.rect.zw) - max(p - vec2f(0.5), params.rect.xy), vec2f(0), vec2f(1));
	let uv = (p - params.rect.xy) / params.rect.zw;
	if (any(uv <= vec2f(0)) || any(uv > vec2f(1))) { return vec4f(0); }
	return textureSampleLevel(source, sourceSampler, uv, 0) * min(coverage.x, coverage.y);
}
`;
var createRectTransformImplementations = (label, getRect) => ({
  webgl2: remotion__rspack_import_2.Internals.createEffectImplementation({
    setup: (target) => (0,_index_zqvy14tj_mjs__rspack_import_0/* .setupSinglePass */.zE)(target, WEBGL_SHADER, label, ["uResolution", "uRect"]),
    apply: ({
      source,
      width,
      height,
      contentRect,
      params,
      state,
      flipSourceY
    }) => {
      const rect = getRect(params, width, height, contentRect);
      (0,_index_zqvy14tj_mjs__rspack_import_0/* .prepareSinglePassSource */.yc)({
        state,
        source,
        width,
        height,
        flipSourceY
      });
      state.gl.uniform2f(state.uniforms.uResolution, width, height);
      state.gl.uniform4f(state.uniforms.uRect, rect.x, rect.y, rect.width, rect.height);
      (0,_index_zqvy14tj_mjs__rspack_import_0/* .drawSinglePass */.CT)(state);
    },
    cleanup: _index_zqvy14tj_mjs__rspack_import_0/* .cleanupSinglePass */.ww
  }),
  webgpu: remotion__rspack_import_2.Internals.createEffectImplementation({
    setup: (target) => (0,_index_h8garhk2_mjs__rspack_import_1/* .setupWebGpuSinglePass */.DS)(target, label),
    apply: ({ source, width, height, contentRect, params, state, gpuDevice }) => {
      if (!gpuDevice) {
        throw new Error(`A WebGPU device is required for the ${label} effect`);
      }
      const rect = getRect(params, width, height, contentRect);
      (0,_index_h8garhk2_mjs__rspack_import_1/* .applyWebGpuSinglePass */.UI)({
        state,
        source,
        width,
        height,
        device: gpuDevice,
        shader: WEBGPU_SHADER,
        uniformData: new Float32Array([
          width,
          height,
          0,
          0,
          rect.x,
          rect.y,
          rect.width,
          rect.height
        ])
      });
    },
    cleanup: _index_h8garhk2_mjs__rspack_import_1/* .cleanupWebGpuSinglePass */.Gl
  })
});



__webpack_require__.d(__webpack_exports__, {
}, {
  y: createRectTransformImplementations
});


},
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
1685(__unused_rspack___webpack_module__, __webpack_exports__, __webpack_require__) {
__webpack_require__.r(__webpack_exports__);
/* import */ var _index_zqvy14tj_mjs__rspack_import_0 = __webpack_require__(49);
/* import */ var _index_h8garhk2_mjs__rspack_import_1 = __webpack_require__(8777);
/* import */ var _index_vhyajh3z_mjs__rspack_import_2 = __webpack_require__(2737);
/* import */ var _index_wxhvgv2s_mjs__rspack_import_5 = __webpack_require__(8197);
/* import */ var _index_4fvp93ps_mjs__rspack_import_4 = __webpack_require__(4075);
/* import */ var remotion__rspack_import_3 = __webpack_require__(3947);






// src/translate/index.ts

var { createEffect } = remotion__rspack_import_3.Internals;
var xyTranslateSchema = {
  x: {
    type: "number",
    step: 1,
    default: 0,
    description: "X",
    hiddenFromList: false
  },
  y: {
    type: "number",
    step: 1,
    default: 0,
    description: "Y",
    hiddenFromList: false
  }
};
var uvTranslateSchema = {
  u: {
    type: "number",
    step: 0.01,
    default: 0,
    description: "U",
    hiddenFromList: false
  },
  v: {
    type: "number",
    step: 0.01,
    default: 0,
    description: "V",
    hiddenFromList: false
  }
};
var resolveXyTranslate = (params) => ({
  x: params.x ?? 0,
  y: params.y ?? 0
});
var resolveUvTranslate = (params) => ({
  u: params.u ?? 0,
  v: params.v ?? 0
});
var validateXyTranslateParams = (params) => {
  (0,_index_4fvp93ps_mjs__rspack_import_4/* .assertEffectParamsObject */.db)(params, "xyTranslate");
  (0,_index_wxhvgv2s_mjs__rspack_import_5/* .assertOptionalFiniteNumber */.FC)(params.x, "x");
  (0,_index_wxhvgv2s_mjs__rspack_import_5/* .assertOptionalFiniteNumber */.FC)(params.y, "y");
};
var validateUvTranslateParams = (params) => {
  (0,_index_4fvp93ps_mjs__rspack_import_4/* .assertEffectParamsObject */.db)(params, "uvTranslate");
  (0,_index_wxhvgv2s_mjs__rspack_import_5/* .assertOptionalFiniteNumber */.FC)(params.u, "u");
  (0,_index_wxhvgv2s_mjs__rspack_import_5/* .assertOptionalFiniteNumber */.FC)(params.v, "v");
};
var applyTranslate = ({
  source,
  target,
  width,
  height,
  x,
  y
}) => {
  const ctx = target.getContext("2d");
  if (!ctx) {
    throw new Error("Failed to acquire 2D context for translate effect. The canvas may have been assigned a different context type.");
  }
  ctx.clearRect(0, 0, width, height);
  ctx.drawImage(source, x, y, width, height);
};
var xyTranslate = createEffect({
  type: "dev.remotion.effects.xyTranslate",
  label: "xyTranslate()",
  documentationLink: "https://www.remotion.dev/effects/xy-translate",
  calculateKey: (params) => {
    const r = resolveXyTranslate(params);
    return `xy-translate-${r.x}-${r.y}`;
  },
  implementations: {
    ...(0,_index_vhyajh3z_mjs__rspack_import_2/* .createRectTransformImplementations */.y)("xyTranslate", (params, width, height) => {
      const r = resolveXyTranslate(params);
      return { x: r.x, y: r.y, width, height };
    }),
    "2d": remotion__rspack_import_3.Internals.createEffectImplementation({
      setup: () => null,
      apply: ({ source, target, width, height, params }) => {
        const r = resolveXyTranslate(params);
        applyTranslate({
          source,
          target,
          width,
          height,
          x: r.x,
          y: r.y
        });
      },
      cleanup: () => {
        return;
      }
    })
  },
  schema: xyTranslateSchema,
  validateParams: validateXyTranslateParams
});
var uvTranslate = createEffect({
  type: "dev.remotion.effects.uvTranslate",
  label: "uvTranslate()",
  documentationLink: "https://www.remotion.dev/effects/uv-translate",
  calculateKey: (params) => {
    const r = resolveUvTranslate(params);
    return `uv-translate-${r.u}-${r.v}`;
  },
  implementations: {
    ...(0,_index_vhyajh3z_mjs__rspack_import_2/* .createRectTransformImplementations */.y)("uvTranslate", (params, width, height, contentRect) => {
      const r = resolveUvTranslate(params);
      return {
        x: r.u * contentRect.width,
        y: r.v * contentRect.height,
        width,
        height
      };
    }),
    "2d": remotion__rspack_import_3.Internals.createEffectImplementation({
      setup: () => null,
      apply: ({ source, target, width, height, contentRect, params }) => {
        const r = resolveUvTranslate(params);
        applyTranslate({
          source,
          target,
          width,
          height,
          x: r.u * contentRect.width,
          y: r.v * contentRect.height
        });
      },
      cleanup: () => {
        return;
      }
    })
  },
  schema: uvTranslateSchema,
  validateParams: validateUvTranslateParams
});


__webpack_require__.d(__webpack_exports__, {
}, {
  uvTranslate: uvTranslate,
  xyTranslate: xyTranslate
});


},

}]);
//# sourceMappingURL=5702.bundle.js.map