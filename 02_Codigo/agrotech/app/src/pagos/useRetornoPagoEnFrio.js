import { useEffect } from 'react';
import { router } from 'expo-router';
import * as Linking from 'expo-linking';
import { idTransaccionDeUrlInicial, pagoEnCurso } from './resultadoPago';

// La URL de arranque se atiende una sola vez por ejecución de la app.
let urlInicialAtendida = false;

/** Solo pruebas. */
export function reiniciarUrlInicialParaPruebas() {
  urlInicialAtendida = false;
}

/**
 * AT-05-001 · Arranque en frío por el enlace de retorno de Wompi (agrotech://consumidor/pago?id=…):
 * mientras se lee la sesión el grupo /consumidor no existe y el enlace se pierde. Al montarse el grupo se recupera la
 * URL de arranque y, si había un pago en curso, se abre ese pedido para que el backend verifique la transacción.
 * El enlace no decide nada: solo aporta el id que el backend consulta en Wompi.
 */
export function useRetornoPagoEnFrio() {
  useEffect(() => {
    if (urlInicialAtendida) return undefined;
    urlInicialAtendida = true;
    let activo = true;
    (async () => {
      const tx = idTransaccionDeUrlInicial(await Linking.getInitialURL().catch(() => null));
      if (!tx) return;
      const idPedido = await pagoEnCurso().catch(() => null);
      if (activo && idPedido) router.push(`/consumidor/pedido/${idPedido}?tx=${tx}`);
    })();
    return () => { activo = false; };
  }, []);
}
