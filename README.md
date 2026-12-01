# Agente de Pedidos por WhatsApp · ANDALIÉN (A10)

App Expo (React Native) que simula el chat de WhatsApp del Agente de Pedidos. Solo usa `react` y `react-native`: no necesita librerías extra ni internet para funcionar.

## Cómo ponerla en Expo Go

1. Instala Node.js (LTS) en tu computador y la app **Expo Go** en tu celular.
2. En una terminal:
   ```
   npx create-expo-app@latest andalien-bot --template blank
   cd andalien-bot
   ```
3. **Reemplaza** el `App.js` del proyecto por el de esta carpeta y **copia `bot.js`** junto a él (misma carpeta que `App.js`).
4. Ejecuta:
   ```
   npx expo start
   ```
5. Escanea el QR con Expo Go (Android: desde la app; iPhone: con la cámara). El celular y el computador deben estar en la misma red Wi-Fi. Si no conecta: `npx expo start --tunnel`.

## Qué hace

- Saluda e invita a enviar el pedido.
- Extrae cliente, productos y cantidades de texto informal (también acepta números en palabras: "treinta y cinco", "quinientos").
- Muestra el resumen y pregunta: "¿Confirmas que estos son los datos correctos para ingresar el pedido a SAP?" (botones Sí / No).
- Con "Sí": valida cliente autorizado, catálogo y stock.
  - Todo OK → mensaje de éxito en SAP SD, descuenta stock.
  - Excepción → mensaje de derivación a Backoffice (Teams) con el motivo.
- Botón 📊 (arriba a la derecha): stock SAP simulado, pedidos creados (Data Lake) y casos en Backoffice. Incluye "Reiniciar demo".

## Frases para probar

| Mensaje | Resultado esperado |
|---|---|
| Hola, soy de Ferretería El Constructor, necesito 50 MDF y 20 terciado → Sí | ✅ Pedido creado |
| Barraca Sur: 100 pino 2x4 y 30 molduras guardapolvo → Sí | ⚠️ Falta de stock (moldura = 0) |
| Cliente Maderas Pérez, 40 tableros MDF → Sí | ⚠️ Cliente no registrado |
| Constructora Andalién, 80 terciado → Sí | ⚠️ Falta de stock (disponible 50) |
| Barraca Sur, 20 cemento → Sí | ⚠️ Producto fuera de catálogo |
| asdf qwerty | ⚠️ Datos confusos |

Tip: para simular un audio, usa el micrófono del teclado del celular (dictado) y envía la transcripción.

## Archivos

- `App.js`: interfaz tipo WhatsApp.
- `bot.js`: lógica del prompt maestro (base de datos simulada, extracción, validación y flujo).
