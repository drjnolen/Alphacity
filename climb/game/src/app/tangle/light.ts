// A single additive batch in SVG world coordinates. The shader draws analytic
// halos, line segments and rings, so effects need no texture downloads.
export function createLightBatch(canvas: HTMLCanvasElement) {
  const gl = canvas.getContext('webgl', {
    alpha: true, premultipliedAlpha: true, antialias: false, depth: false,
    stencil: false, powerPreference: 'low-power',
  });
  if (!gl) throw Error('WebGL unavailable');
  const program = gl.createProgram()!;
  function attach(type: number, source: string) {
    const shader = gl!.createShader(type)!;
    gl!.shaderSource(shader, source);
    gl!.compileShader(shader);
    gl!.attachShader(program, shader);
    gl!.deleteShader(shader);
  }
  attach(gl.VERTEX_SHADER, `
    attribute vec2 pos, uv;
    attribute vec4 tint;
    attribute float mode;
    uniform vec4 view;
    varying mediump vec2 p;
    varying lowp vec4 color;
    varying mediump float shape;
    void main(){
      gl_Position = vec4(pos * view.xy + view.zw, 0., 1.);
      p = uv; color = tint; shape = mode;
    }`);
  attach(gl.FRAGMENT_SHADER, `
    precision mediump float;
    varying vec2 p;
    varying lowp vec4 color;
    varying float shape;
    void main(){
      float f;
      if (shape < 0.) {
        f = (1. - smoothstep(.3, 1., abs(p.y))) * (1. - smoothstep(.83, 1., abs(p.x)));
      } else if (shape < .001) {
        float falloff = max(0., 1. - length(p));
        f = falloff * falloff * falloff;
      } else {
        f = 1. - smoothstep(0., shape, abs(length(p) - (1. - shape)));
      }
      gl_FragColor = color * f;
    }`);
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    const message = gl.getProgramInfoLog(program);
    gl.deleteProgram(program);
    throw Error(message ?? 'WebGL unavailable');
  }
  gl.useProgram(program);
  const view = gl.getUniformLocation(program,'view');
  const buffer = gl.createBuffer();
  const floats = 9, vertices = new Float32Array(1024 * 6 * floats);
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferData(gl.ARRAY_BUFFER, vertices.byteLength, gl.DYNAMIC_DRAW);
  function attribute(name: string, size: number, start: number) {
    const loc = gl!.getAttribLocation(program, name);
    gl!.enableVertexAttribArray(loc);
    gl!.vertexAttribPointer(loc, size, gl!.FLOAT, false, floats * 4, start * 4);
  }
  attribute('pos',2,0);
  attribute('uv',2,2);
  attribute('tint',4,4);
  attribute('mode',1,8);
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE,gl.ONE);

  const corners = [-1,-1, 1,-1, 1,1, -1,-1, 1,1, -1,1];
  let n = 0;
  function quad(x:number,y:number,rx:number,ry:number,color:number,alpha:number,mode=0,angle=0) {
    if (alpha < .002 || n >= vertices.length) return;
    const c = Math.cos(angle), s = Math.sin(angle);
    for (let j=0; j<12; j+=2) {
      const u=corners[j], v=corners[j+1];
      vertices[n++] = x + u*rx*c - v*ry*s;
      vertices[n++] = y + u*rx*s + v*ry*c;
      vertices[n++] = u;
      vertices[n++] = v;
      vertices[n++] = (color>>16)/255*alpha;
      vertices[n++] = ((color>>8)&255)/255*alpha;
      vertices[n++] = (color&255)/255*alpha;
      vertices[n++] = alpha;
      vertices[n++] = mode;
    }
  }
  return {
    quad,
    line(x:number,y:number,X:number,Y:number,w:number,color:number,a:number) {
      quad((x+X)/2,(y+Y)/2,Math.hypot(X-x,Y-y)*.56,w,color,a,-1,Math.atan2(Y-y,X-x));
    },
    resize(width:number,height:number,density:number,b:{x:number;y:number;width:number;height:number}) {
      // Match SVG xMidYMid meet, including letterboxing on short displays.
      const scale = Math.min(width/b.width,height/b.height);
      canvas.width = Math.max(1,Math.round(width*density));
      canvas.height = Math.max(1,Math.round(height*density));
      gl.viewport(0,0,canvas.width,canvas.height);
      gl.uniform4f(view,2*scale/width,-2*scale/height,
        -(2*b.x+b.width)*scale/width,(2*b.y+b.height)*scale/height);
    },
    draw() {
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.bufferSubData(gl.ARRAY_BUFFER,0,vertices.subarray(0,n));
      gl.drawArrays(gl.TRIANGLES,0,n/floats);
      n=0;
    },
    dispose() {
      gl.deleteBuffer(buffer);
      gl.deleteProgram(program);
    },
  };
}
export type Batch = ReturnType<typeof createLightBatch>;
