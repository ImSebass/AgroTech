import { useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { Redirect, useLocalSearchParams } from 'expo-router';
import { idTransaccionValido, pagoEnCurso } from '../../pagos/resultadoPago';
import { colores } from '../../tema/tema';

/**
 * AT-05-001 · Enlace de retorno agrotech://consumidor/pago?id=<transacción> (Wompi → /pagos/retorno del backend → app).
 * Solo existe con una sesión de consumidor (grupo protegido). Si llega fuera de la sesión del navegador (p. ej. con la
 * app cerrada), lleva al pedido cuyo pago estaba en curso para que el backend verifique la transacción.
 * El enlace por sí solo no cambia nada.
 */
export default function RetornoPago() {
  const { id } = useLocalSearchParams();
  const [destino, setDestino] = useState(null);

  useEffect(() => {
    let activo = true;
    (async () => {
      const idPedido = await pagoEnCurso().catch(() => null);
      const tx = idTransaccionValido(Array.isArray(id) ? id[0] : id);
      if (!activo) return;
      setDestino(idPedido ? `/consumidor/pedido/${idPedido}${tx ? `?tx=${tx}` : ''}` : '/consumidor/pedidos');
    })();
    return () => { activo = false; };
  }, [id]);

  if (!destino) {
    return (
      <View style={styles.centro} accessibilityLabel="Volviendo del pago">
        <ActivityIndicator size="large" color={colores.primario} />
      </View>
    );
  }
  return <Redirect href={destino} />;
}

const styles = StyleSheet.create({
  centro: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colores.fondo },
});
