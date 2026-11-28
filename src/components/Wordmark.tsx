import styles from './Wordmark.module.css';

export function Wordmark({ size = 24, className }: { size?: number; className?: string }) {
  return (
    <span className={`${styles.wordmark} ${className ?? ''}`} style={{ fontSize: size }} translate="no">
      <span>getLucky</span>
      <span className={styles.parens}>()</span>
    </span>
  );
}
