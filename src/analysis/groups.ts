import type { PhotoRecord } from '../types';
import { hammingDistance } from './phash';

/** Union-Find พร้อม path compression + union by rank */
class UnionFind {
  private parent: Int32Array;
  private rank: Uint8Array;

  constructor(n: number) {
    this.parent = new Int32Array(n);
    for (let i = 0; i < n; i++) this.parent[i] = i;
    this.rank = new Uint8Array(n);
  }

  find(i: number): number {
    let root = i;
    while (this.parent[root] !== root) root = this.parent[root];
    while (this.parent[i] !== root) {
      const next = this.parent[i];
      this.parent[i] = root;
      i = next;
    }
    return root;
  }

  union(a: number, b: number): void {
    const ra = this.find(a);
    const rb = this.find(b);
    if (ra === rb) return;
    if (this.rank[ra] < this.rank[rb]) this.parent[ra] = rb;
    else if (this.rank[ra] > this.rank[rb]) this.parent[rb] = ra;
    else {
      this.parent[rb] = ra;
      this.rank[ra]++;
    }
  }
}

export const NEAR_DUPLICATE_DISTANCE = 6;

/**
 * จัดกลุ่มรูปคล้ายกัน (hamming ≤ 6) ด้วย union-find
 * แล้วมาร์กตัวแทนที่ composite สูงสุดของแต่ละกลุ่มเป็น isBest
 * (แก้ค่าใน records ตรงๆ)
 */
export function assignGroups(
  photos: PhotoRecord[],
  maxDistance: number = NEAR_DUPLICATE_DISTANCE,
): void {
  const n = photos.length;
  const uf = new UnionFind(n);
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      if (hammingDistance(photos[i].hash, photos[j].hash) <= maxDistance) {
        uf.union(i, j);
      }
    }
  }

  // root index -> groupId ที่นับต่อเนื่อง
  const groupIds = new Map<number, number>();
  const members = new Map<number, number[]>();
  for (let i = 0; i < n; i++) {
    const root = uf.find(i);
    if (!groupIds.has(root)) groupIds.set(root, groupIds.size);
    const gid = groupIds.get(root)!;
    photos[i].groupId = gid;
    let list = members.get(gid);
    if (!list) {
      list = [];
      members.set(gid, list);
    }
    list.push(i);
  }

  for (const list of members.values()) {
    let bestIdx = list[0];
    for (const i of list) {
      if (photos[i].composite > photos[bestIdx].composite) bestIdx = i;
    }
    for (const i of list) {
      photos[i].groupSize = list.length;
      photos[i].isBest = i === bestIdx;
    }
  }
}
