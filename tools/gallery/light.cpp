// Works out the light in the two gallery rooms and saves it as pictures, so the
// website only has to show it. Every room is a shape turned around a middle axis, so
// one flat picture holds all of its light: angle across, floor to ceiling downwards.
// Every place on the wall is lit the same way, so the picture holds a single place and the
// website repeats it around the room.
//
//   g++ -O3 -march=native -ffast-math -pthread light.cpp -o /tmp/light
//   /tmp/light 1 /tmp/room1.ppm && /tmp/light 2 /tmp/room2.ppm
//   then save both as public/gallery/light-1.webp and light-2.webp
//
// The measurements have to stay the same as in src/scripts/gallery/rooms.ts.
#include <algorithm>
#include <cmath>
#include <cstdio>
#include <cstdlib>
#include <thread>
#include <vector>
using namespace std;
struct V { float x, y, z; };
static V operator+(V a, V b) { return {a.x + b.x, a.y + b.y, a.z + b.z}; }
static V operator-(V a, V b) { return {a.x - b.x, a.y - b.y, a.z - b.z}; }
static V operator*(V a, float s) { return {a.x * s, a.y * s, a.z * s}; }
static V operator*(V a, V b) { return {a.x * b.x, a.y * b.y, a.z * b.z}; }
static float dot(V a, V b) { return a.x * b.x + a.y * b.y + a.z * b.z; }
static V norm(V a) { return a * (1 / sqrtf(dot(a, a))); }
static const float PI = 3.14159265f;

struct Pt { float r, y; };
struct Group { vector<Pt> p; V albedo; int rows; };
struct Seg { Pt a, b; V albedo; float nr, ny; };
struct Box { float a, r, hw, hd, y0, y1; };  // a pillar on the wall
struct Spot { V p, d; float in, out, power; };
static vector<Group> groups; static vector<Seg> segs; static vector<Box> boxes; static vector<Spot> spots;
static float skyR, skyY; static V skyE, spotC; static V boxAlbedo;

struct Hit { float t; V n, albedo; bool sky; };
static bool trace(V o, V d, float tmax, Hit* h) {
  float best = tmax; bool any = false;
  for (auto& s : segs) {
    float dr = s.b.r - s.a.r, dy = s.b.y - s.a.y;
    if (fabsf(dy) < 1e-6f) {
      if (fabsf(d.y) < 1e-7f) continue;
      float t = (s.a.y - o.y) / d.y; if (t < 1e-3f || t >= best) continue;
      float x = o.x + d.x * t, z = o.z + d.z * t, r2 = x * x + z * z, lo = min(s.a.r, s.b.r), hi = max(s.a.r, s.b.r);
      if (r2 < lo * lo || r2 > hi * hi) continue;
      best = t; any = true; if (!h) return true; *h = {t, {0, s.ny, 0}, s.albedo, false};
    } else {
      float k = dr / dy, c0 = s.a.r + k * (o.y - s.a.y), c1 = k * d.y;
      float A = d.x * d.x + d.z * d.z - c1 * c1, B = o.x * d.x + o.z * d.z - c0 * c1, C = o.x * o.x + o.z * o.z - c0 * c0;
      float D = B * B - A * C; if (D < 0 || fabsf(A) < 1e-9f) continue; D = sqrtf(D);
      float ylo = min(s.a.y, s.b.y), yhi = max(s.a.y, s.b.y);
      for (float t : {(-B - D) / A, (-B + D) / A}) {
        if (t < 1e-3f || t >= best) continue;
        float y = o.y + d.y * t; if (y < ylo || y > yhi || c0 + c1 * t < 0) continue;
        float x = o.x + d.x * t, z = o.z + d.z * t, r = sqrtf(x * x + z * z) + 1e-9f;
        best = t; any = true; if (!h) return true; *h = {t, {s.nr * x / r, s.ny, s.nr * z / r}, s.albedo, false};
      }
    }
  }
  for (auto& b : boxes) {
    float ca = cosf(b.a), sa = sinf(b.a);  // out = (sin a, -cos a), side = (cos a, sin a)
    float ox = o.x * ca + o.z * sa, oz = o.x * sa - o.z * ca - b.r, dx = d.x * ca + d.z * sa, dz = d.x * sa - d.z * ca;
    float t0 = 1e-3f, t1 = best; int ax = -1;
    float O[3] = {ox, o.y - (b.y0 + b.y1) / 2, oz}, Dd[3] = {dx, d.y, dz}, H[3] = {b.hw, (b.y1 - b.y0) / 2, b.hd}; bool ok = true;
    for (int i = 0; i < 3 && ok; i++) {
      float inv = 1 / (fabsf(Dd[i]) < 1e-9f ? 1e-9f : Dd[i]), a0 = (-H[i] - O[i]) * inv, a1 = (H[i] - O[i]) * inv;
      if (a0 > a1) swap(a0, a1); if (a0 > t0) { t0 = a0; ax = i; } t1 = min(t1, a1); if (t0 > t1) ok = false;
    }
    if (!ok || ax < 0) continue;
    best = t0; any = true; if (!h) return true;
    float s = Dd[ax] > 0 ? -1.f : 1.f; V n = ax == 0 ? V{ca * s, 0, sa * s} : ax == 1 ? V{0, s, 0} : V{sa * s, 0, -ca * s};
    *h = {t0, n, boxAlbedo, false};
  }
  if (d.y > 1e-5f) { float t = (skyY - o.y) / d.y; if (t > 1e-3f && t < best) { float x = o.x + d.x * t, z = o.z + d.z * t; if (x * x + z * z < skyR * skyR) { if (!h) return true; *h = {t, {0, -1, 0}, {0, 0, 0}, true}; any = true; } } }
  return any;
}
struct Rng { unsigned s; float operator()() { s ^= s << 13; s ^= s >> 17; s ^= s << 5; return (s >> 8) * (1.f / 16777216.f); } };
static float smooth(float a, float b, float x) { x = min(1.f, max(0.f, (x - a) / (b - a))); return x * x * (3 - 2 * x); }

static V direct(V p, V n, Rng& R) {
  V e{0, 0, 0};
  float r = skyR * sqrtf(R()), a = 2 * PI * R(); V q{r * cosf(a), skyY - 0.004f, r * sinf(a)}, d = q - p; float d2 = dot(d, d), L = sqrtf(d2); d = d * (1 / L);
  float c = dot(n, d); if (c > 0 && d.y > 0 && !trace(p + n * 2e-3f, d, L - 0.02f, nullptr)) e = e + skyE * (c * d.y / d2 * PI * skyR * skyR);
  for (auto& s : spots) {
    V j{(R() - .5f) * .12f, (R() - .5f) * .06f, (R() - .5f) * .12f}; V w = s.p + j - p; float l2 = dot(w, w); if (l2 > 60) continue; float l = sqrtf(l2); w = w * (1 / l);
    float cn = dot(n, w); if (cn <= 0) continue; float cone = -dot(w, s.d); if (cone < s.out) continue;
    float f = smooth(s.out, s.in, cone); if (trace(p + n * 2e-3f, w, l - 0.03f, nullptr)) continue;
    e = e + spotC * (s.power * f * cn / powf(l, 1.35f));
  }
  return e;
}
static V cosDir(V n, Rng& R) {
  float u = R(), a = 2 * PI * R(), r = sqrtf(u); V t = fabsf(n.y) > .9f ? V{1, 0, 0} : V{0, 1, 0};
  V b = norm({n.y * t.z - n.z * t.y, n.z * t.x - n.x * t.z, n.x * t.y - n.y * t.x}), c{n.y * b.z - n.z * b.y, n.z * b.x - n.x * b.z, n.x * b.y - n.y * b.x};
  return b * (r * cosf(a)) + c * (r * sinf(a)) + n * sqrtf(max(0.f, 1 - u));
}
static V light(V p, V n, Rng& R) {
  V sum = direct(p, n, R), w{1, 1, 1};
  for (int k = 0; k < 6; k++) {
    V d = cosDir(n, R); Hit h; if (!trace(p + n * 2e-3f, d, 1e9f, &h) || h.sky) break;
    if (dot(h.n, d) > 0) h.n = h.n * -1.f;
    p = p + n * 2e-3f + d * h.t; n = h.n; w = w * h.albedo; V e = w * direct(p, n, R); sum = sum + V{min(e.x, 2.5f), min(e.y, 2.5f), min(e.z, 2.5f)};
  }
  return sum + V{.44f, .42f, .385f};  // a little light from everywhere, as in a real white room
}
static vector<Pt> curve(Pt a, Pt b, Pt c, Pt d, int n) { vector<Pt> v; for (int i = 0; i <= n; i++) { float t = (float)i / n, s = 1 - t; v.push_back({s*s*s*a.r + 3*s*s*t*b.r + 3*s*t*t*c.r + t*t*t*d.r, s*s*s*a.y + 3*s*s*t*b.y + 3*s*t*t*c.y + t*t*t*d.y}); } return v; }

int main(int argc, char** argv) {
  int room = atoi(argv[1]), SPP = argc > 3 ? atoi(argv[3]) : 160, slots; float R;
  V wall{.84f, .80f, .74f}, ceil{.88f, .86f, .82f};
  if (room == 1) {
    R = 9.5f; slots = 12; skyR = 3.3f; skyY = 7.5f; skyE = {6.3f, 6.35f, 6.4f}; spotC = {1.f, .89f, .74f};
    groups = {
      {{{0, .42f}, {1.36f, .42f}}, {.66f, .65f, .63f}, 12}, {{{1.36f, .42f}, {1.4f, .38f}, {1.4f, 0}}, {.8f, .79f, .77f}, 16},
      {{{1.4f, 0}, {R, 0}}, {.30f, .295f, .285f}, 160}, {{{R, 0}, {R, 4.95f}}, wall, 210},
      {{{R, 4.95f}, {R, 5.25f}, {R - .28f, 5.25f}}, {.05f, .05f, .05f}, 8},
      {curve({R - .28f, 5.02f}, {7.6f, 5.3f}, {5.6f, 6.35f}, {3.75f, 6.45f}, 12), ceil, 130},
      {{{3.75f, 6.45f}, {3.58f, 6.52f}, {3.46f, 6.7f}, {3.4f, 7.5f}, {3.3f, 7.5f}}, {.6f, .6f, .6f}, 24}};
    for (int i = 0; i < slots; i++) { float a = 2 * PI * i / slots; V p{(R - 1.0f) * sinf(a), 5.f, -(R - 1.0f) * cosf(a)}, q{R * sinf(a), 2.3f, -R * cosf(a)}; spots.push_back({p, norm(q - p), cosf(.40f), cosf(.62f), 9.f}); }
  } else {
    R = 10.4f; slots = 14; skyR = 5.6f; skyY = 5.75f; skyE = {2.5f, 2.42f, 2.28f}; spotC = {1.f, .92f, .80f}; wall = {.83f, .81f, .775f}; boxAlbedo = {.86f, .85f, .82f};
    groups = {
      {{{0, .46f}, {1.42f, .46f}}, {.56f, .46f, .34f}, 12}, {{{1.42f, .46f}, {1.5f, .38f}, {1.5f, .1f}, {1.35f, .1f}, {1.35f, 0}}, {.5f, .41f, .3f}, 24},
      {{{1.35f, 0}, {R, 0}}, {.70f, .685f, .65f}, 160}, {{{R, 0}, {R, 4.7f}}, wall, 210},
      {{{R, 4.7f}, {R - .5f, 4.7f}, {R - .5f, 5.05f}}, {.86f, .85f, .82f}, 20},
      {curve({R - .5f, 5.05f}, {8.8f, 5.35f}, {7.3f, 5.55f}, {5.72f, 5.55f}, 10), ceil, 130},
      {{{5.72f, 5.55f}, {5.66f, 5.6f}, {5.62f, 5.75f}}, {.9f, .9f, .9f}, 12}};
    for (int i = 0; i < slots; i++) { boxes.push_back({2 * PI * (i + .5f) / slots, R - .06f, .2f, .16f, 0, 4.7f});
      float a = 2 * PI * i / slots; V p{(R - 2.6f) * sinf(a), 5.0f, -(R - 2.6f) * cosf(a)}, q{R * sinf(a), 2.5f, -R * cosf(a)}; spots.push_back({p, norm(q - p), cosf(.28f), cosf(.46f), 9.5f}); }
  }
  const int W = 256; int H = 0;
  struct Row { Pt p; float nr, ny; }; vector<Row> rows; vector<int> start;
  for (auto& g : groups) {
    vector<float> len{0}; vector<Pt> nn;
    for (size_t i = 1; i < g.p.size(); i++) { float dr = g.p[i].r - g.p[i-1].r, dy = g.p[i].y - g.p[i-1].y, l = hypotf(dr, dy); len.push_back(len.back() + l); segs.push_back({g.p[i-1], g.p[i], g.albedo, -dy / l, dr / l}); nn.push_back({-dy / l, dr / l}); }
    start.push_back(H);
    for (int k = 0; k < g.rows; k++) {
      float s = len.back() * (k + .5f) / g.rows; size_t i = 1; while (i < len.size() - 1 && len[i] < s) i++;
      float t = (s - len[i-1]) / (len[i] - len[i-1]); Row r{{g.p[i-1].r + (g.p[i].r - g.p[i-1].r) * t, g.p[i-1].y + (g.p[i].y - g.p[i-1].y) * t}, nn[i-1].r, nn[i-1].y};
      if (g.p.size() > 8) { int j = t < .5f ? (int)i - 2 : (int)i; if (j >= 0 && j < (int)nn.size()) { float f = fabsf(t - .5f); r.nr = r.nr * (1 - f) + nn[j].r * f; r.ny = r.ny * (1 - f) + nn[j].y * f; float l = hypotf(r.nr, r.ny); r.nr /= l; r.ny /= l; } }
      rows.push_back(r); H++;
    }
  }
  vector<V> img(W * H); vector<thread> th; const int T = 4;
  for (int t = 0; t < T; t++) th.emplace_back([&, t] { for (int y = t; y < H; y += T) for (int x = 0; x < W; x++) {
    Rng g{(unsigned)(y * 7919 + x * 104729 + 12345) | 1u}; for (int i = 0; i < 6; i++) g(); V s{0, 0, 0}; auto& r = rows[y];
    for (int k = 0; k < SPP; k++) { float a = 2 * PI / slots * ((x + g()) / W - .5f); V p{r.p.r * sinf(a), r.p.y, -r.p.r * cosf(a)}, n = norm({r.nr * sinf(a), r.ny, -r.nr * cosf(a)}); s = s + light(p + n * 1e-3f, n, g); }
    img[y * W + x] = s * (1.f / SPP / PI); } });
  for (auto& t : th) t.join();
  // The left half of a place mirrors the right half, which halves the grain once more.
  for (int y = 0; y < H; y++) for (int x = 0; x < W / 2; x++) { V& a = img[y * W + x]; V& b = img[y * W + W - 1 - x]; a = b = (a + b) * .5f; }
  // Ceiling, skylight and plinth look the same all the way round, so each row of them is one value.
  for (size_t g = 0; g < groups.size(); g++) if (groups[g].rows < 150) for (int y = start[g]; y < start[g] + groups[g].rows; y++) { V m{0, 0, 0}; for (int x = 0; x < W; x++) m = m + img[y * W + x]; for (int x = 0; x < W; x++) img[y * W + x] = m * (1.f / W); }
  // A soft pass inside each part takes out the last of the grain.
  vector<V> out = img; for (int pass = 0; pass < 2; pass++) { for (size_t g = 0; g < groups.size(); g++) { int a = start[g], b = a + groups[g].rows; for (int y = a; y < b; y++) for (int x = 0; x < W; x++) { V s{0,0,0}; float w = 0; for (int j = -2; j <= 2; j++) for (int i = -3; i <= 3; i++) { int yy = y + j; if (yy < a || yy >= b) continue; float k = expf(-(i * i / 5.f + j * j / 2.5f)); s = s + img[yy * W + (x + i + W) % W] * k; w += k; } out[y * W + x] = s * (1 / w); } } img = out; }
  float mx = 0, av = 0; for (auto& v : img) { mx = max(mx, max(v.x, max(v.y, v.z))); av += v.y; }
  fprintf(stderr, "room %d: %dx%d, brightest %.2f, average %.2f; rows", room, W, H, mx, av / (W * H)); for (int s : start) fprintf(stderr, " %d", s); fprintf(stderr, "\n");
  FILE* f = fopen(argv[2], "wb"); fprintf(f, "P6\n%d %d\n65535\n", W, H);
  for (auto& v : img) for (float c : {v.x, v.y, v.z}) { unsigned q = (unsigned)(65535 * powf(min(1.f, c / 2.f), 1 / 2.2f)); fputc(q >> 8, f); fputc(q & 255, f); }
  fclose(f);
}
