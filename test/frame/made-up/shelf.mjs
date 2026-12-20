// Only for tests: what the Worker keeps things in, to be asked from outside. One question as JSON, one answer.
import { store } from '../../../worker/store.mjs';

export { Shelf } from '../../../worker/store.mjs';
const hex = (b) => b && Buffer.from(b).toString('hex');
export default {
  async fetch(request, env) {
    if (request.method === 'GET') return Response.json({});
    const { does, key, text, how } = await request.json(),
      s = store(env);
    let r;
    if (does === 'get') {
      r = await s.get(key);
      r = r && { bytes: hex(r.bytes), tag: r.tag };
    } else if (does === 'all') r = (await s.all(key)).map((e) => ({ key: e.key, bytes: hex(e.bytes) }));
    else if (does === 'put') r = await s.put(key, Buffer.from(text), how);
    else if (does === 'delete') {
      await s.delete(key);
      r = null;
    }
    return Response.json({ r });
  },
};
