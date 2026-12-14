import { useEffect, useState } from 'react';
import { AccessibilityInfo } from 'react-native';

/** true si la persona pidió «reducir movimiento» en su teléfono: el sistema de diseño quita entonces el escalado al tocar. */
export function useReducirMovimiento() {
  const [reducir, setReducir] = useState(false);
  useEffect(() => {
    let activo = true;
    AccessibilityInfo.isReduceMotionEnabled?.().then((v) => { if (activo) setReducir(Boolean(v)); }).catch(() => {});
    const sub = AccessibilityInfo.addEventListener?.('reduceMotionChanged', (v) => setReducir(Boolean(v)));
    return () => { activo = false; sub?.remove?.(); };
  }, []);
  return reducir;
}
