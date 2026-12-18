"use strict";
(self["rspackChunktraining_videos"] = self["rspackChunktraining_videos"] || []).push([[3996], {
22(__unused_rspack___webpack_module__, __webpack_exports__, __webpack_require__) {
// src/color-correction-shader-utils.ts
var COLOR_SPACE_GLSL = `
vec3 srgbToLinear(vec3 color) {
	vec3 lower = color / 12.92;
	vec3 upper = pow((color + 0.055) / 1.055, vec3(2.4));
	return mix(lower, upper, step(vec3(0.04045), color));
}

vec3 linearToSrgb(vec3 color) {
	vec3 nonNegative = max(color, vec3(0.0));
	vec3 lower = nonNegative * 12.92;
	vec3 upper = 1.055 * pow(nonNegative, vec3(1.0 / 2.4)) - 0.055;
	return mix(lower, upper, step(vec3(0.0031308), nonNegative));
}
`;
var WHITE_BALANCE_GLSL = `
vec3 applyWhiteBalanceLinear(vec3 linear, float temperature, float tint) {
	vec3 temperatureOffset = vec3(0.3, 0.0, -0.3) * temperature;
	vec3 tintOffset = vec3(0.15, -0.3, 0.15) * tint;
	vec3 gains = exp2(temperatureOffset + tintOffset);
	float luminanceGain = dot(gains, vec3(0.2126, 0.7152, 0.0722));
	return linear * gains / luminanceGain;
}
`;
var SHADOWS_HIGHLIGHTS_GLSL = `
float getShadowsHighlightsStops(
	vec3 color,
	float shadows,
	float highlights
) {
	float luminance = dot(color, vec3(0.2126, 0.7152, 0.0722));
	float shadowWeight = 1.0 - smoothstep(0.0, 0.6, luminance);
	float highlightWeight = smoothstep(0.4, 1.0, luminance);
	shadowWeight *= shadowWeight;
	highlightWeight *= highlightWeight;
	return shadows * shadowWeight + highlights * highlightWeight;
}
`;
var VIBRANCE_GLSL = `
vec3 applyVibrance(vec3 color, float amount) {
	float maximum = max(max(color.r, color.g), color.b);
	float minimum = min(min(color.r, color.g), color.b);
	float lightness = (maximum + minimum) * 0.5;
	float chroma = maximum - minimum;
	float saturationDenominator = 1.0 - abs(2.0 * lightness - 1.0);
	float saturation = saturationDenominator <= 0.0
		? 0.0
		: chroma / saturationDenominator;

	if (saturation <= 0.000001) {
		return color;
	}

	float targetSaturation = amount >= 0.0
		? saturation + amount * (1.0 - saturation)
		: saturation * (1.0 + amount);
	return clamp(
		vec3(lightness) +
			(color - vec3(lightness)) * (targetSaturation / saturation),
		0.0,
		1.0
	);
}
`;

// src/color-correction-webgpu-shader-utils.ts
var COLOR_SPACE_WGSL = `
fn srgbToLinear(color: vec3f) -> vec3f {
	let lower = color / 12.92;
	let upper = pow((color + 0.055) / 1.055, vec3f(2.4));
	return mix(lower, upper, step(vec3f(0.04045), color));
}

fn linearToSrgb(color: vec3f) -> vec3f {
	let nonNegative = max(color, vec3f(0.0));
	let lower = nonNegative * 12.92;
	let upper = 1.055 * pow(nonNegative, vec3f(1.0 / 2.4)) - 0.055;
	return mix(lower, upper, step(vec3f(0.0031308), nonNegative));
}
`;
var WHITE_BALANCE_WGSL = `
fn applyWhiteBalanceLinear(linear: vec3f, temperature: f32, tint: f32) -> vec3f {
	let temperatureOffset = vec3f(0.3, 0.0, -0.3) * temperature;
	let tintOffset = vec3f(0.15, -0.3, 0.15) * tint;
	let gains = exp2(temperatureOffset + tintOffset);
	let luminanceGain = dot(gains, vec3f(0.2126, 0.7152, 0.0722));
	return linear * gains / luminanceGain;
}
`;
var SHADOWS_HIGHLIGHTS_WGSL = `
fn getShadowsHighlightsStops(color: vec3f, shadows: f32, highlights: f32) -> f32 {
	let luminance = dot(color, vec3f(0.2126, 0.7152, 0.0722));
	let shadowWeight = 1.0 - smoothstep(0.0, 0.6, luminance);
	let highlightWeight = smoothstep(0.4, 1.0, luminance);
	return shadows * shadowWeight * shadowWeight + highlights * highlightWeight * highlightWeight;
}
`;
var VIBRANCE_WGSL = `
fn applyVibrance(color: vec3f, amount: f32) -> vec3f {
	let maximum = max(max(color.r, color.g), color.b);
	let minimum = min(min(color.r, color.g), color.b);
	let lightness = (maximum + minimum) * 0.5;
	let chroma = maximum - minimum;
	let saturationDenominator = 1.0 - abs(2.0 * lightness - 1.0);
	var saturation = 0.0;
	if (saturationDenominator > 0.0) {
		saturation = chroma / saturationDenominator;
	}
	if (saturation <= 0.000001) {
		return color;
	}
	var targetSaturation = saturation * (1.0 + amount);
	if (amount >= 0.0) {
		targetSaturation = saturation + amount * (1.0 - saturation);
	}
	return clamp(vec3f(lightness) + (color - vec3f(lightness)) * (targetSaturation / saturation), vec3f(0.0), vec3f(1.0));
}
`;



__webpack_require__.d(__webpack_exports__, {
}, {
  PN: VIBRANCE_WGSL,
  ZZ: SHADOWS_HIGHLIGHTS_GLSL,
  Zt: WHITE_BALANCE_WGSL,
  cF: VIBRANCE_GLSL,
  eT: SHADOWS_HIGHLIGHTS_WGSL,
  h3: COLOR_SPACE_WGSL,
  kK: WHITE_BALANCE_GLSL,
  q9: COLOR_SPACE_GLSL
});


},
7463(__unused_rspack___webpack_module__, __webpack_exports__, __webpack_require__) {
__webpack_require__.r(__webpack_exports__);
/* import */ var _index_h8garhk2_mjs__rspack_import_0 = __webpack_require__(8777);
/* import */ var _index_6jkps947_mjs__rspack_import_4 = __webpack_require__(22);
/* import */ var _index_wxhvgv2s_mjs__rspack_import_3 = __webpack_require__(8197);
/* import */ var _index_4fvp93ps_mjs__rspack_import_2 = __webpack_require__(4075);
/* import */ var remotion__rspack_import_1 = __webpack_require__(3947);





// src/white-balance.ts

var { createEffect, createWebGL2ContextError } = remotion__rspack_import_1.Internals;
var DEFAULT_TEMPERATURE = 0;
var DEFAULT_TINT = 0;
var whiteBalanceSchema = {
  temperature: {
    type: "number",
    min: -1,
    max: 1,
    step: 0.01,
    default: DEFAULT_TEMPERATURE,
    description: "Temperature",
    hiddenFromList: false
  },
  tint: {
    type: "number",
    min: -1,
    max: 1,
    step: 0.01,
    default: DEFAULT_TINT,
    description: "Tint",
    hiddenFromList: false
  }
};
var resolve = (params) => ({
  temperature: params.temperature ?? DEFAULT_TEMPERATURE,
  tint: params.tint ?? DEFAULT_TINT
});
var validateWhiteBalanceParams = (params) => {
  (0,_index_4fvp93ps_mjs__rspack_import_2/* .assertEffectParamsObject */.db)(params, "White balance");
  (0,_index_wxhvgv2s_mjs__rspack_import_3/* .assertOptionalFiniteNumber */.FC)(params.temperature, "temperature");
  (0,_index_wxhvgv2s_mjs__rspack_import_3/* .assertOptionalFiniteNumber */.FC)(params.tint, "tint");
  const { temperature, tint } = resolve(params);
  (0,_index_wxhvgv2s_mjs__rspack_import_3/* .validateSignedUnitInterval */.cz)(temperature, "temperature");
  (0,_index_wxhvgv2s_mjs__rspack_import_3/* .validateSignedUnitInterval */.cz)(tint, "tint");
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

uniform sampler2D uSource;
uniform float uTemperature;
uniform float uTint;

${_index_6jkps947_mjs__rspack_import_4/* .COLOR_SPACE_GLSL */.q9}
${_index_6jkps947_mjs__rspack_import_4/* .WHITE_BALANCE_GLSL */.kK}

void main() {
	vec4 sourceColor = texture(uSource, vUv);
	float alpha = sourceColor.a;

	if (alpha <= 0.0) {
		fragColor = vec4(0.0);
		return;
	}

	vec3 unpremultiplied = sourceColor.rgb / alpha;
	vec3 linear = srgbToLinear(unpremultiplied);
	vec3 balanced = applyWhiteBalanceLinear(linear, uTemperature, uTint);
	vec3 corrected = linearToSrgb(balanced);

	fragColor = vec4(corrected * alpha, alpha);
}
`;
var WEBGPU_SHADER = `
${_index_h8garhk2_mjs__rspack_import_0/* .WEBGPU_SINGLE_PASS_VERTEX */.fH}
struct Params {
	temperature: f32,
	tint: f32,
	padding0: f32,
	padding1: f32,
}
@group(0) @binding(0) var source: texture_2d<f32>;
@group(0) @binding(1) var sourceSampler: sampler;
@group(0) @binding(2) var<uniform> params: Params;
${_index_6jkps947_mjs__rspack_import_4/* .COLOR_SPACE_WGSL */.h3}
${_index_6jkps947_mjs__rspack_import_4/* .WHITE_BALANCE_WGSL */.Zt}

@fragment fn fragment(input: VertexOutput) -> @location(0) vec4f {
	let sourceColor = textureSampleLevel(source, sourceSampler, input.uv, 0.0);
	let alpha = sourceColor.a;
	if (alpha <= 0.0) {
		return vec4f(0.0);
	}
	let linear = srgbToLinear(sourceColor.rgb / alpha);
	let balanced = applyWhiteBalanceLinear(linear, params.temperature, params.tint);
	let corrected = linearToSrgb(balanced);
	return vec4f(corrected * alpha, alpha);
}
`;
var compileShader = (gl, type, source) => {
  const shader = gl.createShader(type);
  if (!shader) {
    throw new Error("Failed to create white balance shader");
  }
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    const log = gl.getShaderInfoLog(shader);
    gl.deleteShader(shader);
    throw new Error(`White balance shader compile failed: ${log ?? "(no log)"}`);
  }
  return shader;
};
var createProgram = (gl) => {
  const vertexShader = compileShader(gl, gl.VERTEX_SHADER, VERTEX_SHADER);
  const fragmentShader = compileShader(gl, gl.FRAGMENT_SHADER, FRAGMENT_SHADER);
  const program = gl.createProgram();
  if (!program) {
    throw new Error("Failed to create white balance shader program");
  }
  gl.attachShader(program, vertexShader);
  gl.attachShader(program, fragmentShader);
  gl.linkProgram(program);
  gl.deleteShader(vertexShader);
  gl.deleteShader(fragmentShader);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    const log = gl.getProgramInfoLog(program);
    gl.deleteProgram(program);
    throw new Error(`White balance shader link failed: ${log ?? "(no log)"}`);
  }
  return program;
};
var createTexture = (gl) => {
  const texture = gl.createTexture();
  if (!texture) {
    throw new Error("Failed to create white balance texture");
  }
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.bindTexture(gl.TEXTURE_2D, null);
  return texture;
};
var setupWhiteBalance = (target) => {
  const gl = target.getContext("webgl2", {
    premultipliedAlpha: true,
    alpha: true,
    preserveDrawingBuffer: true
  });
  if (!gl) {
    throw createWebGL2ContextError("white balance effect");
  }
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
  const program = createProgram(gl);
  const vao = gl.createVertexArray();
  if (!vao) {
    throw new Error("Failed to create white balance vertex array");
  }
  const vbo = gl.createBuffer();
  if (!vbo) {
    throw new Error("Failed to create white balance vertex buffer");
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
  gl.bindVertexArray(null);
  return {
    gl,
    program,
    vao,
    vbo,
    textureSource: createTexture(gl),
    uniforms: {
      uSource: gl.getUniformLocation(program, "uSource"),
      uTemperature: gl.getUniformLocation(program, "uTemperature"),
      uTint: gl.getUniformLocation(program, "uTint")
    }
  };
};
var whiteBalance = createEffect({
  type: "remotion/white-balance",
  label: "whiteBalance()",
  documentationLink: "https://www.remotion.dev/effects/white-balance",
  calculateKey: (params) => {
    const { temperature, tint } = resolve(params);
    return `white-balance-${temperature}-${tint}`;
  },
  implementations: {
    webgpu: remotion__rspack_import_1.Internals.createEffectImplementation({
      setup: (target) => (0,_index_h8garhk2_mjs__rspack_import_0/* .setupWebGpuSinglePass */.DS)(target, "white balance"),
      apply: ({ source, width, height, params, state, gpuDevice }) => {
        if (!gpuDevice) {
          throw new Error("A WebGPU device is required for the white balance effect");
        }
        const r = resolve(params);
        (0,_index_h8garhk2_mjs__rspack_import_0/* .applyWebGpuSinglePass */.UI)({
          state,
          source,
          width,
          height,
          device: gpuDevice,
          shader: WEBGPU_SHADER,
          uniformData: new Float32Array([r.temperature, r.tint, 0, 0])
        });
      },
      cleanup: _index_h8garhk2_mjs__rspack_import_0/* .cleanupWebGpuSinglePass */.Gl
    }),
    webgl2: remotion__rspack_import_1.Internals.createEffectImplementation({
      setup: setupWhiteBalance,
      apply: ({ source, width, height, params, state, flipSourceY }) => {
        const { temperature, tint } = resolve(params);
        const { gl, program, textureSource, uniforms, vao } = state;
        gl.viewport(0, 0, width, height);
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        gl.clearColor(0, 0, 0, 0);
        gl.clear(gl.COLOR_BUFFER_BIT);
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, textureSource);
        gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, flipSourceY);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
        gl.useProgram(program);
        if (uniforms.uSource)
          gl.uniform1i(uniforms.uSource, 0);
        if (uniforms.uTemperature) {
          gl.uniform1f(uniforms.uTemperature, temperature);
        }
        if (uniforms.uTint)
          gl.uniform1f(uniforms.uTint, tint);
        gl.bindVertexArray(vao);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
        gl.bindVertexArray(null);
        gl.bindTexture(gl.TEXTURE_2D, null);
        gl.useProgram(null);
      },
      cleanup: ({ gl, program, vao, vbo, textureSource }) => {
        gl.deleteTexture(textureSource);
        gl.deleteBuffer(vbo);
        gl.deleteProgram(program);
        gl.deleteVertexArray(vao);
      }
    })
  },
  schema: whiteBalanceSchema,
  validateParams: validateWhiteBalanceParams
});


__webpack_require__.d(__webpack_exports__, {
}, {
  whiteBalance: whiteBalance
});


},

}]);
//# sourceMappingURL=3996.bundle.js.map