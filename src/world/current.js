// Adapted from Christian Ortiz's WaterFloor (MIT).
// https://github.com/cortiz2894/stylized-components
// See public/licenses/stylized-components.txt. The island already provides
// time, lighting, simplex noise and a terrain depth texture.
export const currentGLSL = /* glsl */ `
  vec2 cellSeed(vec2 p) {
    p = vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3)));
    return fract(sin(p) * 43758.5453);
  }

  // Compute F1 and SmoothF1 together using the same nine samples.
  float waterCells(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    float f1 = 8., sf1 = 8.;
    const float k = .46;
    for (int y = -1; y <= 1; ++y) {
      for (int x = -1; x <= 1; ++x) {
        vec2 n = vec2(float(x),float(y));
        vec2 pt = .5 + .5*sin(uTime*.55 + 6.2831*cellSeed(i+n));
        float d = length(n + pt - f);
        f1 = min(f1, d);
        float h = max(k - abs(sf1-d), 0.) / k;
        sf1 = min(sf1,d) - h*h*h*k/6.;
      }
    }
    float edge = f1 - sf1;
    float aa = min(.032,.42*fwidth(edge));
    return smoothstep(.012-aa,.109+aa,edge);
  }

  vec3 waterRamp(float cell, vec3 deep, vec3 mid) {
    return mix(mix(deep,mid,min(1.,cell/.31)),vec3(.91,.99,1.),
      clamp((cell-.31)/.69,0.,1.));
  }

  // A train of fading impact rings with analytic edge smoothing.
  float impactRing(float distanceFromHit, float phase) {
    float radius = fract(uTime*.59+phase);
    float band = abs(distanceFromHit-radius);
    return (1.-smoothstep(.012,.052+fwidth(distanceFromHit),band))*exp(-1.6*radius);
  }

  vec3 currentLight(float shadow) {
    return mix(vec3(1.),vec3(.14,.29,.49),uNight)*mix(.78,1.,shadow);
  }
`;
