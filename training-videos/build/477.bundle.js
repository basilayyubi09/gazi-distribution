"use strict";
(self["rspackChunktraining_videos"] = self["rspackChunktraining_videos"] || []).push([[477], {
6300(__unused_rspack___webpack_module__, __webpack_exports__, __webpack_require__) {
__webpack_require__.r(__webpack_exports__);
/* import */ var _index_zqvy14tj_mjs__rspack_import_0 = __webpack_require__(49);
/* import */ var _index_h8garhk2_mjs__rspack_import_1 = __webpack_require__(8777);
/* import */ var _index_yfkkcgdh_mjs__rspack_import_2 = __webpack_require__(8641);
/* import */ var _index_wxhvgv2s_mjs__rspack_import_4 = __webpack_require__(8197);
/* import */ var _index_4fvp93ps_mjs__rspack_import_5 = __webpack_require__(4075);
/* import */ var remotion__rspack_import_3 = __webpack_require__(3947);






// src/brightness.ts

var { createEffect } = remotion__rspack_import_3.Internals;
var brightnessSchema = {
  amount: _index_wxhvgv2s_mjs__rspack_import_4/* .brightnessAmountSchema */.J
};
var resolve = (p) => ({
  amount: p.amount ?? _index_wxhvgv2s_mjs__rspack_import_4/* .DEFAULT_BRIGHTNESS_AMOUNT */.$j
});
var validateBrightnessParams = (params) => {
  (0,_index_4fvp93ps_mjs__rspack_import_5/* .assertEffectParamsObject */.db)(params, "Brightness");
  (0,_index_wxhvgv2s_mjs__rspack_import_4/* .assertOptionalFiniteNumber */.FC)(params.amount, "amount");
  const { amount } = resolve(params);
  (0,_index_wxhvgv2s_mjs__rspack_import_4/* .validateSignedUnitInterval */.cz)(amount, "amount");
};
var brightness = createEffect({
  type: "dev.remotion.effects.brightness",
  label: "brightness()",
  documentationLink: "https://www.remotion.dev/effects/brightness",
  calculateKey: (params) => {
    const r = resolve(params);
    return `brightness-${r.amount}`;
  },
  implementations: {
    ...(0,_index_yfkkcgdh_mjs__rspack_import_2/* .createColorMatrixImplementations */.O)("brightness", (params) => {
      const { amount } = resolve(params);
      const offset = Math.round(amount * 255);
      return new Float32Array([
        1,
        0,
        0,
        offset,
        0,
        1,
        0,
        offset,
        0,
        0,
        1,
        offset,
        1,
        1,
        amount === 0 ? 1 : 0,
        0
      ]);
    }),
    "2d": remotion__rspack_import_3.Internals.createEffectImplementation({
      setup: () => null,
      apply: ({ source, target, width, height, params }) => {
        const ctx = target.getContext("2d");
        if (!ctx) {
          throw new Error("Failed to acquire 2D context for brightness effect. The canvas may have been assigned a different context type.");
        }
        const r = resolve(params);
        ctx.clearRect(0, 0, width, height);
        ctx.drawImage(source, 0, 0, width, height);
        if (r.amount === 0) {
          return;
        }
        const imageData = ctx.getImageData(0, 0, width, height);
        const delta = Math.round(r.amount * 255);
        const { data } = imageData;
        for (let i = 0;i < data.length; i += 4) {
          data[i] = (0,_index_wxhvgv2s_mjs__rspack_import_4/* .clampColorChannel */.Oj)(data[i] + delta);
          data[i + 1] = (0,_index_wxhvgv2s_mjs__rspack_import_4/* .clampColorChannel */.Oj)(data[i + 1] + delta);
          data[i + 2] = (0,_index_wxhvgv2s_mjs__rspack_import_4/* .clampColorChannel */.Oj)(data[i + 2] + delta);
        }
        ctx.putImageData(imageData, 0, 0);
      },
      cleanup: () => {
        return;
      }
    })
  },
  schema: brightnessSchema,
  validateParams: validateBrightnessParams
});


__webpack_require__.d(__webpack_exports__, {
}, {
  brightness: brightness
});


},
8641(__unused_rspack___webpack_module__, __webpack_exports__, __webpack_require__) {
/* import */ var _index_zqvy14tj_mjs__rspack_import_0 = __webpack_require__(49);
/* import */ var _index_h8garhk2_mjs__rspack_import_1 = __webpack_require__(8777);
/* import */ var remotion__rspack_import_2 = __webpack_require__(3947);



// src/color-matrix-runtime.ts

var FRAGMENT_SHADER = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 fragColor;
uniform sampler2D uSource;
uniform vec4 uRed;
uniform vec4 uGreen;
uniform vec4 uBlue;
uniform vec4 uFlags;
void main() {
	vec4 source = texture(uSource, vUv);
	if (uFlags.z > 0.0 || source.a == 0.0) { fragColor = source; return; }
	vec3 rgb = source.rgb / source.a;
	if (uFlags.x > 0.0) {
		vec3 bytes = floor(rgb * 255.0 + 0.5);
		bytes = uFlags.x == 1.0 ? bytes + uRed.w : (bytes - 128.0) * uRed.x + 128.0;
		rgb = roundEven(clamp(bytes, 0.0, 255.0)) / 255.0;
	} else {
		vec4 color = vec4(rgb, 1.0);
		rgb = clamp(vec3(dot(uRed, color), dot(uGreen, color), dot(uBlue, color)), 0.0, 1.0);
	}
	fragColor = vec4(rgb * source.a, source.a);
}
`;
var WEBGPU_SHADER = `
${_index_h8garhk2_mjs__rspack_import_1/* .WEBGPU_SINGLE_PASS_VERTEX */.fH}
struct Params {
	red: vec4f,
	green: vec4f,
	blue: vec4f,
	flags: vec4f,
}
@group(0) @binding(0) var source: texture_2d<f32>;
@group(0) @binding(1) var sourceSampler: sampler;
@group(0) @binding(2) var<uniform> params: Params;
@fragment fn fragment(input: VertexOutput) -> @location(0) vec4f {
	let sampled = textureSample(source, sourceSampler, input.uv);
	if (params.flags.z > 0.0 || sampled.a == 0.0) { return sampled; }
	var rgb = sampled.rgb / sampled.a;
	if (params.flags.x > 0.0) {
		var bytes = floor(rgb * 255.0 + vec3f(0.5));
		if (params.flags.x == 1.0) {
			bytes += vec3f(params.red.w);
		} else {
			bytes = (bytes - vec3f(128.0)) * params.red.x + vec3f(128.0);
		}
		bytes = clamp(bytes, vec3f(0.0), vec3f(255.0));
		let lower = floor(bytes);
		let fraction = bytes - lower;
		let odd = lower - floor(lower * 0.5) * 2.0 == vec3f(1.0);
		let aboveHalf = fraction > vec3f(0.5);
		let halfway = fraction == vec3f(0.5);
		rgb = (lower + select(vec3f(0.0), vec3f(1.0), aboveHalf | (halfway & odd))) / 255.0;
	} else {
		let color = vec4f(rgb, 1.0);
		rgb = clamp(vec3f(dot(params.red, color), dot(params.green, color), dot(params.blue, color)), vec3f(0.0), vec3f(1.0));
	}
	return vec4f(rgb * sampled.a, sampled.a);
}
`;
var createColorMatrixImplementations = (label, getUniformData) => ({
  webgl2: remotion__rspack_import_2.Internals.createEffectImplementation({
    setup: (target) => (0,_index_zqvy14tj_mjs__rspack_import_0/* .setupSinglePass */.zE)(target, FRAGMENT_SHADER, label, [
      "uRed",
      "uGreen",
      "uBlue",
      "uFlags"
    ]),
    apply: ({ source, width, height, params, state, flipSourceY }) => {
      (0,_index_zqvy14tj_mjs__rspack_import_0/* .prepareSinglePassSource */.yc)({
        state,
        source,
        width,
        height,
        flipSourceY
      });
      const data = getUniformData(params);
      const { gl, uniforms } = state;
      gl.uniform4fv(uniforms.uRed, data.subarray(0, 4));
      gl.uniform4fv(uniforms.uGreen, data.subarray(4, 8));
      gl.uniform4fv(uniforms.uBlue, data.subarray(8, 12));
      gl.uniform4fv(uniforms.uFlags, data.subarray(12, 16));
      (0,_index_zqvy14tj_mjs__rspack_import_0/* .drawSinglePass */.CT)(state);
    },
    cleanup: _index_zqvy14tj_mjs__rspack_import_0/* .cleanupSinglePass */.ww
  }),
  webgpu: remotion__rspack_import_2.Internals.createEffectImplementation({
    setup: (target) => (0,_index_h8garhk2_mjs__rspack_import_1/* .setupWebGpuSinglePass */.DS)(target, label),
    apply: ({ source, width, height, params, state, gpuDevice }) => {
      if (!gpuDevice) {
        throw new Error(`A WebGPU device is required for the ${label} effect`);
      }
      (0,_index_h8garhk2_mjs__rspack_import_1/* .applyWebGpuSinglePass */.UI)({
        state,
        source,
        width,
        height,
        device: gpuDevice,
        shader: WEBGPU_SHADER,
        uniformData: getUniformData(params)
      });
    },
    cleanup: _index_h8garhk2_mjs__rspack_import_1/* .cleanupWebGpuSinglePass */.Gl
  })
});



__webpack_require__.d(__webpack_exports__, {
}, {
  O: createColorMatrixImplementations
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

}]);
//# sourceMappingURL=477.bundle.js.map