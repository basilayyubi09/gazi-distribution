"use strict";
(self["rspackChunktraining_videos"] = self["rspackChunktraining_videos"] || []).push([[379], {
3065(__unused_rspack___webpack_module__, __webpack_exports__, __webpack_require__) {
__webpack_require__.r(__webpack_exports__);
/* import */ var _index_h8garhk2_mjs__rspack_import_0 = __webpack_require__(8777);
/* import */ var _index_gnsce796_mjs__rspack_import_2 = __webpack_require__(8060);
/* import */ var _index_wxhvgv2s_mjs__rspack_import_4 = __webpack_require__(8197);
/* import */ var _index_4fvp93ps_mjs__rspack_import_3 = __webpack_require__(4075);
/* import */ var remotion__rspack_import_1 = __webpack_require__(3947);





// src/fisheye/index.ts


// src/fisheye/fisheye-runtime.ts


// src/fisheye/fisheye-shaders.ts
var FISHEYE_VS = `#version 300 es
layout(location = 0) in vec2 aPos;
layout(location = 1) in vec2 aUv;
out vec2 vUv;
void main() {
	vUv = aUv;
	gl_Position = vec4(aPos, 0.0, 1.0);
}
`;
var FISHEYE_FS = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 fragColor;

uniform sampler2D uSource;
uniform vec2 uCenter;
uniform float uFieldOfView;
uniform float uRadius;
uniform float uZoom;
uniform float uAspect;

void main() {
	vec2 toCenter = vUv - uCenter;
	vec2 aspectCorrected = vec2(toCenter.x * uAspect, toCenter.y);

	float dist = length(aspectCorrected);
	float r = dist / max(uRadius, 0.0001);

	if (r > 1.0 || uFieldOfView <= 0.0001) {
		fragColor = texture(uSource, vUv);
		return;
	}

	float halfFov = uFieldOfView * 0.5;
	float warped = tan(r * halfFov) / tan(halfFov);

	float scale = (dist > 0.00001) ? (warped * uRadius / dist) : 0.0;
	vec2 warpedAspect = aspectCorrected * scale;
	vec2 warpedOffset = vec2(warpedAspect.x / uAspect, warpedAspect.y);
	warpedOffset /= max(uZoom, 0.0001);

	vec2 srcUv = uCenter + warpedOffset;

	if (
		srcUv.x < 0.0 ||
		srcUv.x > 1.0 ||
		srcUv.y < 0.0 ||
		srcUv.y > 1.0
	) {
		fragColor = vec4(0.0);
		return;
	}

	fragColor = texture(uSource, srcUv);
}
`;

// src/fisheye/fisheye-runtime.ts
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
var setupFisheye = (target) => {
  const gl = target.getContext("webgl2", {
    premultipliedAlpha: true,
    alpha: true,
    preserveDrawingBuffer: true
  });
  if (!gl) {
    throw createWebGL2ContextError("fisheye effect");
  }
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
  const program = createProgram(gl, FISHEYE_VS, FISHEYE_FS);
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
      uCenter: gl.getUniformLocation(program, "uCenter"),
      uFieldOfView: gl.getUniformLocation(program, "uFieldOfView"),
      uRadius: gl.getUniformLocation(program, "uRadius"),
      uZoom: gl.getUniformLocation(program, "uZoom"),
      uAspect: gl.getUniformLocation(program, "uAspect")
    }
  };
};
var cleanupFisheye = (state) => {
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
var applyFisheye = ({
  state,
  source,
  width,
  height,
  center,
  fieldOfView,
  radius,
  zoom,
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
  if (uniforms.uCenter) {
    const shaderCenter = (0,_index_gnsce796_mjs__rspack_import_2/* .publicUvToShaderUv */.S)(center);
    gl.uniform2f(uniforms.uCenter, shaderCenter[0], shaderCenter[1]);
  }
  if (uniforms.uFieldOfView)
    gl.uniform1f(uniforms.uFieldOfView, fieldOfView);
  if (uniforms.uRadius)
    gl.uniform1f(uniforms.uRadius, radius);
  if (uniforms.uZoom)
    gl.uniform1f(uniforms.uZoom, zoom);
  if (uniforms.uAspect)
    gl.uniform1f(uniforms.uAspect, width / height);
  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_2D, textureSource);
  drawFullscreenQuad(state);
  gl.bindTexture(gl.TEXTURE_2D, null);
  gl.useProgram(null);
};

// src/fisheye/webgpu-shader.ts
var FISHEYE_WEBGPU_SHADER = `
${_index_h8garhk2_mjs__rspack_import_0/* .WEBGPU_SINGLE_PASS_VERTEX */.fH}
@group(0) @binding(0) var source: texture_2d<f32>;
@group(0) @binding(1) var sourceSampler: sampler;
@group(0) @binding(2) var<uniform> params: Params;
struct Params { centerAndLens: vec4f, zoomAndAspect: vec4f, }
@fragment fn fragment(input: VertexOutput) -> @location(0) vec4f {
  let center = params.centerAndLens.xy;
  let fieldOfView = params.centerAndLens.z;
  let radius = params.centerAndLens.w;
  let zoom = params.zoomAndAspect.x;
  let aspect = params.zoomAndAspect.y;
  let toCenter = input.uv - center;
  let corrected = vec2f(toCenter.x * aspect, toCenter.y);
  let dist = length(corrected);
  let r = dist / max(radius, 0.0001);
  if (r > 1.0 || fieldOfView <= 0.0001) {
    return textureSampleLevel(source, sourceSampler, input.uv, 0);
  }
  let halfFov = fieldOfView * 0.5;
  let warped = tan(r * halfFov) / tan(halfFov);
  var scale = 0.0;
  if (dist > 0.00001) { scale = warped * radius / dist; }
  let warpedAspect = corrected * scale;
  let offset = vec2f(warpedAspect.x / aspect, warpedAspect.y) / max(zoom, 0.0001);
  let uv = center + offset;
  if (any(uv < vec2f(0)) || any(uv > vec2f(1))) { return vec4f(0); }
  return textureSampleLevel(source, sourceSampler, uv, 0);
}
`;

// src/fisheye/index.ts
var { createEffect } = remotion__rspack_import_1.Internals;
var DEFAULT_FISHEYE_FIELD_OF_VIEW = 2.5;
var DEFAULT_FISHEYE_CENTER = [0.5, 0.5];
var DEFAULT_FISHEYE_RADIUS = 1;
var DEFAULT_FISHEYE_ZOOM = 1;
var MAX_FIELD_OF_VIEW = Math.PI;
var fisheyeSchema = {
  fieldOfView: {
    type: "number",
    min: 0,
    max: MAX_FIELD_OF_VIEW,
    step: 0.01,
    default: DEFAULT_FISHEYE_FIELD_OF_VIEW,
    description: "Field of view",
    hiddenFromList: false
  },
  center: {
    type: "uv-coordinate",
    min: 0,
    max: 1,
    step: 0.01,
    default: DEFAULT_FISHEYE_CENTER,
    description: "Center"
  },
  radius: {
    type: "number",
    min: 0.01,
    max: 3,
    step: 0.01,
    default: DEFAULT_FISHEYE_RADIUS,
    description: "Radius",
    hiddenFromList: false
  },
  zoom: {
    type: "number",
    min: 0.1,
    max: 5,
    step: 0.01,
    default: DEFAULT_FISHEYE_ZOOM,
    description: "Zoom",
    hiddenFromList: false
  }
};
var resolve = (p) => ({
  fieldOfView: p.fieldOfView ?? DEFAULT_FISHEYE_FIELD_OF_VIEW,
  center: [...p.center ?? DEFAULT_FISHEYE_CENTER],
  radius: p.radius ?? DEFAULT_FISHEYE_RADIUS,
  zoom: p.zoom ?? DEFAULT_FISHEYE_ZOOM
});
var assertOptionalUvCoordinate = (value, name) => {
  if (value === undefined) {
    return;
  }
  if (!Array.isArray(value) || value.length !== 2 || value.some((item) => typeof item !== "number" || !Number.isFinite(item))) {
    throw new TypeError(`"${name}" must be a [number, number] tuple`);
  }
};
var validatePositive = (value, name) => {
  if (value <= 0) {
    throw new TypeError(`"${name}" must be greater than 0, but got ${JSON.stringify(value)}`);
  }
};
var validateFisheyeParams = (params) => {
  (0,_index_4fvp93ps_mjs__rspack_import_3/* .assertEffectParamsObject */.db)(params, "Fisheye");
  (0,_index_wxhvgv2s_mjs__rspack_import_4/* .assertOptionalFiniteNumber */.FC)(params.fieldOfView, "fieldOfView");
  assertOptionalUvCoordinate(params.center, "center");
  (0,_index_wxhvgv2s_mjs__rspack_import_4/* .assertOptionalFiniteNumber */.FC)(params.radius, "radius");
  (0,_index_wxhvgv2s_mjs__rspack_import_4/* .assertOptionalFiniteNumber */.FC)(params.zoom, "zoom");
  const resolved = resolve(params);
  (0,_index_wxhvgv2s_mjs__rspack_import_4/* .validateNonNegative */.XP)(resolved.fieldOfView, "fieldOfView");
  if (resolved.fieldOfView > MAX_FIELD_OF_VIEW) {
    throw new TypeError(`"fieldOfView" must be <= ${MAX_FIELD_OF_VIEW}, but got ${JSON.stringify(resolved.fieldOfView)}`);
  }
  validatePositive(resolved.radius, "radius");
  validatePositive(resolved.zoom, "zoom");
};
var fisheye = createEffect({
  type: "dev.remotion.effects.fisheye",
  label: "fisheye()",
  documentationLink: "https://www.remotion.dev/effects/fisheye",
  calculateKey: (params) => {
    const r = resolve(params);
    return `fisheye-${r.fieldOfView}-${r.center.join(":")}-${r.radius}-${r.zoom}`;
  },
  implementations: {
    webgpu: remotion__rspack_import_1.Internals.createEffectImplementation({
      setup: (target) => (0,_index_h8garhk2_mjs__rspack_import_0/* .setupWebGpuSinglePass */.DS)(target, "fisheye"),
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
          throw new Error("A WebGPU device is required for the fisheye effect");
        }
        const r = resolve(params);
        const uniformData = new Float32Array([
          ...(0,_index_h8garhk2_mjs__rspack_import_0/* .elementUvToTextureUv */.x7)(r.center, contentRect, width, height),
          r.fieldOfView,
          r.radius * contentRect.height / height,
          r.zoom,
          width / height,
          0,
          0
        ]);
        (0,_index_h8garhk2_mjs__rspack_import_0/* .applyWebGpuSinglePass */.UI)({
          state,
          source,
          width,
          height,
          device: gpuDevice,
          shader: FISHEYE_WEBGPU_SHADER,
          uniformData
        });
      },
      cleanup: _index_h8garhk2_mjs__rspack_import_0/* .cleanupWebGpuSinglePass */.Gl
    }),
    webgl2: remotion__rspack_import_1.Internals.createEffectImplementation({
      setup: (target) => setupFisheye(target),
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
        applyFisheye({
          state,
          source,
          width,
          height,
          center: (0,_index_h8garhk2_mjs__rspack_import_0/* .elementUvToTextureUv */.x7)(r.center, contentRect, width, height),
          fieldOfView: r.fieldOfView,
          radius: r.radius * contentRect.height / height,
          zoom: r.zoom,
          flipSourceY
        });
      },
      cleanup: (state) => cleanupFisheye(state)
    })
  },
  schema: fisheyeSchema,
  validateParams: validateFisheyeParams
});


__webpack_require__.d(__webpack_exports__, {
}, {
  fisheye: fisheye
});


},
8060(__unused_rspack___webpack_module__, __webpack_exports__, __webpack_require__) {
// src/uv-coordinate.ts
var publicUvToShaderUv = (uv) => {
  return [uv[0], 1 - uv[1]];
};



__webpack_require__.d(__webpack_exports__, {
}, {
  S: publicUvToShaderUv
});


},

}]);
//# sourceMappingURL=379.bundle.js.map