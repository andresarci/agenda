# Vida · PWA de organización personal

HTML + Tailwind (ya compilado) + JavaScript vanilla + Chart.js (incluido). **No necesitas compilar nada**.

## 1. Subir a GitHub Pages
1. Crea un repositorio en https://github.com/new (por ejemplo `vida`). Con cuenta gratuita debe ser **público**.
2. En el repositorio: **Add file → Upload files** y arrastra **el contenido** de esta carpeta (`index.html` debe quedar en la raíz). Confirma con **Commit changes**.
3. **Settings → Pages → Build and deployment**: *Deploy from a branch*, rama `main`, carpeta `/ (root)` → **Save**.
4. Espera un par de minutos y abre `https://TU-USUARIO.github.io/vida/`.

El código es público, pero tus datos no están en el repositorio. No subas respaldos `.json` ni escribas claves en los archivos.

## 2. Instalar en iPhone
Abre la dirección en **Safari → Compartir → Añadir a pantalla de inicio**. La app instalada tiene su propio almacenamiento: configura la URL y la clave **dentro de la app instalada**.

## 3. Conectar Google Sheets
1. Crea una hoja nueva en https://sheets.new y nómbrala `Vida`.
2. **Extensiones → Apps Script**. Borra lo que haya y pega todo `docs/Code.gs`.
3. Cambia `SECRET` por una clave larga tuya. Guarda.
4. En la barra superior elige la función `setup` → **Ejecutar** → autoriza. Google puede avisar que la app no está verificada (es tu propio script): *Configuración avanzada → Ir a…*
5. **Implementar → Nueva implementación → Aplicación web**. *Ejecutar como:* **Yo**. *Quién tiene acceso:* **Cualquier persona**.
6. Copia la URL que termina en `/exec`.
7. En la app: ⚙️ → pega URL y clave → **Conectar y sincronizar**. Repite en cada dispositivo.

Si editas `Code.gs` después: **Implementar → Gestionar implementaciones → ✏️ → Versión: Nueva → Implementar** (así la URL no cambia).

"Cualquier persona" permite llegar a la URL; la clave `SECRET` es la que protege tus datos. No compartas ninguna de las dos.

### Pestañas y columnas (las crea `setup`)
Todas empiezan con `id | updatedAt | deleted`, seguidas de:

| Pestaña | Columnas |
|---|---|
| events | title, description, date, time, category, sub, done |
| habits | name, icon, goal, created, order |
| checks | habitId, date, done |
| workouts | date, name, minutes, volume, unit, notes, source |
| nutrition | date, calories |
| garments | name, type, tmin, tmax, tags, link, notes |
| outfits | name, pieces, tmin, tmax, tags, link, notes |
| settings | value |
| health | date, metrics |

Si las creas a mano, usa esos nombres exactos, la fila 1 como encabezado y formato **Texto sin formato**. Si editas una celda directamente en la hoja, sube también `updatedAt` (milisegundos actuales) para que la app tome el cambio.

## 4. Integraciones
- **Apple Health:** un Atajo del iPhone envía los totales del día con `"action": "health"` y `"token"` a la misma URL `/exec` (POST, JSON). Nombres reconocidos: `calories, protein, carbs, fat, water, steps, distance, activeEnergy, restingEnergy, exerciseMinutes, heartRate, restingHeartRate, hrv, weight`. Otros nombres también se guardan y se muestran.
- **Lyfta (archivo):** importa el CSV exportado (o un JSON). El volumen usa la unidad de tu archivo.
- **MyFitnessPal:** importa el CSV de nutrición (la exportación oficial requiere Premium); suma las comidas de cada día. Sin Premium, usa los botones +100/+250/+500 o **Editar**.
- **ALTA:** no hay conexión automática; guarda enlaces, notas y ocasiones en tu armario.

## 5. Cómo se guardan y sincronizan los datos
- Todo se guarda al instante en `localStorage`; los cambios se envían 800 ms después.
- Sin conexión quedan pendientes y se envían al volver internet o al reabrir la app.
- Si dos dispositivos cambian el mismo registro, gana el más reciente.
- Los datos marcados **MUESTRA** no se guardan ni se sincronizan y desaparecen al añadir los tuyos.
- Ubicación, fondo, unidad, URL y clave son propios de cada dispositivo.

## Desarrollo
- Probar en local: `python3 -m http.server 8000` (no abras `index.html` con doble clic).
- Si añades clases de Tailwind nuevas: `npx tailwindcss@3 -i src/input.css -o css/styles.css --minify`.
- Si añades archivos nuevos, inclúyelos en `sw.js` y sube el número de `CACHE`.
