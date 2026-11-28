import { redirect } from 'next/navigation';
import { FormLogin } from './FormLogin';
import { Wordmark } from '@/components/Wordmark';
import { isDemo } from '@/lib/config';
import styles from './login.module.css';

export const metadata = { title: 'Entrar' };

export default function LoginPage() {
  if (isDemo) redirect('/');
  return (
    <main className={styles.login}>
      <div className={styles.caja}>
        <Wordmark size={32} />
        <p className="etiqueta" style={{ marginTop: '0.5rem' }}>
          // centro de mando
        </p>
        <h1 className={styles.titulo}>Entrar.</h1>
        <FormLogin />
      </div>
    </main>
  );
}
