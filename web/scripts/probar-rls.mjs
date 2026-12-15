/**
 * Prueba de permisos "por la API": entra a Supabase igual que lo haría
 * alguien que copió la llave pública del navegador, con cada usuario y sin
 * sesión, y cuenta cuántas filas puede ver de cada tabla.
 *
 * Uso (desde la carpeta web/):
 *   node --env-file=.env.local scripts/probar-rls.mjs
 *
 * Pide las contraseñas al correr (no se guardan en ningún lado).
 * Solo LEE datos: no crea, cambia ni borra nada.
 */
import { createClient } from "@supabase/supabase-js";
import { createInterface } from "node:readline/promises";

const URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const KEY = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
if (!URL || !KEY) {
  console.error("Faltan NEXT_PUBLIC_SUPABASE_URL / NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY en .env.local");
  process.exit(1);
}

const USUARIOS = [
  { rol: "duena", email: "carmen@example.com" },
  { rol: "mostrador", email: "lupita@example.com" },
  { rol: "produccion", email: "tono@example.com" },
];

// Qué debe ver cada rol: "todo" = todas las filas que existen, 0 = ninguna,
// "propio" = solo lo suyo (una fila de usuarios, o sus ventas de hoy).
const ESPERADO = {
  usuarios:                 { duena: "todo", mostrador: 1, produccion: 1, anon: 0 },
  productos:                { duena: "todo", mostrador: "todo", produccion: "todo", anon: 0 },
  ventas:                   { duena: "todo", mostrador: "propio", produccion: 0, anon: 0 },
  detalle_ventas_mostrador: { duena: "todo", mostrador: "propio", produccion: 0, anon: 0 },
  encargos:                 { duena: "todo", mostrador: "todo", produccion: "todo", anon: 0 },
  insumos:                  { duena: "todo", mostrador: 0, produccion: "todo", anon: 0 },
  compras:                  { duena: "todo", mostrador: 0, produccion: 0, anon: 0 },
  clientes_mayoristas:      { duena: "todo", mostrador: 0, produccion: 0, anon: 0 },
  entregas_credito:         { duena: "todo", mostrador: 0, produccion: 0, anon: 0 },
  pagos_credito:            { duena: "todo", mostrador: 0, produccion: 0, anon: 0 },
  // Vistas (003): deben respetar RLS igual que las tablas
  entregas_con_saldo:       { duena: "todo", mostrador: 0, produccion: 0, anon: 0 },
  saldos_clientes:          { duena: "todo", mostrador: 0, produccion: 0, anon: 0 },
};
const TABLAS = Object.keys(ESPERADO);

async function contar(cliente) {
  const res = {};
  for (const t of TABLAS) {
    const { count, error } = await cliente.from(t).select("*", { count: "exact", head: true });
    res[t] = error ? 0 : (count ?? 0); // un error de permisos también es "no ve nada"
  }
  return res;
}

function nuevoCliente() {
  return createClient(URL, KEY, { auth: { persistSession: false, autoRefreshToken: false } });
}

const rl = createInterface({ input: process.stdin, output: process.stdout });
const conteos = {};

conteos.anon = await contar(nuevoCliente());

for (const u of USUARIOS) {
  const password = await rl.question(`Contraseña de ${u.email} (${u.rol}): `);
  const cliente = nuevoCliente();
  const { error } = await cliente.auth.signInWithPassword({ email: u.email, password });
  if (error) {
    console.error(`  No pudo entrar ${u.email}: ${error.message}`);
    process.exit(1);
  }
  conteos[u.rol] = await contar(cliente);
  await cliente.auth.signOut();
}
rl.close();

// La dueña ve todo, así que su conteo es el total real de cada tabla
const total = conteos.duena;
const roles = ["duena", "mostrador", "produccion", "anon"];
let fallas = 0;

console.log(`\n${"tabla".padEnd(26)}${roles.map((r) => r.padStart(12)).join("")}`);
for (const t of TABLAS) {
  let fila = t.padEnd(26);
  for (const r of roles) {
    const visto = conteos[r][t];
    const esp = ESPERADO[t][r];
    const ok =
      esp === "todo" ? visto === total[t] :
      esp === "propio" ? visto < total[t] || total[t] <= 1 :
      visto === esp;
    if (!ok) fallas++;
    fila += `${ok ? "  " : "✗ "}${visto}`.padStart(12);
  }
  console.log(fila);
}
console.log(fallas ? `\n✗ ${fallas} permiso(s) no coinciden con lo esperado.` : "\n✓ Cada rol ve exactamente lo que le corresponde.");
process.exit(fallas ? 1 : 0);
