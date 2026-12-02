# Manos en cuadro

Laboratorio independiente de la práctica 5.1 para la unidad 1, Máquina de carga. Empieza desarmado, en simulación por número de dedos. También incluye el modo de inclinación y pinza con calibración. La cámara se procesa en el navegador. Los modelos, WebAssembly y recursos de los efectos se incluyen en el proyecto.

## Probar en Windows

Desde la carpeta del repositorio, ejecuta `py servir.py` y abre [el laboratorio local](http://127.0.0.1:5500/). Usa **Iniciar cámara** y concede permiso. El puerto 5500 coincide con un origen de desarrollo previsto en CONTROL 4.3. El servidor incluido fija el tipo MIME de JavaScript porque en este equipo el servidor genérico de Python entregaba los módulos como texto plano. Si el servidor ya está abierto, basta con visitar la dirección.

Usa un navegador moderno con WebGL2, WebAssembly y cámara, en localhost o HTTPS. Para ejecutar la aplicación basta Python 3. Para las pruebas automatizadas se usó Node 24. La demostración local funciona sin acceso a AWS ni a un CDN.

### Acceso para evaluación

- [Práctica 5.1](https://practica-5-1-cv-iot-tan.vercel.app/). Pulsa **Iniciar cámara**, abre las dos manos y después muestra de uno a ocho dedos. Los efectos empiezan apagados. **Ver comandos** muestra la guía ilustrada.
- Para verificar REST/WSS abre **Conectar con AWS** e inicia sesión con el comprador de la unidad 1. Comprueba **API Disponible**, **WSS Abierto** y **RDS Verificada**. Con la ESP desconectada, habilita el envío, muestra ambas manos abiertas y cierra los dos puños para comprobar **DETENER**. AWS requiere la unidad física conectada para aceptar los otros movimientos. Esos gestos se prueban en modo local durante esta práctica.
- Para observar el historial real desde otra computadora, inicia sesión con la cuenta del comprador en [CONTROL IoT](https://bauliere.github.io/vehiculo_Iot/) y abre **Monitoreo**. Los ensayos locales de la práctica aparecen en el registro del laboratorio.

### WSS real en Postman

Conserva la ESP y el carrito desconectados. Crea una petición **New → WebSocket** con esta URL:

```text
wss://vehiculo-iot.34-225-114-88.sslip.io/ws/vehiculos/1
```

Antes de pulsar **Connect**, configura estos encabezados en **Headers**.

| Encabezado | Valor |
| --- | --- |
| Origin | `https://practica-5-1-cv-iot-tan.vercel.app` |
| Sec-WebSocket-Protocol | `iot.v1, auth.<token>` |

Sustituye `<token>` por el token de `POST /plataforma/sesion` de un comprador autorizado para la unidad 1. Al conectar, espera `estado_inicial` y `canal_control`. El campo `dispositivo` debe ser `false`. El estado inicial puede decir DETENER y refleja el estado anterior. Para la evidencia de una orden nueva busca `movimiento_individual` y correlaciónalo con su respuesta REST.

### Efectos

| Gesto | Resultado | Salida |
|---|---|---|
| Forma una L con el índice y el pulgar de **cada** mano. Separa las manos como un marco durante 220 ms. | El video adquiere falso color dentro del cuadrilátero y sigue los cuatro dedos. Empieza el audio original de Lacsarel. | Deshaz el marco o retira las manos. Hay 320 ms de tolerancia. |
| Junta pulgar e índice de la mano izquierda durante dos segundos. | Sandevistan fija un recuadro, congela el exterior y estampa siluetas de color sobre verde. Muévete dentro del recuadro. Tu figura en vivo queda delante. | Termina a los 9 s. Puedes interrumpirlo con Esc, Detener o dos puños. |
| Muestra la palma levantada de frente, con los cuatro dedos largos extendidos y juntos, y el pulgar extendido pegado al índice, durante 360 ms. | Meimei se coloca del lado de la mano levantada. Suena el MP3 navideño y cae nieve cuadrada lentamente. | Baja la mano, separa los dedos o usa Detener. |

La pinza izquierda activa el efecto. En el modo de inclinación, la pinza derecha controla el sonido cuando la izquierda está neutral. El contador vuelve a cero al separar los dedos o perder el seguimiento. Si aparece el índice de la otra mano, los dos índices delimitan la diagonal del recuadro. **Efectos desactivados** permite activar los efectos. **Sonido activo** los silencia.

### Control por número de dedos

Mantén ambas manos visibles y suma sus dedos extendidos. El pulgar cuenta cuando está separado. Sostén la postura al menos 250 ms. Nueve o diez dedos corresponden a neutral. Dos puños, **Detener** o **Esc** tienen prioridad inmediata.

| Dedos | Movimiento |
|---|---|
| 1 | Avanzar |
| 2 | Retroceder |
| 3 | Girar a la izquierda |
| 4 | Girar a la derecha |
| 5 | Subir caja |
| 6 | Bajar caja |
| 7 | Alternar luces |
| 8 | Alternar sonido |
| 0 con ambos puños | Detener |

### Control por inclinación y pinza

El enunciado remite a unas reglas de negocio, pero en los textos recibidos no figura la correspondencia completa. Esta es una propuesta local, reemplazable en `js/gesture-engine.js`. Los nombres provienen del cliente CONTROL existente. Los valores numéricos del catálogo se resuelven en cada conexión.

Selecciona **Inclinación y pinza** en **Gestos de control**. Pulsa **Iniciar cámara** y después **Calibrar**. Tienes 15 segundos para levantar la izquierda abierta y la derecha en puño. Mantén la postura quieta hasta ver **Calibrada**. Si las etiquetas están invertidas, activa **Intercambiar manos** y repite. Cada mano tiene 21 puntos. El espejo se aplica al video y al dibujo juntos.

| Mano izquierda | Mano derecha | Símbolo |
|---|---|---|
| Inclinar hacia la cámara / hacia atrás | Puño | AVANZAR / RETROCEDER |
| Inclinar hacia la izquierda / derecha del usuario | Puño | GIRAR_IZQUIERDA / GIRAR_DERECHA |
| Neutral abierta | Índice / índice y medio | SUBIR_CAJA / BAJAR_CAJA |
| Neutral abierta | Índice, medio y anular | ALTERNAR_LUCES |
| Neutral abierta | Contacto pulgar–índice | ALTERNAR_SONIDO |
| Puño | Puño | DETENER inmediato |

La inclinación lateral se mide sobre el vector muñeca–MCP medio (0→9). La inclinación en profundidad usa los landmarks 3D. Los ángulos se restan de la postura neutral. Entrada a 24° y salida a 15°. Para la pinza usamos distancia 4–8 dividida entre la longitud 0–9, compensando la relación de aspecto. Cierre a 0.30 o menos y apertura a 0.54 o más. La extensión de los otros dedos usa ángulos en las articulaciones y distancia a la muñeca. La orientación y separación de los dedos añaden las condiciones de Meimei. Los umbrales temporales y de inclinación se ajustan en `js/config.js`.

## Código y procedencia

| Archivo | Responsabilidad |
|---|---|
| `index.html`, `css/styles.css`, `js/ui.js` | Visor en espejo, estado, controles de teclado y consola limitada a 30 entradas. |
| `js/camera.js`, `js/hand-tracker.js` | Captura con audio del micrófono desactivado, modelos VIDEO, hasta dos manos y máscara de persona. |
| `js/gesture-engine.js`, `js/command-controller.js` | Geometría independiente del DOM, calibración, arbitraje y filtro temporal de órdenes. |
| `js/effect-gestures.js`, `js/effect-renderer.js` | Activación, duración, audio y composición de los tres efectos en Canvas. |
| `js/api-client.js`, `js/catalog.js`, `js/ws-client.js`, `js/remote-control.js` | Contrato REST, catálogo, conexión WSS y ciclo de vida de una solicitud. |
| `js/app.js`, `js/config.js` | Pantalla unificada con simulación local, ciclo de cámara, conexión voluntaria, diagnóstico y configuración de la unidad. |

**Base adaptada.** Google AI Edge proporciona ejemplos web de inicialización, seguimiento de manos, dibujo de landmarks y segmentación. Se adaptaron las dos tareas a módulos ES, un flujo de cámara compartido, recursos locales y un compositor de efectos. El ciclo sólo procesa fotogramas nuevos y limita la inferencia de manos a 25 Hz. La segmentación se ejecuta durante Sandevistan. Se conservó la licencia Apache 2.0 en `LICENSE-mediapipe.txt`. [Repositorio en la revisión utilizada](https://github.com/google-ai-edge/mediapipe-samples-web/tree/776b1878bd972de5ec85f96a4588cba840f5a1cc/src/workers)

**Referencia del efecto.** El proyecto de Taherezio implementa una estela Sandevistan para cámara en TouchDesigner con NVIDIA RTX/CUDA. Para esta práctica la congelación, el recorte y el ciclo de color se implementaron en Canvas sobre la máscara de MediaPipe siguiendo el segundo video del usuario. [Proyecto TouchDesigner](https://github.com/Taherezio/Sandevistan-Cyberpunk-Edgerunners-effect-TouchDesigner)

**Versiones.** `@mediapipe/tasks-vision@0.10.22-rc.20250304` aporta el módulo de visión y los WASM con y sin SIMD. Los modelos de Google son float16, revisión 1. La interfaz usa Bootstrap Reboot 5.3.3 y CSS del laboratorio. Las referencias de pantalla se extrajeron de los dos MP4 aportados. `Lacsarel.mpeg` contiene MP3 y se conservó byte por byte como `lacsarel.mp3`. [Modelo de manos](https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task) · [Modelo de segmentación](https://storage.googleapis.com/mediapipe-models/image_segmenter/selfie_segmenter/float16/1/selfie_segmenter.tflite)

## Contrato para el otro chat

Se consultó en sólo lectura el código local de `vehiculo_iot`, revisión `3613bdcd352d229938c1b826a3e27f6042e9ed87`. Se reutilizaron su catálogo, validación de errores y cliente WSS. El laboratorio inicia una sesión mediante `POST /plataforma/sesion`. Mantiene el token temporal en memoria y vacía el campo de contraseña al enviar el formulario. El registro omite el token y el canal.

| Operación | Contrato encontrado en CONTROL 4.3 |
|---|---|
| Salud API | GET `/health`. Se espera `status: "ok"`. |
| Diagnóstico RDS | GET `/health/rds`. Se muestra «Verificada» sólo con `status: "ok"` y `database: "RDS"`. |
| Unidad y catálogo | GET `/vehiculos/1` para inspección. El laboratorio carga GET `/vehiculos/1/comandos` y valida pertenencia, actividad, IDs y nombres. |
| Canal | WSS `/ws/vehiculos/1`, subprotocolos `iot.v1` y `auth.<token>`. El evento `canal_control` entrega `canal` y `dispositivo`. Un evento `dispositivo` actualiza ese estado. |
| Movimiento | POST `/vehiculos/1/movimientos`, cabeceras `Authorization: Bearer <token>` y `X-IoT-Channel: <canal>`. Cuerpo `{"id_comando": <id activo>, "origen": "API"}`. |
| Aceptación | El contrato prevé HTTP 200 y devuelve `id_vehiculo`, `id_comando`, `origen`, `mensaje` y `estado`. Se comprueba también el código devuelto en el estado. |
| Evento | `movimiento_individual` con `timestamp`, `id_vehiculo`, `id_comando`, `codigo`, `comando`, `origen` y `estado`. Se filtra por unidad, tipo y catálogo. La coincidencia por orden y hora es orientativa porque el contrato carece de ID único de solicitud. |

`id_comando` identifica el registro que requiere el POST. `codigo` es el valor operativo que aparece en estado y eventos. El registro distingue candidato, solicitud, respuesta HTTP y mensaje WSS.

**Validación en AWS.** Se confirmó el catálogo autenticado de nueve comandos y se abrió WSS tanto en Vercel como en un observador independiente. La unidad indicó dispositivo desconectado. Una solicitud de prueba **DETENER** obtuvo HTTP 200 y el mismo evento apareció en ambos canales. Este ensayo se realizó sin webcam. El backend 4.3 requiere un dispositivo conectado para los demás movimientos. Por la restricción de hardware de esta práctica, se verifican los gestos y esos movimientos con simulación. [Swagger](https://vehiculo-iot.34-225-114-88.sslip.io/docs)

### Comportamiento de control

- La simulación comienza desarmada. Un gesto visual tiene prioridad sobre la conducción y desarma el envío. Para volver a conducir, recupera la postura neutral y arma manualmente.
- El envío requiere cámara, calibración, API y catálogo válidos, canal WSS y unidad indicada como desconectada. El operador debe habilitarlo y volver a la postura neutral.
- El filtro espera 250 ms, evita repeticiones y da prioridad a DETENER. Tras 200 ms de pérdida o ambigüedad durante una orden activa, solicita STOP y desarma. En un cambio sostenido de dirección, intercala STOP.
- El cierre de la cámara, la pestaña oculta, un fallo de red, HTTP o WSS y la conexión del dispositivo desarman el control. Sólo se intenta STOP si había envío habilitado. Las respuestas antiguas se descartan. El cliente WSS aplica espera creciente con un máximo de 30 s entre intentos. El rearme es manual.
- La recepción de HTTP o WSS acredita actividad del servicio. La detención física futura requiere un watchdog en el dispositivo.

## Pruebas reproducibles

Con Node 24, `npm test` ejecuta las pruebas de geometría, filtros y contratos. Para la prueba de navegador, deja `py servir.py` ejecutándose y usa otra terminal en el repositorio.

```powershell
npm ci
npx playwright install chromium
node tests/browser.mjs
```

La prueba usa un flujo de cámara virtual construido con fotografías de HaGRID. Ejecuta MediaPipe, Canvas y los reproductores de audio del navegador. Guarda capturas en `test-results/`. Sólo esta prueba necesita descargar la lámina de fotografías. Su segunda fase intercepta REST y WSS en Playwright. [Lámina de pruebas HaGRID](https://github.com/hukenovs/hagrid/blob/1f2ff7b2a6e648ad50328e565428bb1130cced01/images/gestures.png)

| Prueba ejecutada | Esperado y observado |
|---|---|
| Geometría, conducción y fallos | Pruebas aprobadas. Incluyen los ocho símbolos de movimiento o mecanismo, STOP, pérdida, ambigüedad, duplicados, fallo HTTP, STOP fallido y respuestas tardías. |
| Cámara virtual con dos L | Dos manos, máscara de falso color en los cuatro dedos y reproducción efectiva del audio Lacsarel. |
| Pinza y movimiento | Exterior congelado, figura segmentada, estelas de colores y salida con Esc. |
| Palma de frente, dorso y dedos separados | La palma junta activa la música, Meimei y la nieve. Las otras dos fotografías quedan sin ese efecto. |
| Modo local y cámara | Cero POST en modo local. Cerrar cámara finaliza el track. Se comprobó el ancho del documento a 320, 390, 768 y 820 px. También se inspeccionó la vista de escritorio a 1280 px. |
| Sesión 4.3 simulada en Chromium | Calibración, armado, gesto de sonido, POST con ID de catálogo, HTTP 200, evento correspondiente, corte WSS, un STOP y desarme sin reenvío. |
| Grabaciones de referencia | Se inspeccionó la composición de ambos videos. Al volver a analizar la captura de WhatsApp con el efecto y los puntos ya dibujados, en 81 muestras el modelo no recuperó las dos manos simultáneamente. La prueba positiva del cuadro usó fotografías limpias. |

Quedan para la demostración una prueba con la webcam del usuario y un teléfono físico, mediciones de latencia y falsos positivos en esa iluminación, la revisión de la tabla oficial, la confirmación de DETENER iniciado por gesto físico y las evidencias institucionales. Las capturas de la prueba virtual son identificables como pruebas de software.

## Entrega e integración posterior

Para CONTROL, reutiliza `describe`, `vehicleGesture` y `CommandController` con un adaptador al cliente de órdenes ya existente. Mantén una sola fuente activa entre joystick y cámara. Al cambiar de fuente, solicita DETENER, descarta pendientes y exige una nueva calibración/rearme. Los efectos pueden consumir los mismos landmarks en su modo local.

El proyecto se sirve como sitio estático. Para la entrega de la actividad, el otro chat puede importar el repositorio en Vercel con preset **Other**, sin comando de build y directorio de salida raíz. El origen HTTPS publicado necesitará estar permitido tanto para CORS como para WSS en AWS. El código local de CONTROL sí incluye los orígenes de desarrollo de 5500 y el origen histórico de Pages. Verifica los orígenes del despliegue vigente.

Para preparar GitHub Pages cuando se autorice publicar, crea el repositorio remoto en la cuenta correspondiente y ejecuta estos comandos sustituyendo el marcador por su URL.

```powershell
git remote add origin <URL-del-repositorio>
git push -u origin main
```

En GitHub selecciona **Settings → Pages → Deploy from a branch → main → /(root)**. Las rutas de la interfaz, los modelos y el WASM son relativas. La configuración local de AWS está en `js/config.js`. El repositorio incluye medios facilitados por el usuario para la práctica. La publicación y su alcance quedan a cargo del traspaso.
