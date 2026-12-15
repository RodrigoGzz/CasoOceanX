# La Espiga Dorada

Sistema para la Panadería La Espiga Dorada: ventas de mostrador, encargos de pasteles, clientes de crédito, insumos y compras. Reemplaza el Excel, la libreta y el WhatsApp con los que operaba.

Hecho con Next.js 16 (React + TypeScript), Supabase (PostgreSQL + Auth) y desplegado en Vercel.

## Roles

| Rol | Qué puede hacer |
|---|---|
| Dueña | Todo: resumen de ventas, crédito, compras, encargos, insumos y producción |
| Mostrador | Capturar sus ventas del día y registrar encargos |
| Producción | Ver qué pasteles salen hoy y mañana, y actualizar el conteo de insumos |

Los permisos se aplican en la base de datos con RLS, no solo en las pantallas.

## Estructura

```
Excel_limpio.py          Limpia el Excel original y genera CSVs para Supabase
supabase/migrations/     SQL de la base de datos, en orden (001 a 004)
web/                     La aplicación Next.js
  src/app/login/         Inicio de sesión
  src/app/(panel)/       Una carpeta por sección (ventas, encargos, credito, ...)
  src/lib/auth/          Sesión, roles y permisos
  src/lib/supabase/      Conexión a Supabase
  src/proxy.ts           Manda a /login a quien no tiene sesión
  scripts/probar-rls.mjs Prueba de permisos por la API
```

## Cómo levantarlo

1. **Datos:** `python Excel_limpio.py` genera `csv_supabase/` y `reporte_limpieza.txt`. Importa los CSV en Supabase en el orden de su número.
2. **Usuarios:** créalos en Supabase > Authentication con los mismos correos de la tabla `usuarios`.
3. **Base de datos:** corre en el SQL Editor las migraciones `001` a `004`, en orden.
4. **App:**
   ```
   cd web
   npm install
   npm run dev
   ```
