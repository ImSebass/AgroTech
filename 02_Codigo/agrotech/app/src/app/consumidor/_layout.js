import { Stack } from 'expo-router';
import { opcionesEncabezado } from '../../componentes/encabezado';
import { CarritoProvider } from '../../carrito/CarritoContext';
import { useRetornoPagoEnFrio } from '../../pagos/useRetornoPagoEnFrio';

/** El carrito vive mientras dura la sesión del consumidor (se comparte entre catálogo, detalle y carrito). */
export default function ConsumidorLayout() {
  useRetornoPagoEnFrio();
  return (
    <CarritoProvider>
      <Stack screenOptions={opcionesEncabezado}>
        <Stack.Screen name="index" options={{ title: 'Catálogo' }} />
        <Stack.Screen name="producto/[id]" options={{ title: 'Producto' }} />
        <Stack.Screen name="carrito" options={{ title: 'Mi carrito' }} />
        <Stack.Screen name="pedidos" options={{ title: 'Mis pedidos' }} />
        <Stack.Screen name="pedido/[id]" options={{ title: 'Pedido' }} />
        <Stack.Screen name="chat/[id]" options={{ title: 'Chat del pedido' }} />
        <Stack.Screen name="mensajes" options={{ title: 'Mensajes' }} />
        <Stack.Screen name="cuenta" options={{ title: 'Mi cuenta' }} />
        <Stack.Screen name="perfil" options={{ title: 'Mi perfil' }} />
        <Stack.Screen name="privacidad" options={{ title: 'Privacidad y datos' }} />
        <Stack.Screen name="avisos" options={{ title: 'Avisos' }} />
        <Stack.Screen name="reportar" options={{ title: 'Reportar' }} />
        <Stack.Screen name="reportes" options={{ title: 'Mis reportes' }} />
        <Stack.Screen name="productor/[id]" options={{ title: 'Opiniones' }} />
        <Stack.Screen name="pago" options={{ title: 'Pago' }} />
      </Stack>
    </CarritoProvider>
  );
}
