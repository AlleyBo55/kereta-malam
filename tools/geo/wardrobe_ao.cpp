// CPU hemisphere visibility for original posed UE triangles, in metres.
#include <algorithm>
#include <cmath>
#include <thread>
#include <vector>

struct Vec {
    float x, y, z;
    float operator[](int i) const { return i == 0 ? x : i == 1 ? y : z; }
    Vec operator+(Vec b) const { return {x + b.x, y + b.y, z + b.z}; }
    Vec operator-(Vec b) const { return {x - b.x, y - b.y, z - b.z}; }
    Vec operator*(float f) const { return {x * f, y * f, z * f}; }
    float dot(Vec b) const { return x * b.x + y * b.y + z * b.z; }
    Vec cross(Vec b) const { return {y * b.z - z * b.y, z * b.x - x * b.z, x * b.y - y * b.x}; }
    Vec unit() const { return *this * (1.f / std::sqrt(std::max(1e-14f, dot(*this)))); }
};
static_assert(sizeof(Vec) == sizeof(float) * 3);

struct Tri {
    Vec a, b, c, mid;
};
struct Node {
    Vec min{5, 5, 5}, max{-5, -5, -5};
    int lo, hi, left = -1, right = -1;
    void add(Vec p) {
        min = {std::min(min.x, p.x), std::min(min.y, p.y), std::min(min.z, p.z)};
        max = {std::max(max.x, p.x), std::max(max.y, p.y), std::max(max.z, p.z)};
    }
};

// A median split along the largest extent keeps traversal depth bounded.
struct BVH {
    std::vector<Node> nodes;
    std::vector<Tri> tris;
    int construct(int lo, int hi) {
        int k = nodes.size();
        nodes.emplace_back();
        auto &n = nodes[k];
        n.lo = lo;
        n.hi = hi;
        for (int i = lo; i < hi; i++) {
            n.add(tris[i].a);
            n.add(tris[i].b);
            n.add(tris[i].c);
        }
        if (hi - lo > 8) {
            Vec span = n.max - n.min;
            int axis = span.x > span.y ? (span.x > span.z ? 0 : 2) : (span.y > span.z ? 1 : 2);
            int mid = (lo + hi) / 2;
            std::nth_element(
                tris.begin() + lo, tris.begin() + mid, tris.begin() + hi,
                [axis](const Tri &a, const Tri &b) { return a.mid[axis] < b.mid[axis]; });
            n.left = construct(lo, mid);
            n.right = construct(mid, hi);
        }
        return k;
    }
    void nearest(int k, const Vec &p, const Vec &d, const Vec &reciprocal, float &hit) const {
        auto &n = nodes[k];
        float lo = .00018f, hi = hit;
        for (int i = 0; i < 3; i++) {
            float a = (n.min[i] - p[i]) * reciprocal[i], b = (n.max[i] - p[i]) * reciprocal[i];
            lo = std::max(lo, std::min(a, b));
            hi = std::min(hi, std::max(a, b));
            if (hi < lo)
                return;
        }
        if (n.left != -1) {
            nearest(n.left, p, d, reciprocal, hit);
            nearest(n.right, p, d, reciprocal, hit);
            return;
        }
        for (int t = n.lo; t < n.hi; ++t) {
            auto &f = tris[t];
            Vec ab = f.b - f.a, ac = f.c - f.a, r = d.cross(ac);
            float det = ab.dot(r);
            if (std::abs(det) < 1e-12f)
                continue;
            float inv = 1.f / det;
            Vec q = p - f.a;
            float u = q.dot(r) * inv;
            if (u < 0 || u > 1)
                continue;
            Vec b = q.cross(ab);
            float v = d.dot(b) * inv;
            if (v < 0 || v + u > 1)
                continue;
            float depth = ac.dot(b) * inv;
            if (depth > .00018f && depth < hit)
                hit = depth;
        }
    }
};

// The garment comes first in verts. The character's exposed skin follows
// as extra occluders. Only the first n vertices require visibility samples.
extern "C" void calculate(int n, int m, Vec *verts, Vec *normals, int *indices, float *result,
                          int samples) {
    BVH tree;
    tree.nodes.reserve(m * 2);
    tree.tris.reserve(m);
    for (int i = 0; i < m; i++) {
        Vec a = verts[indices[i * 3]], b = verts[indices[i * 3 + 1]], c = verts[indices[i * 3 + 2]];
        tree.tris.push_back({a, b, c, (a + b + c) * (1.f / 3)});
    }
    tree.construct(0, m);
    // A cosine-weighted golden-angle sequence in the local normal frame.
    std::vector<Vec> rays;
    for (int i = 0; i < samples; i++) {
        float r = std::sqrt((i + .5f) / samples), a = i * 2.39996323f;
        rays.push_back({r * std::cos(a), r * std::sin(a), std::sqrt(1 - r * r)});
    }
    auto trace = [&](int start, int stop) {
        for (int i = start; i < stop; i++) {
            Vec z = normals[i], a = std::abs(z.y) < .9f ? Vec{0, 1, 0} : Vec{0, 0, 1},
                x = a.cross(z).unit(), y = z.cross(x);
            Vec p = verts[i] + z * .00038f;
            float occ = 0;
            for (auto r : rays) {
                Vec d = x * r.x + y * r.y + z * r.z, reciprocal{1 / d.x, 1 / d.y, 1 / d.z};
                float depth = .139f;
                tree.nearest(0, p, d, reciprocal, depth);
                float t = 1 - depth / .139f;
                occ += t * t;
            }
            result[i] = 1 - .69f * occ / samples;
        }
    };
    std::vector<std::thread> threads;
    for (int i = 0; i < 6; i++)
        threads.emplace_back(trace, i * n / 6, (i + 1) * n / 6);
    for (auto &t : threads)
        t.join();
}
