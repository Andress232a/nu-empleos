require('dotenv').config();
const express = require('express');
const http = require('http');
const socketIo = require('socket.io');
const cors = require('cors');
const bodyParser = require('body-parser');
const mysql = require('mysql2/promise');
const cron = require('node-cron');
const scraper = require('./scraper');

const app = express();
const server = http.createServer(app);
const io = socketIo(server, {
  cors: {
    origin: "*",
    methods: ["GET", "POST"]
  }
});

// Middleware
app.use(cors());
app.use(bodyParser.json());
app.use(express.static('public'));

// Configuración de MySQL
const dbConfig = {
  host: process.env.DB_HOST || 'localhost',
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD || '',
  database: process.env.DB_NAME || 'nu_empleos',
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0
};

// Crear pool de conexiones
const pool = mysql.createPool(dbConfig);

// Función para obtener conexión
async function getConnection() {
  try {
    const connection = await pool.getConnection();
    return connection;
  } catch (error) {
    console.error('Error al conectar con MySQL:', error.message);
    throw error;
  }
}

// Verificar conexión al iniciar
(async () => {
  try {
    const connection = await getConnection();
    console.log('✅ Base de datos MySQL conectada exitosamente');
    connection.release();
  } catch (error) {
    console.error('❌ Error al conectar con MySQL:', error.message);
    console.log('Asegúrate de que MySQL esté corriendo y que la base de datos exista.');
  }
})();

// API Routes

// Obtener todos los empleos
app.get('/api/empleos', async (req, res) => {
  try {
    const connection = await getConnection();
    // Verificar si existe la columna fecha_scraping
    let query = "SELECT * FROM empleos WHERE activo = 1 ORDER BY fecha_publicacion DESC";
    try {
      // Intentar con fecha_scraping primero
      const [testRows] = await connection.execute(
        "SELECT fecha_scraping FROM empleos LIMIT 1"
      );
      query = "SELECT * FROM empleos WHERE activo = 1 ORDER BY fecha_scraping DESC, fecha_publicacion DESC";
    } catch (e) {
      // Si no existe fecha_scraping, usar solo fecha_publicacion
      console.log('⚠️ Columna fecha_scraping no existe, usando fecha_publicacion. Ejecuta migrate_database_simple.sql');
    }
    
    const [rows] = await connection.execute(query);
    connection.release();
    res.json(rows);
  } catch (error) {
    console.error('Error al obtener empleos:', error);
    res.status(500).json({ error: error.message });
  }
});

// Crear nuevo empleo
app.post('/api/empleos', async (req, res) => {
  const { titulo, descripcion, empresa, ubicacion, salario } = req.body;
  
  if (!titulo) {
    return res.status(400).json({ error: 'El título es requerido' });
  }

  try {
    const connection = await getConnection();
    const [result] = await connection.execute(
      `INSERT INTO empleos (titulo, descripcion, empresa, ubicacion, salario) 
       VALUES (?, ?, ?, ?, ?)`,
      [titulo, descripcion || '', empresa || '', ubicacion || '', salario || '']
    );
    
    // Obtener el empleo recién creado
    const [rows] = await connection.execute(
      "SELECT * FROM empleos WHERE id = ?",
      [result.insertId]
    );
    
    connection.release();
    
    const empleo = rows[0];
    
    // Emitir evento a todos los clientes conectados
    io.emit('nuevo_empleo', empleo);
    
    res.status(201).json({ 
      message: 'Empleo creado exitosamente',
      empleo: empleo 
    });
  } catch (error) {
    console.error('Error al crear empleo:', error);
    res.status(500).json({ error: error.message });
  }
});

// Actualizar empleo
app.put('/api/empleos/:id', async (req, res) => {
  const { id } = req.params;
  const { titulo, descripcion, empresa, ubicacion, salario } = req.body;
  
  try {
    const connection = await getConnection();
    const [result] = await connection.execute(
      `UPDATE empleos SET titulo = ?, descripcion = ?, empresa = ?, ubicacion = ?, salario = ? 
       WHERE id = ?`,
      [titulo, descripcion, empresa, ubicacion, salario, id]
    );
    
    if (result.affectedRows === 0) {
      connection.release();
      return res.status(404).json({ error: 'Empleo no encontrado' });
    }
    
    // Obtener el empleo actualizado
    const [rows] = await connection.execute(
      "SELECT * FROM empleos WHERE id = ?",
      [id]
    );
    
    connection.release();
    
    const empleo = rows[0];
    
    // Emitir evento de actualización
    io.emit('empleo_actualizado', empleo);
    
    res.json({ 
      message: 'Empleo actualizado exitosamente',
      empleo: empleo 
    });
  } catch (error) {
    console.error('Error al actualizar empleo:', error);
    res.status(500).json({ error: error.message });
  }
});

// Eliminar empleo (soft delete)
app.delete('/api/empleos/:id', async (req, res) => {
  const { id } = req.params;
  
  try {
    const connection = await getConnection();
    const [result] = await connection.execute(
      `UPDATE empleos SET activo = 0 WHERE id = ?`,
      [id]
    );
    
    connection.release();
    
    if (result.affectedRows === 0) {
      return res.status(404).json({ error: 'Empleo no encontrado' });
    }
    
    // Emitir evento de eliminación
    io.emit('empleo_eliminado', { id: parseInt(id) });
    
    res.json({ message: 'Empleo eliminado exitosamente' });
  } catch (error) {
    console.error('Error al eliminar empleo:', error);
    res.status(500).json({ error: error.message });
  }
});

// WebSocket connection
io.on('connection', async (socket) => {
  console.log('Cliente conectado:', socket.id);
  
  // Enviar todos los empleos al nuevo cliente
  try {
    const connection = await getConnection();
    let query = "SELECT * FROM empleos WHERE activo = 1 ORDER BY fecha_publicacion DESC";
    try {
      // Verificar si existe fecha_scraping
      await connection.execute("SELECT fecha_scraping FROM empleos LIMIT 1");
      query = "SELECT * FROM empleos WHERE activo = 1 ORDER BY fecha_scraping DESC, fecha_publicacion DESC";
    } catch (e) {
      // Usar query sin fecha_scraping
    }
    const [rows] = await connection.execute(query);
    connection.release();
    socket.emit('empleos_iniciales', rows);
  } catch (error) {
    console.error('Error al obtener empleos iniciales:', error);
  }
  
  socket.on('disconnect', () => {
    console.log('Cliente desconectado:', socket.id);
  });
});

// Endpoint para ejecutar scraping manualmente
app.post('/api/scrape', async (req, res) => {
  try {
    console.log('🔄 Iniciando scraping manual...');
    const nuevosEmpleos = await scraper.scrapeUnvJobs();
    
    // Obtener los últimos empleos agregados
    const connection = await getConnection();
    const [rows] = await connection.execute(
      "SELECT * FROM empleos WHERE activo = 1 ORDER BY fecha_scraping DESC LIMIT 10"
    );
    connection.release();
    
    // Emitir nuevos empleos a todos los clientes
    rows.reverse().forEach(empleo => {
      io.emit('nuevo_empleo', empleo);
    });
    
    res.json({ 
      message: 'Scraping completado exitosamente',
      nuevosEmpleos: nuevosEmpleos.length 
    });
  } catch (error) {
    console.error('Error en scraping manual:', error);
    res.status(500).json({ error: error.message });
  }
});

// Endpoint para obtener estado del scraping
app.get('/api/scrape/status', (req, res) => {
  res.json({ 
    status: 'activo',
    ultimaEjecucion: ultimaEjecucionScraping || 'Nunca',
    proximaEjecucion: 'Cada 30 minutos'
  });
});

// Variable para rastrear última ejecución
let ultimaEjecucionScraping = null;

// Función para ejecutar scraping y notificar
async function ejecutarScrapingYNotificar() {
  try {
    console.log('🔄 Ejecutando scraping automático...');
    ultimaEjecucionScraping = new Date().toISOString();
    
    await scraper.scrapeUnvJobs();
    
    // Obtener los últimos empleos agregados (últimos 5 minutos)
    const connection = await getConnection();
    let query = `SELECT * FROM empleos 
                 WHERE activo = 1 
                 AND fecha_publicacion >= DATE_SUB(NOW(), INTERVAL 5 MINUTE)
                 ORDER BY fecha_publicacion DESC`;
    try {
      // Verificar si existe fecha_scraping
      await connection.execute("SELECT fecha_scraping FROM empleos LIMIT 1");
      query = `SELECT * FROM empleos 
               WHERE activo = 1 
               AND fecha_scraping >= DATE_SUB(NOW(), INTERVAL 5 MINUTE)
               ORDER BY fecha_scraping DESC`;
    } catch (e) {
      // Usar fecha_publicacion si fecha_scraping no existe
    }
    const [rows] = await connection.execute(query);
    connection.release();
    
    // Emitir nuevos empleos a todos los clientes
    if (rows.length > 0) {
      console.log(`📢 Emitiendo ${rows.length} nuevos empleos a los clientes conectados`);
      rows.reverse().forEach(empleo => {
        io.emit('nuevo_empleo', empleo);
      });
    } else {
      console.log('ℹ️ No se encontraron nuevos empleos');
    }
    
  } catch (error) {
    console.error('❌ Error en scraping automático:', error.message);
  }
}

// Configurar cron job para ejecutar scraping cada 30 minutos
// Formato: minuto hora día mes díaSemana
// '*/30 * * * *' = cada 30 minutos
// '*/5 * * * *' = cada 5 minutos (para pruebas)
const intervaloScraping = process.env.SCRAPE_INTERVAL || '*/30 * * * *';

cron.schedule(intervaloScraping, () => {
  ejecutarScrapingYNotificar();
});

console.log(`⏰ Scraping automático configurado: cada ${intervaloScraping.includes('*/5') ? '5' : '30'} minutos`);

// Ejecutar scraping al iniciar el servidor (después de 10 segundos)
setTimeout(() => {
  console.log('🚀 Ejecutando scraping inicial...');
  ejecutarScrapingYNotificar();
}, 10000);

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
  console.log(`Servidor corriendo en http://localhost:${PORT}`);
  console.log(`📡 Scraping automático activado desde app.unv.org`);
});

