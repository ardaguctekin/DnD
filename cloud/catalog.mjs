// A Workers isolate may serve multiple tables. Do not share custom content.
import { AsyncLocalStorage } from 'node:async_hooks';
import { scopeData } from '../shared/data.js';
import { scopeMonsters } from '../shared/monsters.js';
export const catalogs = new AsyncLocalStorage();
function scoped(base, key) {
  const local = () => catalogs.getStore()?.[key];
  return new Proxy(base, {
    get(obj,k) { const extra=local(); return extra && Object.hasOwn(extra,k) ? extra[k] : obj[k]; },
    set(obj,k,value) {
      const extra=local();
      if (extra && String(k).startsWith('x_')) extra[k]=value;
      else obj[k]=value;
      return true;
    },
    ownKeys(obj) { return [...new Set([...Reflect.ownKeys(obj), ...Object.keys(local() || {})])]; },
    has(obj,k) { return k in obj || Object.hasOwn(local() || {},k); },
    getOwnPropertyDescriptor(obj,k) {
      return Object.getOwnPropertyDescriptor(local() || {},k) || Object.getOwnPropertyDescriptor(obj,k);
    }
  });
}
scopeData(scoped);
scopeMonsters(scoped);
export const emptyPack=()=>({ITEMS:{},ACTS:{},MONSTERS:{}});
