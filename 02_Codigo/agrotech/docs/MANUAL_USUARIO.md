# AgroTech: manual de usuario

AgroTech conecta a los productores agrícolas de Norte de Santander con los consumidores para que vendan su cosecha sin
intermediarios.

A 15 de diciembre de 2026 la app se usa en demostración, con Expo Go en el teléfono y el servidor en el computador del equipo
(ver [`demo/DEMO_EXPO_GO.md`](demo/DEMO_EXPO_GO.md)). Las cuentas de la demostración son ficticias.

## 1. Entrar a la app

1. Abra AgroTech. En la bienvenida elija **Iniciar sesión** o **Crear cuenta**.
2. **Crear cuenta:** escriba sus datos, elija si es *productor* o *consumidor* y acepte el tratamiento de datos personales.
3. **¿Olvidó la contraseña?** Use **Recuperar** en la pantalla de inicio de sesión.
4. La app abre la sección de su rol. Si no hay conexión, la bienvenida le indica qué revisar.

## 2. Consumidor

| Quiero… | Dónde |
|---|---|
| Ver productos, buscar y filtrar por municipio, categoría o cercanía | Inicio (catálogo) |
| Ver la ficha de un producto o el perfil de su productor | Toque el producto o el nombre del productor |
| Comprar | Añada al **carrito**, revise y **confirme el pedido**. Elija pago contra entrega o en línea |
| Pagar en línea | Al confirmar se abre la página de pago. Después la app muestra el resultado; si no vuelve sola, pulse **Verificar pago** en el pedido |
| Seguir mis pedidos y cancelarlos mientras se pueda | **Pedidos** |
| Hablar con el productor | **Mensajes** o el chat del pedido |
| Calificar al productor | En un pedido entregado |
| Ver avisos (pedido aceptado, mensaje nuevo…) | **Avisos** |
| Reportar contenido inapropiado | **Reportar** desde el producto o el perfil |
| Editar mis datos, gestionar o suprimir mis datos personales | **Cuenta**, **Perfil** y **Privacidad** |

## 3. Productor

| Quiero… | Dónde |
|---|---|
| Publicar un producto con foto, precio, cantidad y municipio | **Publicar** |
| Editar, agotar o retirar una publicación | **Productos**, y después **Editar** |
| Atender pedidos (aceptar, preparar, despachar, entregar o cancelar) | **Pedidos**, y después el detalle del pedido |
| Ver mis ventas del mes y los productos más vendidos | **Ventas** |
| Hablar con el consumidor | **Mensajes** o el chat del pedido |
| Ver avisos de pedidos nuevos | **Avisos** (aparecen al instante) |
| Gestionar mi cuenta y mis datos personales | **Cuenta**, **Perfil** y **Privacidad** |

## 4. Administrador

| Quiero… | Dónde |
|---|---|
| Ver el resumen (reportes abiertos, productores por verificar) | **Panel** |
| Revisar un reporte y decidir | **Reportes**, y después el detalle |
| Ver, verificar o suspender usuarios | **Usuarios** |
| Atender solicitudes de supresión de datos | **Supresiones** |
| Consultar las acciones registradas | **Bitácora** |

## 5. Sin conexión

En el campo la señal se pierde. La app muestra un indicador de conexión, guarda las operaciones («Pendiente por
sincronizar») y las envía cuando vuelve la señal, sin duplicarlas.

En la demostración con Expo Go esa copia local dura solo mientras la app está abierta.

## 6. Preguntas frecuentes

| Pregunta | Respuesta |
|---|---|
| «No hay conexión con el servidor» | Compruebe que el teléfono y el computador estén en la misma Wi-Fi y que la demostración esté en marcha |
| ¿Se cobra dinero real? | No. En la demostración el pago es simulado y no mueve dinero |
| ¿Dónde están mis datos? | En la base de datos de la demostración, que se borra al detenerla |
