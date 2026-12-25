// Tiny in-memory stand-in for the handful of Mongo operations the simulator
// and unit tests use. No external database needed for `node --test`.
let idCounter = 0;

function same(a, b) {
  if (a === b) return true;
  if (a && b && typeof a === 'object' && typeof b === 'object' && a.toString() === b.toString()) return true;
  return false;
}

function matches(doc, filter = {}) {
  return Object.entries(filter).every(([key, wanted]) => {
    const actual = doc[key];
    if (wanted && typeof wanted === 'object' && !(wanted instanceof Date) && !wanted._bsontype) {
      if ('$gt' in wanted && !(actual > wanted.$gt)) return false;
      if ('$lt' in wanted && !(actual < wanted.$lt)) return false;
      if ('$in' in wanted && !wanted.$in.some((v) => same(actual, v))) return false;
      if ('$ne' in wanted && same(actual, wanted.$ne)) return false;
      return true;
    }
    return same(actual, wanted);
  });
}

function applyUpdate(doc, update) {
  Object.assign(doc, update.$set ?? {});
}

class FakeCursor {
  constructor(docs) { this.docs = docs; }
  sort(spec = {}) {
    const [[field, dir] = []] = Object.entries(spec);
    if (field) {
      this.docs = [...this.docs].sort((a, b) => {
        const x = a[field]; const y = b[field];
        if (same(x, y)) return 0;
        return (x > y ? 1 : -1) * (dir === -1 ? -1 : 1);
      });
    }
    return this;
  }
  limit(n) { this.docs = this.docs.slice(0, n); return this; }
  project() { return this; }
  async toArray() { return this.docs.map((d) => ({ ...d })); }
  async next() { return this.docs.length ? { ...this.docs[0] } : null; }
}

export function createFakeDb() {
  const tables = new Map();
  const docsFor = (name) => {
    if (!tables.has(name)) tables.set(name, []);
    return tables.get(name);
  };

  return {
    collection(name) {
      const docs = docsFor(name);
      return {
        async insertOne(doc) {
          if (name === 'balls' && docs.some((d) => d.matchId === doc.matchId && d.seq === doc.seq)) {
            throw Object.assign(new Error('duplicate'), { code: 11000 });
          }
          if (name === 'predictions' && docs.some((d) => ['matchId', 'cycle', 'innings', 'over', 'userId']
            .every((k) => same(d[k], doc[k])))) {
            throw Object.assign(new Error('duplicate'), { code: 11000 });
          }
          const copy = { ...doc, _id: doc._id ?? `id${++idCounter}` };
          docs.push(copy);
          return { insertedId: copy._id };
        },
        async findOne(filter) {
          const found = docs.find((d) => matches(d, filter));
          return found ? { ...found } : null;
        },
        find(filter = {}) {
          return new FakeCursor(docs.filter((d) => matches(d, filter)));
        },
        async updateOne(filter, update, options = {}) {
          const found = docs.find((d) => matches(d, filter));
          if (found) { applyUpdate(found, update); return { modifiedCount: 1 }; }
          if (options.upsert) {
            const fresh = { ...filter, ...(update.$setOnInsert ?? {}) };
            applyUpdate(fresh, update);
            docs.push(fresh);
            return { upsertedCount: 1 };
          }
          return { modifiedCount: 0 };
        },
        async deleteMany(filter) {
          const keep = docs.filter((d) => !matches(d, filter));
          const removed = docs.length - keep.length;
          docs.length = 0;
          docs.push(...keep);
          return { deletedCount: removed };
        },
        async bulkWrite(ops) {
          for (const op of ops) {
            const u = op.updateOne;
            if (u) await this.updateOne(u.filter, u.update);
          }
          return { ok: 1 };
        },
      };
    },
  };
}
