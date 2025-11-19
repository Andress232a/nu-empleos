# Sistema de Empleos con Actualización en Tiempo Real

Este proyecto replica la funcionalidad de app.unv.org, **extrayendo automáticamente los empleos publicados en app.unv.org y mostrándolos en tiempo real en tu página "Nosotros"** usando WebSockets.

## Características

- ✅ **Scraping Automático**: Extrae empleos de app.unv.org automáticamente
- ✅ **Sincronización en Tiempo Real**: Los nuevos empleos aparecen inmediatamente sin refrescar
- ✅ **Actualización Periódica**: Monitorea app.unv.org cada 30 minutos (configurable)
- ✅ **Base de Datos MySQL**: Almacena todos los empleos sincronizados
- ✅ **Búsqueda y Filtrado**: Busca empleos por título, organización o ubicación
- ✅ **Panel de Administración**: Publica empleos manualmente si lo deseas

## Instalación

1. **Crear la base de datos MySQL:**
   - Abre MySQL y ejecuta el script `database.sql`:
   ```sql
   CREATE DATABASE IF NOT EXISTS nu_empleos CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
   USE nu_empleos;
   -- Luego ejecuta el resto del script database.sql
   ```

2. **Configurar variables de entorno:**
   - Copia `.env.example` a `.env`:
   ```bash
   cp .env.example .env
   ```
   - Edita `.env` con tus credenciales de MySQL:
   ```
   DB_HOST=localhost
   DB_USER=root
   DB_PASSWORD=tu_contraseña
   DB_NAME=nu_empleos
   SCRAPE_INTERVAL=*/30 * * * *  # Cada 30 minutos (cambiar a */5 para pruebas cada 5 min)
   ```

3. **Instalar dependencias:**
```bash
npm install
```

4. **Iniciar el servidor:**
```bash
npm start
```

El servidor iniciará el scraping automático después de 10 segundos y luego cada 30 minutos.

## Uso

1. **Página Principal (Nosotros)**: 
   - Abre `http://localhost:3000` en tu navegador
   - Verás todos los empleos sincronizados de app.unv.org
   - Los nuevos empleos aparecerán automáticamente cuando se publiquen en app.unv.org

2. **Panel de Administración**:
   - Abre `http://localhost:3000/admin.html` en tu navegador
   - Puedes publicar empleos manualmente si lo deseas

3. **Ejecutar Scraping Manualmente**:
   - Puedes ejecutar un scraping manual haciendo un POST a `/api/scrape`
   ```bash
   curl -X POST http://localhost:3000/api/scrape
   ```

## API Endpoints

- `GET /api/empleos` - Obtener todos los empleos sincronizados
- `POST /api/empleos` - Crear un nuevo empleo manualmente
- `PUT /api/empleos/:id` - Actualizar un empleo
- `DELETE /api/empleos/:id` - Eliminar un empleo
- `POST /api/scrape` - Ejecutar scraping manual de app.unv.org
- `GET /api/scrape/status` - Obtener estado del scraping

## Tecnologías

- **Backend**: Node.js + Express
- **WebSockets**: Socket.io para actualización en tiempo real
- **Scraping**: Cheerio + Axios para extraer datos de app.unv.org
- **Cron Jobs**: node-cron para ejecución periódica
- **Base de datos**: MySQL
- **Frontend**: HTML, CSS, JavaScript vanilla

## Estructura del Proyecto

```
nu/
├── server.js          # Servidor Express, Socket.io y cron jobs
├── scraper.js         # Módulo de scraping de app.unv.org
├── package.json       # Dependencias del proyecto
├── database.sql       # Script SQL para crear la base de datos MySQL
├── .env.example       # Ejemplo de configuración de variables de entorno
└── public/
    ├── index.html     # Página principal "Nosotros"
    ├── admin.html     # Panel de administración
    ├── styles.css     # Estilos de la página principal
    ├── admin.css      # Estilos del panel de admin
    ├── app.js         # Lógica de la página principal
    └── admin.js       # Lógica del panel de admin
```

## Notas

- El sistema extrae automáticamente los empleos de app.unv.org cada 30 minutos
- Los empleos duplicados se detectan automáticamente y no se guardan
- Asegúrate de tener MySQL instalado y corriendo antes de iniciar el servidor
- La base de datos debe crearse ejecutando el script `database.sql`
- Configura las credenciales de MySQL en el archivo `.env`
- El scraping se ejecuta automáticamente al iniciar el servidor (después de 10 segundos)
- Los empleos eliminados se marcan como inactivos (soft delete)
- El sistema usa WebSockets para actualización en tiempo real

## Configuración del Intervalo de Scraping

Para cambiar la frecuencia del scraping, edita el archivo `.env`:

```
SCRAPE_INTERVAL=*/5 * * * *   # Cada 5 minutos (para pruebas)
SCRAPE_INTERVAL=*/30 * * * *  # Cada 30 minutos (producción)
SCRAPE_INTERVAL=0 * * * *     # Cada hora
```

Formato cron: `minuto hora día mes díaSemana`
