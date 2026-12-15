import * as T from 'three'

const hash=`
  float grain(vec3 p){
    p=fract(p*vec3(.1031,.1030,.0973));
    p+=dot(p,p.yxz+33.33);
    return fract((p.x+p.y)*p.z);
  }`

// Ripstop yarn and broad folds in the local frame of each garment, so detail follows the joint.
export const shell = new T.MeshStandardMaterial({vertexColors:true,roughness:.73})
shell.onBeforeCompile = shader=>{
  shader.vertexShader='varying vec3 textile;\n'+shader.vertexShader.replace('#include <begin_vertex>',
    '#include <begin_vertex>\n textile=position;')
  shader.fragmentShader=hash+'\nvarying vec3 textile;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
    #include <color_fragment>
    vec3 q=textile;
    float thread=grain(floor(q*vec3(520.,310.,520.)));
    float mat=sin(q.y*255.+8.*sin(q.x*12.+q.z*14.));
    float crease=q.y*89.+sin(q.z*28.+q.x*16.)*2.1+sin(q.y*31.+q.x*38.);
    float gather=sin(crease)*.6+.4*sin(q.y*158.+q.z*31.+q.x*24.);
    float factor=smoothstep(.01,.15,abs(q.x)+abs(q.z));
    diffuseColor.rgb*=.965+(.24*(thread-.5)+.034*mat+.18*gather)*factor;
    diffuseColor.rgb*=1.-.085*pow(max(0.,sin(crease)),6.)*factor;
  `).replace('#include <normal_fragment_maps>',`
    #include <normal_fragment_maps>
    normal=normalize(normal+vec3((thread-.5)*.095,gather*.108,0.)*factor);
  `).replace('#include <opaque_fragment>',`
    float fres=pow(1.-abs(dot(normal,normalize(vViewPosition))),3.);
    outgoingLight+=vec3(.11,.145,.18)*fres;
    #include <opaque_fragment>
  `)
}

// Snow/sky reflections on the helmet shell and visor.
export const gloss = new T.MeshPhongMaterial({vertexColors:true,shininess:53,specular:0x455270})
gloss.onBeforeCompile=shader=>{
  shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
    vec3 reflection=reflect(-normalize(vViewPosition),normal);
    float horizon=.18+sin(reflection.x*7.)*.09+sin(reflection.x*21.)*.045;
    float fr=1.-abs(dot(normal,normalize(vViewPosition)));
    float skyLight=smoothstep(.0,.35,reflection.y-horizon);
    vec3 reflectionCol=mix(vec3(.07,.112,.19),vec3(.35,.6,.91),skyLight);
    reflectionCol+=.58*(1.-smoothstep(.01,.075,abs(reflection.y-horizon)));
    reflectionCol+=vec3(.52,.74,1.)*pow(max(0.,dot(normal,normalize(vec3(-.8,.8,.55)))),9.);
    outgoingLight+=reflectionCol*(.046+fr*fr*.35);
    #include <opaque_fragment>
  `)
}

export function snowpack(map:T.Texture,cliff:T.Texture){
  const material=new T.MeshLambertMaterial({map,vertexColors:true})
  material.onBeforeCompile=shader=>{
    shader.uniforms.cliffMap={value:cliff}
    shader.vertexShader='attribute vec3 terrain; varying vec4 snowType; varying vec3 eye;\n'+shader.vertexShader.replace('#include <project_vertex>',
      '#include <project_vertex>\n eye=mvPosition.xyz;snowType=vec4(terrain,normal.y);')
    shader.fragmentShader=hash+'\nuniform sampler2D cliffMap; varying vec4 snowType;varying vec3 eye;\n'+shader.fragmentShader.replace('#include <map_fragment>',`
      #include <map_fragment>
      vec2 snowUV=vMapUv;
      vec3 grit=texture2D(map,snowUV*3.21+vec2(.25,.52)).rgb;
      vec3 wind=texture2D(map,snowUV*.47).rgb;
      float closeUp=1.-smoothstep(5.,25.,-eye.z);
      float crystal=grain(vec3(floor(snowUV*691.),.4));
      diffuseColor.rgb*=(.72+grit*.23+wind*.119);
      diffuseColor.rgb*=1.+(crystal-.5)*.093*closeUp;
      float rock=0.;
      if(snowType.z>1.){
        float ledge=sin(snowType.z*4.7+snowUV.y*18.+grit.r*7.)*.5+.5;
        vec2 ridgeUV=vec2(snowUV.y*.19+snowType.z*.007,snowType.z*.051+snowUV.x*.186);
        ridgeUV+=vec2(sin(ridgeUV.y*9.),cos(ridgeUV.x*12.))*.027;
        vec3 cliff=texture2D(cliffMap,vec2(.19,.36)+abs(fract(ridgeUV)-.5)*vec2(.31,.49)).rgb;
        float slope=snowType.w+(.83-wind.r)*.48+(.81-grit.r)*.57+ledge*.061;
        rock=(1.-smoothstep(.5,.89,slope))*smoothstep(1.,4.,snowType.z);
        vec3 granite=vec3(.125,.165,.212)*(.55+ledge*.36+wind.r*.45+crystal*.42);
        diffuseColor.rgb=mix(diffuseColor.rgb,mix(granite,cliff*.96,.78),rock);
      }
      float ridge=snowUV.x*760.;
      float lines=cos(ridge)*(1.-smoothstep(1.4,3.9,fwidth(ridge)));
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.807,.86,.946)*(.97+.15*lines+.05*(crystal-.5)),snowType.y);
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.34,.606,.87)*(.74+grit.r*.32),snowType.x);
    `).replace('#include <opaque_fragment>',`
      float glint=pow(max(0.,cos(dot(normalize(eye),vec3(31.,77.,8.))+crystal*16.)),12.);
      outgoingLight+=vec3(.73,.82,.97)*smoothstep(.944,1.,crystal)*glint*closeUp*.69;
      vec3 sheen=vec3(.55,.81,1.)*pow(1.-abs(dot(normal,normalize(eye))),3.);
      outgoingLight+=snowType.x*(.26*sheen+.063*pow(abs(sin(16.*snowUV.x+wind.r*24.+7.*snowUV.y)),7.));
      #include <opaque_fragment>
    `)
  }
  return material
}
