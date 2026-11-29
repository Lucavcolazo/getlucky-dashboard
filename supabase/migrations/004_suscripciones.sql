-- getLucky() · 004 · suscripciones mensuales con licencia
-- Ejecutalo una vez en Supabase > SQL Editor, después de 003. Se puede volver a correr.
--
-- Las apps mensuales (como Caja) usan la misma licencia que las de pago único, en
-- core.licencias. Mientras la suscripción está al día, la licencia está 'activa'; si se
-- pausa o se cancela en Mercado Pago, pasa a 'vencida' (la app deja de dejar entrar, pero
-- los datos de la persona quedan guardados). Si vuelve a pagar, se reactiva.
-- El pago_id de esas licencias es 'suscripcion:<id de la suscripción de Mercado Pago>'.

alter table core.licencias drop constraint if exists licencias_estado_valido;
alter table core.licencias
  add constraint licencias_estado_valido check (estado in ('activa', 'reembolsada', 'vencida'));
