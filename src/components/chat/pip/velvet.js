// Object-space masks keep the blush and contact shadows attached as Pip turns.
export const vertexShader = `
varying vec3 local;
varying vec3 viewNormal;
varying float clearance;
void main() {
  local = position;
  viewNormal = normalMatrix * normal;
  // Approximate contact shadows around the body's resting position.
  vec3 offset = (modelMatrix * vec4(position,1.)).xyz;
  clearance = length((offset-vec3(0.,-.14,0.))/vec3(.94,.83,.8))-1.;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.);
}`;

export const fragmentShader = `
varying vec3 local;
varying vec3 viewNormal;
varying float clearance;
float spot(vec2 p, vec2 center, vec2 size) {
  vec2 d = (p-center)/size;
  return exp(-dot(d,d));
}
void main() {
  vec3 n=normalize(viewNormal);
  float light=dot(n,normalize(vec3(-.46,.8,.55)))*.5+.5;
  float rim=pow(1.-abs(n.z),2.);
  vec3 color=mix(vec3(.48,.255,.81),vec3(.895,.797,1.),smoothstep(.0,1.05,light));
  #ifdef BODY
    vec2 p=vec2(abs(local.x),local.y);
    color-=vec3(.16,.18,.1)*spot(p,vec2(.02,.985),vec2(.32,.08));
    color-=vec3(.185,.20,.09)*spot(p,vec2(.855,-.42),vec2(.176,.285));
    color-=vec3(.15,.17,.08)*spot(p,vec2(.43,-.91),vec2(.26,.205));
    color-=vec3(.15,.14,.08)*spot(p,vec2(.33,.046),vec2(.115,.17));
    color=mix(color,vec3(1.,.51,.693),.94*spot(p,vec2(.475,-.14),vec2(.157,.106)));
  #endif
  #ifdef LEAF
    color=mix(vec3(.25,.55,.19),vec3(.796,.963,.446),light);
    color+=.035*smoothstep(-.1,.07,local.y);
  #endif
  color+=rim*vec3(.22,.19,.105);
  #ifndef BODY
    color*=.72+.28*smoothstep(-.05,.17,clearance);
  #endif
  color+=.033*(fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.005837))))-.5);
  #ifdef EYE
    color=vec3(.102,.058,.143)+vec3(.21,.17,.22)*pow(max(0.,dot(n,normalize(vec3(-.3,.8,.55)))),4.);
    color+=vec3(.13,.068,.12)*smoothstep(.3,1.,-local.y);
  #endif
  gl_FragColor=vec4(color,1.);
}`;
