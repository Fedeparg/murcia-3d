// Buscador de direcciones sobre app/data/lugares.json (calles y portales reales). Se carga la primera vez que hace falta, no al arrancar.
const TIPOS = { c: 'calle', cl: 'calle', cll: 'calle', calles: 'calle', av: 'avenida', avd: 'avenida', avda: 'avenida', avenid: 'avenida', pza: 'plaza', plz: 'plaza', pz: 'plaza', pl: 'plaza', plza: 'plaza', ctra: 'carretera', crta: 'carretera', cra: 'carretera', cno: 'camino', cmno: 'camino', cm: 'camino', po: 'paseo', pso: 'paseo', ps: 'paseo', trv: 'travesia', trva: 'travesia', tr: 'travesia', gta: 'glorieta', glta: 'glorieta', rda: 'ronda', urb: 'urbanizacion', bo: 'barrio', bda: 'barriada', psje: 'pasaje', pje: 'pasaje', cjon: 'callejon' };
const ABREV = { sta: 'santa', sto: 'santo', s: 'san', dr: 'doctor', dra: 'doctora', gral: 'general', prof: 'profesor', ing: 'ingeniero', alc: 'alcalde', arq: 'arquitecto', ntra: 'nuestra', sra: 'senora', sr: 'senor', ma: 'maria', fco: 'francisco', univ: 'universidad', umu: 'universidad murcia espinardo', est: 'estacion', pto: 'puente', ptte: 'presidente', hnos: 'hermanos', dn: 'don', d: 'don' };
const VIA = new Set(['calle', 'avenida', 'plaza', 'carretera', 'camino', 'paseo', 'travesia', 'glorieta', 'ronda', 'urbanizacion', 'barrio', 'barriada', 'pasaje', 'callejon', 'calleja', 'carril', 'senda', 'vereda', 'rambla', 'alameda', 'diseminados', 'prolongacion', 'aldea', 'acceso', 'cuesta']), NADA = new Set(['de', 'del', 'la', 'las', 'el', 'los', 'y', 'e', 'a', 'al', 'en', 'o', 'n', 'no', 'num', 'numero', 'espana', '']);
export const llano = s => String(s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const trozos = s => llano(s).replace(/\bc\/\s*/g, 'calle ').replace(/\bp[ºª°]\s*/g, 'paseo ').replace(/\bn[ºª°]\s*/g, ' ').replace(/[ºª°]/g, ' ').split(/[^a-z0-9]+/).filter(Boolean);
/** palabras con peso de un nombre: sin artículos y con las abreviaturas desplegadas */
function palabras(s) { const T = trozos(s), o = []; T.forEach((t, i) => { const x = TIPOS[t] && T.length > 1 && (i === 0 || t.length > 2) ? TIPOS[t] : ABREV[t] && (T.length > 1 || t === 'umu') ? ABREV[t] : t; for (const p of x.split(' ')) if (!NADA.has(p)) o.push(p); }); return o; }
/** distancia de edición con tope (una letra de más, de menos, cambiada o dos traspuestas) */
function dista(a, b, tope) {
  if (Math.abs(a.length - b.length) > tope) return 9; let p = null, u = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) { const v = [i]; let m = i; for (let j = 1; j <= b.length; j++) { let c = Math.min(v[j - 1] + 1, u[j] + 1, u[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); if (p && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) c = Math.min(c, p[j - 2] + 1); v[j] = c; if (c < m) m = c; } if (m > tope) return 9; p = u; u = v; } return u[b.length];
}
/** parecido de una palabra escrita con otra del callejero: 1 igual, 0 nada */
function parecido(q, n, ultima) { if (q === n) return 1; if (/^\d/.test(q) || /^\d/.test(n)) return 0; if (n.startsWith(q) && (q.length > 2 || (ultima && q.length > 1))) return .8 + .15 * q.length / n.length; const t = q.length > 7 ? 2 : q.length > 3 ? 1 : 0; if (!t) return 0; const d = dista(q, n, t); return d <= t ? .86 - .1 * d : 0; }
const guapo = z => z.split(' o ')[0].trim(), limpia = n => n.replace(/^Diseminados\s+(?=\S)/i, '').replace(/^[^,]{3,14},\s*(?=\S+\s)/, '').replace(/^Av\.\s/, 'Avenida ').replace(/^C\.\s/, 'Calle ').replace(/^[a-zà-ú]/, c => c.toUpperCase());

let D = null, espera = null;
function prepara(j) {
  const Z = (j.zonas || []).map(z => ({ n: guapo(z), p: palabras(z) })), L = []; for (const [n, x, y] of j.sitios || []) L.push({ n, z: '', zp: [], x, y, N: null, sitio: true });
  for (const [n, z, x, y, N] of j.calles || []) L.push({ n: limpia(n), z: Z[z]?.n || '', zp: Z[z]?.p || [], x, y, N });
  for (const e of L) { const p = palabras(e.n); e.via = p.length > 1 && VIA.has(p[0]) ? p[0] : ''; e.p = e.via ? p.slice(1) : p; } return L;
}
/** baja el índice (una sola vez); conviene llamarlo al enfocar el campo */
export function carga() { return espera ||= fetch(new URL('../data/lugares.json', import.meta.url)).then(r => { if (!r.ok) throw 0; return r.json(); }).then(j => { D = prepara(j); }).catch(() => { espera = null; throw new Error('No se ha podido leer el callejero'); }); }

/** buscar('c/ mayor 5, espinardo') → lista de {nombre, detalle (barrio), aviso (si no está ese número), x, y, exacto, calle}, de más a menos parecido; vacía si no existe */
export async function buscar(texto, max = 8) {
  await carga(); const s = String(texto || '').slice(0, 120).replace(/\b30\d{3}\b/g, ' '), T = palabras(s); if (!T.length || T.every(t => VIA.has(t))) return []; let num = null; if (T.length > 1 && !VIA.has(T[0]) && T[0].length > 3) for (const v of VIA) if (dista(T[0], v, 1) <= 1) { T[0] = v; break; } // «calel», «avenda»
  // el número: el último suelto que no forme parte del nombre («Calle Mayor 5, bajo», «plaza 2 de mayo, 7»)
  const M = [...llano(s).matchAll(/(?:^|[\s,ºª°.])(\d{1,4})\s?([a-z])?(?=$|[\s,.])/g)]; if (M.length && T.length > 1) { const m = M[M.length - 1]; num = { t: m[1] + (m[2] || ''), n: +m[1], l: m[2] || '' }; }
  const una = (Q, nu) => {
    const via = Q.length > 1 && VIA.has(Q[0]) ? Q[0] : '', q = via ? Q.slice(1) : Q, R = []; if (!q.length) return R;
    for (const e of D) {
      let t = 0, k = 0, zona = 0, ex = true, ok = true; const u = new Set();
      for (let i = 0; i < q.length && ok; i++) {
        let b = 0, bi = -1; e.p.forEach((n, j) => { if (u.has(j)) return; const v = parecido(q[i], n, i === q.length - 1); if (v > b) { b = v; bi = j; } }); if (b >= .65) { u.add(bi); t += b; k++; if (b < 1) ex = false; continue; }
        let z = 0; for (const n of e.zp) z = Math.max(z, parecido(q[i], n, i === q.length - 1)); if (z >= .65) { zona++; k++; t += z * .9; continue; } if (q[i] !== 'murcia') ok = false;
      }
      if (!ok || !u.size) continue; const falta = e.p.length - u.size; if (falta) ex = false; let v = t / Math.max(1, k) - .3 * falta / e.p.length + (falta ? 0 : .15) + (e.sitio ? .1 : 0) + (zona ? .05 : 0);
      if (via) { if (e.via === via) v += .1; else { v -= .12; ex = false; } } else if (e.via === 'calle') v += .02; if (v >= .55) R.push({ e, v, ex, nu });
    } return R;
  };
  let R = []; if (num) { let j = T.lastIndexOf(String(num.n)); if (j < 0) j = T.lastIndexOf(num.t); if (j > 0) { const Q = T.slice(); Q.splice(j, 1); if (num.l && Q[j] === num.l) Q.splice(j, 1); R = una(Q, num); } } R.push(...una(T, null)); // también por si el número es parte del nombre
  for (const r of R) { r.v -= Math.hypot(r.e.x - 900, r.e.y - 300) / 2e5; if (r.nu && r.e.N?.length) r.v += r.e.N.some((n, i) => i % 3 === 0 && String(n).toLowerCase() === r.nu.t) ? .1 : .04; }
  R.sort((a, b) => b.v - a.v); const sal = [], vis = new Set(), tope = R.length ? R[0].v - .45 : 0;
  for (const { e, v, ex, nu } of R) {
    if (v < tope) break; const c = llano(e.n + '|' + e.z); if (vis.has(c)) continue; vis.add(c); let { x, y } = e, nombre = e.n, exacto = ex, aviso = '', d = e.z || (e.sitio ? 'Lugar conocido' : 'Murcia');
    if (nu) {
      let b = null, bd = 1e9; const N = e.N || []; for (let i = 0; i < N.length; i += 3) { const t = String(N[i]).toLowerCase(), m = parseInt(t); if (t === nu.t) { b = i; bd = 0; break; } if (Number.isFinite(m)) { const k = Math.abs(m - nu.n) + (m % 2 === nu.n % 2 ? 0 : .5) + .2; if (k < bd) { bd = k; b = i; } } }
      if (b !== null) { x += N[b + 1]; y += N[b + 2]; nombre += ' ' + N[b]; } if (bd) { exacto = false; aviso = b === null ? 'Esa calle no tiene números; te dejo a la mitad' : `No encuentro el ${nu.t}; te dejo en el ${N[b]}`; }
    }
    sal.push({ nombre, detalle: d, aviso, x, y, exacto, calle: e.n }); if (sal.length >= max) break;
  } return sal;
}
