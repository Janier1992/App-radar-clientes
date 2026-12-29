# Supabase (Fase 1)

1. Crea un proyecto en Supabase (región us-east-1 recomendada).
2. Aplica `migrations/0001_radar_init.sql` (SQL Editor, o `supabase db push`).
3. En Authentication → Providers deja activo «Email». Para empezar puedes desactivar «Confirm email».
4. Copia **Project URL** y la clave **anon/publishable** en `.env` (y en las variables de Vercel):
   `VITE_SUPABASE_URL=...` y `VITE_SUPABASE_ANON_KEY=...`
   La clave anon es pública por diseño; lo que protege los datos son las políticas RLS del esquema.
5. Sin esas variables la app sigue funcionando 100 % local.

Nunca pongas la clave `service_role` en el frontend.
