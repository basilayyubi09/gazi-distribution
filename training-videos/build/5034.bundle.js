"use strict";
(self["rspackChunktraining_videos"] = self["rspackChunktraining_videos"] || []).push([[5034], {
4743(__unused_rspack___webpack_module__, __webpack_exports__, __webpack_require__) {
/* import */ var _index_p12tm3v4_mjs__rspack_import_0 = __webpack_require__(6865);


// src/gaussian-blur-webgpu-shader.ts
var GAUSSIAN_BLUR_WEBGPU_SHADER = `
${_index_p12tm3v4_mjs__rspack_import_0/* .WEBGPU_MULTIPASS_BINDINGS */.NK}
struct Params { resolution: vec2f, direction: vec2f, values: vec4f, startEnd: vec4f, radial: vec4f, }
fn radiusAt(uv: vec2f) -> f32 {
 let mode = params.values.y;
 if (mode == 0.0) {return params.values.x;}
 if (mode == 1.0) {
  let gradient = params.startEnd.zw - params.startEnd.xy;
  let lengthSq = dot(gradient, gradient);
  if (lengthSq <= 0.0000001) {return max(0.0, params.values.z);}
  let progress = clamp(dot(uv - params.startEnd.xy, gradient) / lengthSq, 0.0, 1.0);
  return max(0.0, mix(params.values.z, params.values.w, progress));
 }
 let radii = params.startEnd.zw * effectGeometry.contentRect.zw * 0.5;
 if (radii.x <= 0.0000001 || radii.y <= 0.0000001) {return max(0.0, params.values.z);}
 let delta = (uv - params.startEnd.xy) * effectGeometry.contentRect.zw;
 let angle = radians(params.radial.x);
 let c = cos(angle); let s = sin(angle);
 let local = vec2f(c * delta.x + s * delta.y, -s * delta.x + c * delta.y);
 let ellipseProgress = clamp(length(local / radii), 0.0, 1.0);
 let distance = 1.0 - params.radial.y;
 var progress = step(params.radial.y, ellipseProgress);
 if (abs(distance) > 0.0000001) {progress = clamp((ellipseProgress - params.radial.y) / distance, 0.0, 1.0);}
 return max(0.0, mix(params.values.z, params.values.w, progress));
}
@fragment fn fragment(input: VertexOutput) -> @location(0) vec4f {
 let radius = radiusAt(textureUvToElementUv(input.uv, params.resolution));
 if (radius <= 0.0) {return textureSampleLevel(source, sourceSampler, input.uv, 0);}
 let halfKernel = i32(clamp(ceil(radius / 2.0), 4.0, 32.0));
 let stride = radius / f32(halfKernel);
 let sigma = select(max(radius / 3.0, 0.0001), radius / 3.0, params.values.y == 0.0);
 let twoSigmaSq = 2.0 * sigma * sigma;
 var sum = vec4f(0); var weightSum = 0.0;
 for (var i = -32; i <= 32; i++) {
  if (abs(i) > halfKernel) {continue;}
  let offset = f32(i) * stride;
  let weight = exp(-(offset * offset) / twoSigmaSq);
  let uv = input.uv + params.direction / params.resolution * offset;
  sum += textureSampleLevel(source, sourceSampler, uv, 0) * weight;
  weightSum += weight;
 }
 return sum / weightSum;
}
`;



__webpack_require__.d(__webpack_exports__, {
}, {
  j: GAUSSIAN_BLUR_WEBGPU_SHADER
});


},
6654(__unused_rspack___webpack_module__, __webpack_exports__, __webpack_require__) {
/* import */ var _index_evy8hyah_mjs__rspack_import_0 = __webpack_require__(9028);


// src/blur/blur-shaders.ts
var BLUR_VS = `#version 300 es
layout(location = 0) in vec2 aPos;
layout(location = 1) in vec2 aUv;
out vec2 vUv;
void main() {
	vUv = aUv;
	gl_Position = vec4(aPos, 0.0, 1.0);
}
`;
var BLUR_FS_HORIZONTAL = (0,_index_evy8hyah_mjs__rspack_import_0/* .buildGaussianBlurFs */.c)("horizontal");
var BLUR_FS_VERTICAL = (0,_index_evy8hyah_mjs__rspack_import_0/* .buildGaussianBlurFs */.c)("vertical");



__webpack_require__.d(__webpack_exports__, {
}, {
  F7: BLUR_FS_HORIZONTAL,
  FG: BLUR_FS_VERTICAL,
  WV: BLUR_VS
});


},
9028(__unused_rspack___webpack_module__, __webpack_exports__, __webpack_require__) {
// src/gaussian-blur-shader.ts
var buildGaussianBlurFs = (direction) => {
  const dirVec = direction === "horizontal" ? "vec2(1.0, 0.0)" : "vec2(0.0, 1.0)";
  return `#version 300 es
precision highp float;

in vec2 vUv;
out vec4 fragColor;

uniform sampler2D uSource;
uniform float uRadius;
uniform vec2 uTexelSize;

const int MIN_KERNEL_HALF = 4;
const int MAX_KERNEL_HALF = 32;
const float TARGET_SAMPLE_DISTANCE_PX = 2.0;
const vec2 DIRECTION = ${dirVec};

void main() {
	if (uRadius <= 0.0) {
		fragColor = texture(uSource, vUv);
		return;
	}

	int kernelHalf = int(
		min(
			float(MAX_KERNEL_HALF),
			max(float(MIN_KERNEL_HALF), ceil(uRadius / TARGET_SAMPLE_DISTANCE_PX))
		)
	);
	float pixelStride = uRadius / float(kernelHalf);
	float sigma = uRadius / 3.0;
	float twoSigmaSq = 2.0 * sigma * sigma;

	vec4 sum = vec4(0.0);
	float weightSum = 0.0;

	for (int i = -MAX_KERNEL_HALF; i <= MAX_KERNEL_HALF; ++i) {
		if (abs(i) > kernelHalf) {
			continue;
		}

		float offsetPx = float(i) * pixelStride;
		float w = exp(-(offsetPx * offsetPx) / twoSigmaSq);
		vec2 uv = vUv + DIRECTION * uTexelSize * offsetPx;
		sum += texture(uSource, uv) * w;
		weightSum += w;
	}

	fragColor = sum / weightSum;
}
`;
};



__webpack_require__.d(__webpack_exports__, {
}, {
  c: buildGaussianBlurFs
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
6865(__unused_rspack___webpack_module__, __webpack_exports__, __webpack_require__) {
/* import */ var _index_h8garhk2_mjs__rspack_import_0 = __webpack_require__(8777);
/* import */ var remotion__rspack_import_1 = __webpack_require__(3947);


// src/webgpu-multipass-runtime.ts

var WEBGPU_MULTIPASS_BINDINGS = `
${_index_h8garhk2_mjs__rspack_import_0/* .WEBGPU_SINGLE_PASS_VERTEX */.fH}
@group(0) @binding(0) var source: texture_2d<f32>;
@group(0) @binding(1) var sourceSampler: sampler;
@group(0) @binding(2) var<uniform> params: Params;
@group(0) @binding(3) var secondary: texture_2d<f32>;
`;
var setupWebGpuMultipass = (target, label) => {
  const context = target.getContext("webgpu");
  if (!context)
    throw new Error(`WebGPU is not available for the ${label} effect`);
  return { context, label, resources: null };
};
var cleanupWebGpuMultipass = (state) => {
  state.resources?.source?.texture.destroy();
  state.resources?.geometry.buffer.destroy();
  state.resources?.auxiliary?.texture.destroy();
  state.resources?.textures.forEach((texture) => texture.destroy());
  state.resources?.passes.forEach((pass) => pass.uniforms.destroy());
  state.resources = null;
  state.context.unconfigure();
};
var applyWebGpuMultipass = ({
  state,
  source,
  width,
  height,
  device,
  passes,
  auxiliarySource
}) => {
  if (state.resources && state.resources.device !== device)
    cleanupWebGpuMultipass(state);
  if (!state.resources) {
    const format = navigator.gpu.getPreferredCanvasFormat();
    state.context.configure({ device, format, alphaMode: "premultiplied" });
    const shared = (0,_index_h8garhk2_mjs__rspack_import_0/* .getSharedWebGpuResources */.JR)({
      device,
      key: "multipass-layout",
      create: () => {
        const layout = device.createBindGroupLayout({
          entries: [
            { binding: 0, visibility: GPUShaderStage.FRAGMENT, texture: {} },
            { binding: 1, visibility: GPUShaderStage.FRAGMENT, sampler: {} },
            {
              binding: 2,
              visibility: GPUShaderStage.FRAGMENT,
              buffer: { type: "uniform" }
            },
            { binding: 3, visibility: GPUShaderStage.FRAGMENT, texture: {} },
            {
              binding: 4,
              visibility: GPUShaderStage.FRAGMENT,
              buffer: { type: "uniform" }
            }
          ]
        });
        const sampler = device.createSampler({
          magFilter: "linear",
          minFilter: "linear"
        });
        return { layout, sampler };
      }
    });
    state.resources = {
      device,
      format,
      layout: shared.layout,
      geometry: (0,_index_h8garhk2_mjs__rspack_import_0/* .createEffectGeometryBuffer */.c4)(device),
      sampler: shared.sampler,
      passes: [],
      textures: [],
      source: null,
      auxiliary: null,
      width,
      height
    };
  }
  const r = state.resources;
  const contentRect = remotion__rspack_import_1.Internals.getEffectChainLink(state.context.canvas)?.contentRect ?? null;
  (0,_index_h8garhk2_mjs__rspack_import_0/* .writeEffectGeometry */.VM)(device, r.geometry, contentRect, width, height);
  const sourceWidth = "displayWidth" in source ? source.displayWidth : ("videoWidth" in source) ? source.videoWidth : ("naturalWidth" in source) ? source.naturalWidth : typeof source.width === "number" ? source.width : source.width.baseVal.value;
  const sourceHeight = "displayHeight" in source ? source.displayHeight : ("videoHeight" in source) ? source.videoHeight : ("naturalHeight" in source) ? source.naturalHeight : typeof source.height === "number" ? source.height : source.height.baseVal.value;
  if (r.source && (r.source.width !== sourceWidth || r.source.height !== sourceHeight)) {
    r.source.texture.destroy();
    r.source = null;
  }
  if (!r.source) {
    r.source = {
      width: sourceWidth,
      height: sourceHeight,
      texture: device.createTexture({
        size: [sourceWidth, sourceHeight],
        format: "rgba8unorm",
        usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST | GPUTextureUsage.RENDER_ATTACHMENT
      })
    };
  }
  device.queue.copyExternalImageToTexture({ source }, { texture: r.source.texture, premultipliedAlpha: true }, [sourceWidth, sourceHeight]);
  if (r.auxiliary && (!auxiliarySource || r.auxiliary.width !== auxiliarySource.width || r.auxiliary.height !== auxiliarySource.height)) {
    r.auxiliary.texture.destroy();
    r.auxiliary = null;
  }
  if (auxiliarySource) {
    if (!r.auxiliary)
      r.auxiliary = {
        width: auxiliarySource.width,
        height: auxiliarySource.height,
        texture: device.createTexture({
          size: [auxiliarySource.width, auxiliarySource.height],
          format: "rgba8unorm",
          usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST | GPUTextureUsage.RENDER_ATTACHMENT
        })
      };
    device.queue.copyExternalImageToTexture({ source: auxiliarySource }, { texture: r.auxiliary.texture, premultipliedAlpha: true }, [auxiliarySource.width, auxiliarySource.height]);
  }
  if (r.width !== width || r.height !== height) {
    r.textures.forEach((texture) => texture.destroy());
    r.textures.length = 0;
    r.width = width;
    r.height = height;
  }
  const lastReaders = passes.map((_, index) => index);
  for (let index = 0;index < passes.length; index++) {
    for (const input of [passes[index].source, passes[index].secondary]) {
      if (input >= 0)
        lastReaders[input] = index;
    }
  }
  const outputSlots = [];
  const freeAfter = [];
  for (let index = 0;index < passes.length - 1; index++) {
    let slot = freeAfter.findIndex((lastReader) => lastReader < index);
    if (slot === -1)
      slot = freeAfter.length;
    freeAfter[slot] = lastReaders[index];
    outputSlots.push(slot);
  }
  while (r.textures.length < freeAfter.length) {
    r.textures.push(device.createTexture({
      size: [width, height],
      format: "rgba8unorm",
      usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.RENDER_ATTACHMENT
    }));
  }
  while (r.textures.length > freeAfter.length)
    r.textures.pop()?.destroy();
  while (r.passes.length > passes.length)
    r.passes.pop()?.uniforms.destroy();
  const encoder = device.createCommandEncoder();
  for (let index = 0;index < passes.length; index++) {
    const pass = passes[index];
    const format = index === passes.length - 1 ? r.format : "rgba8unorm";
    const size = Math.max(16, Math.ceil(pass.uniforms.byteLength / 16) * 16);
    let resources = r.passes[index];
    if (!resources || resources.shader !== pass.shader || resources.size !== size || resources.format !== format) {
      resources?.uniforms.destroy();
      const pipeline = (0,_index_h8garhk2_mjs__rspack_import_0/* .getSharedWebGpuResources */.JR)({
        device,
        key: JSON.stringify(["multipass-pipeline", pass.shader, format]),
        create: () => {
          const module = device.createShaderModule({
            code: pass.shader,
            label: state.label
          });
          return device.createRenderPipeline({
            label: state.label,
            layout: device.createPipelineLayout({ bindGroupLayouts: [r.layout] }),
            vertex: { module, entryPoint: "vertex" },
            fragment: { module, entryPoint: "fragment", targets: [{ format }] },
            primitive: { topology: "triangle-list" }
          });
        }
      });
      resources = {
        shader: pass.shader,
        size,
        format,
        pipeline,
        uniforms: device.createBuffer({
          size,
          usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST
        })
      };
      r.passes[index] = resources;
    }
    device.queue.writeBuffer(resources.uniforms, 0, pass.uniforms);
    const bindGroup = device.createBindGroup({
      layout: r.layout,
      entries: [
        {
          binding: 0,
          resource: (pass.source === -1 ? r.source.texture : r.textures[outputSlots[pass.source]]).createView()
        },
        { binding: 1, resource: r.sampler },
        { binding: 2, resource: { buffer: resources.uniforms } },
        { binding: 4, resource: { buffer: r.geometry.buffer } },
        {
          binding: 3,
          resource: (pass.secondary === -2 && r.auxiliary ? r.auxiliary.texture : pass.secondary === -1 ? r.source.texture : r.textures[outputSlots[pass.secondary]]).createView()
        }
      ]
    });
    const renderPass = encoder.beginRenderPass({
      colorAttachments: [
        {
          view: (index === passes.length - 1 ? state.context.getCurrentTexture() : r.textures[outputSlots[index]]).createView(),
          clearValue: { r: 0, g: 0, b: 0, a: 0 },
          loadOp: "clear",
          storeOp: "store"
        }
      ]
    });
    renderPass.setPipeline(resources.pipeline);
    renderPass.setBindGroup(0, bindGroup);
    renderPass.draw(3);
    renderPass.end();
  }
  device.queue.submit([encoder.finish()]);
};



__webpack_require__.d(__webpack_exports__, {
}, {
  $h: cleanupWebGpuMultipass,
  JM: applyWebGpuMultipass,
  NK: WEBGPU_MULTIPASS_BINDINGS,
  SB: setupWebGpuMultipass
});


},
3313(__unused_rspack___webpack_module__, __webpack_exports__, __webpack_require__) {
__webpack_require__.r(__webpack_exports__);
/* import */ var _index_h8garhk2_mjs__rspack_import_0 = __webpack_require__(8777);
/* import */ var _index_p12tm3v4_mjs__rspack_import_1 = __webpack_require__(6865);
/* import */ var _index_b6b9k69d_mjs__rspack_import_2 = __webpack_require__(4743);
/* import */ var _index_b86qstcs_mjs__rspack_import_3 = __webpack_require__(6654);
/* import */ var _index_gnsce796_mjs__rspack_import_5 = __webpack_require__(8060);
/* import */ var _index_wxhvgv2s_mjs__rspack_import_7 = __webpack_require__(8197);
/* import */ var _index_4fvp93ps_mjs__rspack_import_6 = __webpack_require__(4075);
/* import */ var remotion__rspack_import_4 = __webpack_require__(3947);








// src/region-blur/index.ts


// src/region-blur/region-blur-runtime.ts

var { createWebGL2ContextError } = remotion__rspack_import_4.Internals;
var COMPOSITE_FRAGMENT_SHADER = `#version 300 es
precision highp float;
${_index_h8garhk2_mjs__rspack_import_0/* .EFFECT_COORDINATES_GLSL */.lI}

in vec2 vUv;
out vec4 fragColor;

uniform sampler2D uSource;
uniform sampler2D uBlurred;
uniform vec2 uResolution;
uniform vec2 uTopLeft;
uniform vec2 uBottomRight;
uniform float uFeather;
uniform float uRoundness;

float roundedBoxDistance(vec2 point, vec2 center, vec2 halfSize, float radius) {
	vec2 offset = abs(point - center) - halfSize + vec2(radius);
	return length(max(offset, vec2(0.0))) + min(max(offset.x, offset.y), 0.0) - radius;
}

void main() {
	vec2 minimum = vec2(uTopLeft.x, uBottomRight.y) * uContentRect.zw;
	vec2 maximum = vec2(uBottomRight.x, uTopLeft.y) * uContentRect.zw;
	vec2 halfSize = (maximum - minimum) * 0.5;
	vec2 center = (minimum + maximum) * 0.5;
	float cornerRadius = min(halfSize.x, halfSize.y) * uRoundness;
	float distanceToRegion = roundedBoxDistance(
		textureUvToElementUvBottomLeft(vUv, uResolution) * uContentRect.zw,
		center,
		halfSize,
		cornerRadius
	);
	float mask = uFeather <= 0.0
		? (distanceToRegion <= 0.0 ? 1.0 : 0.0)
		: 1.0 - smoothstep(-uFeather * 0.5, uFeather * 0.5, distanceToRegion);

	fragColor = mix(texture(uSource, vUv), texture(uBlurred, vUv), mask);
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
    throw new Error(`Shader compile failed: ${log ?? "(no log)"}`);
  }
  return shader;
};
var createProgram = (gl, vertexSource, fragmentSource) => {
  const vertexShader = compileShader(gl, gl.VERTEX_SHADER, vertexSource);
  const fragmentShader = compileShader(gl, gl.FRAGMENT_SHADER, fragmentSource);
  const program = gl.createProgram();
  if (!program) {
    throw new Error("Failed to create WebGL program");
  }
  gl.attachShader(program, vertexShader);
  gl.attachShader(program, fragmentShader);
  gl.linkProgram(program);
  gl.deleteShader(vertexShader);
  gl.deleteShader(fragmentShader);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    const log = gl.getProgramInfoLog(program);
    gl.deleteProgram(program);
    throw new Error(`Program link failed: ${log ?? "(no log)"}`);
  }
  return program;
};
var createTexture = (gl) => {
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
var getBlurUniforms = (gl, program) => ({
  source: gl.getUniformLocation(program, "uSource"),
  radius: gl.getUniformLocation(program, "uRadius"),
  texelSize: gl.getUniformLocation(program, "uTexelSize")
});
var setupRegionBlur = (target) => {
  const gl = target.getContext("webgl2", {
    premultipliedAlpha: true,
    alpha: true,
    preserveDrawingBuffer: true
  });
  if (!gl) {
    throw createWebGL2ContextError("region blur effect");
  }
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
  const horizontalProgram = createProgram(gl, _index_b86qstcs_mjs__rspack_import_3/* .BLUR_VS */.WV, _index_b86qstcs_mjs__rspack_import_3/* .BLUR_FS_HORIZONTAL */.F7);
  const verticalProgram = createProgram(gl, _index_b86qstcs_mjs__rspack_import_3/* .BLUR_VS */.WV, _index_b86qstcs_mjs__rspack_import_3/* .BLUR_FS_VERTICAL */.FG);
  const compositeProgram = createProgram(gl, _index_b86qstcs_mjs__rspack_import_3/* .BLUR_VS */.WV, COMPOSITE_FRAGMENT_SHADER);
  const vao = gl.createVertexArray();
  const vbo = gl.createBuffer();
  const framebuffer = gl.createFramebuffer();
  if (!vao || !vbo || !framebuffer) {
    throw new Error("Failed to create region blur WebGL resources");
  }
  gl.bindVertexArray(vao);
  gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 0, 0, 1, -1, 1, 0, -1, 1, 0, 1, 1, 1, 1, 1]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 16, 0);
  gl.enableVertexAttribArray(1);
  gl.vertexAttribPointer(1, 2, gl.FLOAT, false, 16, 8);
  gl.bindVertexArray(null);
  return {
    gl,
    horizontalProgram,
    verticalProgram,
    compositeProgram,
    vao,
    vbo,
    sourceTexture: createTexture(gl),
    horizontalTexture: createTexture(gl),
    blurredTexture: createTexture(gl),
    framebuffer,
    horizontalUniforms: getBlurUniforms(gl, horizontalProgram),
    verticalUniforms: getBlurUniforms(gl, verticalProgram),
    compositeUniforms: {
      source: gl.getUniformLocation(compositeProgram, "uSource"),
      blurred: gl.getUniformLocation(compositeProgram, "uBlurred"),
      contentRect: gl.getUniformLocation(compositeProgram, "uContentRect"),
      resolution: gl.getUniformLocation(compositeProgram, "uResolution"),
      topLeft: gl.getUniformLocation(compositeProgram, "uTopLeft"),
      bottomRight: gl.getUniformLocation(compositeProgram, "uBottomRight"),
      feather: gl.getUniformLocation(compositeProgram, "uFeather"),
      roundness: gl.getUniformLocation(compositeProgram, "uRoundness")
    }
  };
};
var draw = (state) => {
  state.gl.bindVertexArray(state.vao);
  state.gl.drawArrays(state.gl.TRIANGLE_STRIP, 0, 4);
  state.gl.bindVertexArray(null);
};
var allocateTexture = (gl, texture, width, height) => {
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, width, height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
};
var renderBlurPass = ({
  state,
  program,
  uniforms,
  input,
  output,
  width,
  height,
  radius
}) => {
  const { gl } = state;
  gl.bindFramebuffer(gl.FRAMEBUFFER, state.framebuffer);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, output, 0);
  if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) {
    throw new Error("Region blur framebuffer is incomplete");
  }
  gl.clear(gl.COLOR_BUFFER_BIT);
  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_2D, input);
  gl.useProgram(program);
  if (uniforms.source)
    gl.uniform1i(uniforms.source, 0);
  if (uniforms.radius)
    gl.uniform1f(uniforms.radius, radius);
  if (uniforms.texelSize) {
    gl.uniform2f(uniforms.texelSize, 1 / width, 1 / height);
  }
  draw(state);
};
var applyRegionBlur = ({
  state,
  source,
  width,
  height,
  contentRect,
  flipSourceY,
  topLeft,
  bottomRight,
  blurRadius,
  feather,
  roundness
}) => {
  const { gl } = state;
  gl.viewport(0, 0, width, height);
  gl.clearColor(0, 0, 0, 0);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, flipSourceY);
  gl.bindTexture(gl.TEXTURE_2D, state.sourceTexture);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
  allocateTexture(gl, state.horizontalTexture, width, height);
  allocateTexture(gl, state.blurredTexture, width, height);
  renderBlurPass({
    state,
    program: state.horizontalProgram,
    uniforms: state.horizontalUniforms,
    input: state.sourceTexture,
    output: state.horizontalTexture,
    width,
    height,
    radius: blurRadius
  });
  renderBlurPass({
    state,
    program: state.verticalProgram,
    uniforms: state.verticalUniforms,
    input: state.horizontalTexture,
    output: state.blurredTexture,
    width,
    height,
    radius: blurRadius
  });
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  gl.clear(gl.COLOR_BUFFER_BIT);
  gl.useProgram(state.compositeProgram);
  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_2D, state.sourceTexture);
  gl.activeTexture(gl.TEXTURE1);
  gl.bindTexture(gl.TEXTURE_2D, state.blurredTexture);
  const topLeftShader = (0,_index_gnsce796_mjs__rspack_import_5/* .publicUvToShaderUv */.S)(topLeft);
  const bottomRightShader = (0,_index_gnsce796_mjs__rspack_import_5/* .publicUvToShaderUv */.S)(bottomRight);
  const uniforms = state.compositeUniforms;
  if (uniforms.source)
    gl.uniform1i(uniforms.source, 0);
  if (uniforms.blurred)
    gl.uniform1i(uniforms.blurred, 1);
  (0,_index_h8garhk2_mjs__rspack_import_0/* .setEffectCoordinateUniforms */.zl)(gl, uniforms.contentRect, uniforms.resolution, contentRect, width, height);
  if (uniforms.topLeft) {
    gl.uniform2f(uniforms.topLeft, topLeftShader[0], topLeftShader[1]);
  }
  if (uniforms.bottomRight) {
    gl.uniform2f(uniforms.bottomRight, bottomRightShader[0], bottomRightShader[1]);
  }
  if (uniforms.feather)
    gl.uniform1f(uniforms.feather, feather);
  if (uniforms.roundness)
    gl.uniform1f(uniforms.roundness, roundness);
  draw(state);
  gl.activeTexture(gl.TEXTURE1);
  gl.bindTexture(gl.TEXTURE_2D, null);
  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_2D, null);
  gl.useProgram(null);
};
var cleanupRegionBlur = (state) => {
  const { gl } = state;
  gl.deleteFramebuffer(state.framebuffer);
  gl.deleteTexture(state.sourceTexture);
  gl.deleteTexture(state.horizontalTexture);
  gl.deleteTexture(state.blurredTexture);
  gl.deleteBuffer(state.vbo);
  gl.deleteVertexArray(state.vao);
  gl.deleteProgram(state.horizontalProgram);
  gl.deleteProgram(state.verticalProgram);
  gl.deleteProgram(state.compositeProgram);
};

// src/region-blur/webgpu-shader.ts
var REGION_BLUR_WEBGPU_SHADER = `
${_index_p12tm3v4_mjs__rspack_import_1/* .WEBGPU_MULTIPASS_BINDINGS */.NK}
struct Params {resolution: vec2f, feather: f32, roundness: f32, corners: vec4f,}
@fragment fn fragment(input: VertexOutput) -> @location(0) vec4f {
 let minimum = params.corners.xy * effectGeometry.contentRect.zw;
 let maximum = params.corners.zw * effectGeometry.contentRect.zw;
 let halfSize = (maximum - minimum) * 0.5;
 let center = (minimum + maximum) * 0.5;
 let radius = min(halfSize.x, halfSize.y) * params.roundness;
 let offset = abs(textureUvToElementUv(input.uv, params.resolution) * effectGeometry.contentRect.zw - center) - halfSize + vec2f(radius);
 let distance = length(max(offset, vec2f(0))) + min(max(offset.x, offset.y), 0.0) - radius;
 var mask = select(0.0, 1.0, distance <= 0.0);
 if (params.feather > 0.0) {mask = 1.0 - smoothstep(-params.feather * 0.5, params.feather * 0.5, distance);}
 return mix(textureSampleLevel(source, sourceSampler, input.uv, 0), textureSampleLevel(secondary, sourceSampler, input.uv, 0), mask);
}
`;

// src/region-blur/index.ts
var { createEffect } = remotion__rspack_import_4.Internals;
var DEFAULT_BLUR_RADIUS = 40;
var DEFAULT_FEATHER = 0;
var DEFAULT_ROUNDNESS = 0;
var regionBlurSchema = {
  topLeft: {
    type: "uv-coordinate",
    min: -1,
    max: 2,
    step: 0.01,
    default: undefined,
    description: "Top left"
  },
  bottomRight: {
    type: "uv-coordinate",
    min: -1,
    max: 2,
    step: 0.01,
    default: undefined,
    description: "Bottom right"
  },
  blurRadius: {
    type: "number",
    min: 0,
    max: 200,
    step: 1,
    default: DEFAULT_BLUR_RADIUS,
    description: "Blur radius",
    hiddenFromList: false
  },
  feather: {
    type: "number",
    min: 0,
    max: 200,
    step: 1,
    default: DEFAULT_FEATHER,
    description: "Feather",
    hiddenFromList: false
  },
  roundness: {
    type: "number",
    min: 0,
    max: 1,
    step: 0.01,
    default: DEFAULT_ROUNDNESS,
    description: "Roundness",
    hiddenFromList: false
  }
};
var resolve = (params) => ({
  topLeft: [...params.topLeft],
  bottomRight: [...params.bottomRight],
  blurRadius: params.blurRadius ?? DEFAULT_BLUR_RADIUS,
  feather: params.feather ?? DEFAULT_FEATHER,
  roundness: params.roundness ?? DEFAULT_ROUNDNESS
});
var assertRequiredUvCoordinate = (value, name) => {
  if (!Array.isArray(value) || value.length !== 2 || value.some((item) => typeof item !== "number" || !Number.isFinite(item))) {
    throw new TypeError(`"${name}" must be a [number, number] tuple`);
  }
};
var validateRegionBlurParams = (params) => {
  (0,_index_4fvp93ps_mjs__rspack_import_6/* .assertEffectParamsObject */.db)(params, "Region blur");
  assertRequiredUvCoordinate(params.topLeft, "topLeft");
  assertRequiredUvCoordinate(params.bottomRight, "bottomRight");
  (0,_index_wxhvgv2s_mjs__rspack_import_7/* .assertOptionalFiniteNumber */.FC)(params.blurRadius, "blurRadius");
  (0,_index_wxhvgv2s_mjs__rspack_import_7/* .assertOptionalFiniteNumber */.FC)(params.feather, "feather");
  (0,_index_wxhvgv2s_mjs__rspack_import_7/* .assertOptionalFiniteNumber */.FC)(params.roundness, "roundness");
  const resolved = resolve(params);
  (0,_index_wxhvgv2s_mjs__rspack_import_7/* .validateNonNegative */.XP)(resolved.blurRadius, "blurRadius");
  (0,_index_wxhvgv2s_mjs__rspack_import_7/* .validateNonNegative */.XP)(resolved.feather, "feather");
  (0,_index_wxhvgv2s_mjs__rspack_import_7/* .validateUnitInterval */.yk)(resolved.roundness, "roundness");
  if (resolved.topLeft[0] >= resolved.bottomRight[0] || resolved.topLeft[1] >= resolved.bottomRight[1]) {
    throw new TypeError('"topLeft" must be above and to the left of "bottomRight"');
  }
};
var regionBlur = createEffect({
  type: "remotion/region-blur",
  label: "regionBlur()",
  documentationLink: "https://www.remotion.dev/effects/region-blur",
  calculateKey: (params) => {
    const resolved = resolve(params);
    return `region-blur-${resolved.topLeft.join(":")}-${resolved.bottomRight.join(":")}-${resolved.blurRadius}-${resolved.feather}-${resolved.roundness}`;
  },
  implementations: {
    webgpu: remotion__rspack_import_4.Internals.createEffectImplementation({
      setup: (target) => (0,_index_p12tm3v4_mjs__rspack_import_1/* .setupWebGpuMultipass */.SB)(target, "region-blur"),
      apply: ({ source, width, height, params, state, gpuDevice }) => {
        if (!gpuDevice)
          throw new Error("A WebGPU device is required for this effect");
        const r = resolve(params);
        (0,_index_p12tm3v4_mjs__rspack_import_1/* .applyWebGpuMultipass */.JM)({
          auxiliarySource: null,
          state,
          source,
          width,
          height,
          device: gpuDevice,
          passes: [
            {
              shader: _index_b6b9k69d_mjs__rspack_import_2/* .GAUSSIAN_BLUR_WEBGPU_SHADER */.j,
              uniforms: new Float32Array([
                width,
                height,
                1,
                0,
                r.blurRadius,
                0,
                0,
                0,
                0,
                0,
                0,
                0,
                0,
                0,
                0,
                0
              ]),
              source: -1,
              secondary: -1
            },
            {
              shader: _index_b6b9k69d_mjs__rspack_import_2/* .GAUSSIAN_BLUR_WEBGPU_SHADER */.j,
              uniforms: new Float32Array([
                width,
                height,
                0,
                1,
                r.blurRadius,
                0,
                0,
                0,
                0,
                0,
                0,
                0,
                0,
                0,
                0,
                0
              ]),
              source: 0,
              secondary: -1
            },
            {
              shader: REGION_BLUR_WEBGPU_SHADER,
              uniforms: new Float32Array([
                width,
                height,
                r.feather,
                r.roundness,
                ...r.topLeft,
                ...r.bottomRight
              ]),
              source: -1,
              secondary: 1
            }
          ]
        });
      },
      cleanup: _index_p12tm3v4_mjs__rspack_import_1/* .cleanupWebGpuMultipass */.$h
    }),
    webgl2: remotion__rspack_import_4.Internals.createEffectImplementation({
      setup: (target) => setupRegionBlur(target),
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
        applyRegionBlur({
          state,
          contentRect,
          source,
          width,
          height,
          flipSourceY,
          ...resolved
        });
      },
      cleanup: (state) => cleanupRegionBlur(state)
    })
  },
  schema: regionBlurSchema,
  validateParams: validateRegionBlurParams
});


__webpack_require__.d(__webpack_exports__, {
}, {
  regionBlur: regionBlur
});


},

}]);
//# sourceMappingURL=5034.bundle.js.map