'use client';

import { useActionState } from 'react';
import { useFormStatus } from 'react-dom';
import { iniciarSesion } from '@/lib/actions';

function Boton() {
  const { pending } = useFormStatus();
  return (
    <button type="submit" className="btn btn--negro" disabled={pending}>
      {pending ? 'Entrando…' : 'Entrar'}
    </button>
  );
}

export function FormLogin() {
  const [r, accion] = useActionState(iniciarSesion, {});
  return (
    <form action={accion} className="form">
      <div className="campo">
        <label htmlFor="email">mail</label>
        <input id="email" name="email" type="email" autoComplete="email" required />
      </div>
      <div className="campo">
        <label htmlFor="password">contraseña</label>
        <input id="password" name="password" type="password" autoComplete="current-password" required />
      </div>
      {r.error && (
        <p className="aviso aviso--error" role="alert">
          {r.error}
        </p>
      )}
      <Boton />
    </form>
  );
}
