// Paleta categórica para gráficos. Validada sobre el fondo crema (#F7F1E3) con
// el validador de la guía de visualización: separación para daltonismo OK.
// Tiene contraste bajo contra el fondo, así que siempre va con etiquetas o tabla.
export const SERIES = ['#eb6834', '#2a78d6', '#eda100', '#1baf7a', '#6250d6', '#e87ba4'];

/**
 * El color sigue a la app, no a su posición en una lista filtrada:
 * se asigna por orden de creación. Más de 6 apps -> "otras" en gris.
 */
export function colorDeApp(appId: string, todas: { id: string }[]) {
  const i = todas.findIndex((a) => a.id === appId);
  return i >= 0 && i < SERIES.length ? SERIES[i] : '#8a8170';
}
