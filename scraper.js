const axios = require('axios');
const cheerio = require('cheerio');
const mysql = require('mysql2/promise');
const puppeteer = require('puppeteer');
require('dotenv').config();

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

// Función para obtener conexión a la base de datos
async function getConnection() {
  const pool = mysql.createPool(dbConfig);
  return pool.getConnection();
}

// Función para generar un ID único basado en los datos del empleo
function generarIdExterno(empleo) {
  const str = `${empleo.titulo}-${empleo.organizacion}-${empleo.ubicacion}`;
  return Buffer.from(str).toString('base64').substring(0, 100);
}

// Función principal de scraping con Puppeteer
async function scrapeUnvJobs() {
  let browser = null;
  try {
    console.log('🔍 Iniciando scraping de app.unv.org...');
    
    // URL de la página de empleos de UNV
    const url = 'https://app.unv.org';
    
    // Iniciar Puppeteer para renderizar JavaScript
    console.log('🚀 Iniciando navegador con Puppeteer...');
    browser = await puppeteer.launch({
      headless: "new", // Usar el nuevo modo headless
      args: ['--no-sandbox', '--disable-setuid-sandbox']
    });
    
    const page = await browser.newPage();
    
    // Configurar viewport y user agent
    await page.setViewport({ width: 1920, height: 1080 });
    await page.setUserAgent('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36');
    
    // Navegar a la página y esperar a que cargue
    console.log('📄 Cargando página...');
    await page.goto(url, { 
      waitUntil: 'networkidle2',
      timeout: 60000 
    });
    
    // Esperar a que el contenido se cargue - intentar varios selectores comunes
    console.log('⏳ Esperando a que el contenido se cargue...');
    try {
      // Intentar esperar por elementos comunes de listas de empleos
      await Promise.race([
        page.waitForSelector('[class*="card"]', { timeout: 5000 }).catch(() => null),
        page.waitForSelector('[class*="assignment"]', { timeout: 5000 }).catch(() => null),
        page.waitForSelector('[class*="job"]', { timeout: 5000 }).catch(() => null),
        page.waitForSelector('article', { timeout: 5000 }).catch(() => null),
        page.waitForSelector('[data-testid]', { timeout: 5000 }).catch(() => null)
      ]);
    } catch (e) {
      console.log('⚠️ No se encontraron selectores específicos, continuando...');
    }
    
    // Hacer scroll para cargar contenido lazy
    console.log('📜 Haciendo scroll para cargar contenido...');
    await page.evaluate(() => {
      return new Promise((resolve) => {
        let totalHeight = 0;
        const distance = 100;
        const timer = setInterval(() => {
          const scrollHeight = document.body.scrollHeight;
          window.scrollBy(0, distance);
          totalHeight += distance;
          
          if(totalHeight >= scrollHeight || totalHeight > 3000){
            clearInterval(timer);
            resolve();
          }
        }, 100);
      });
    });
    
    // Esperar un poco más después del scroll
    await page.waitForTimeout(2000);
    
    // Obtener el HTML renderizado
    const html = await page.content();
    console.log('📄 HTML recibido, tamaño:', html.length, 'caracteres');
    
    // También intentar extraer datos directamente del DOM con Puppeteer
    console.log('🔍 Extrayendo datos directamente del DOM...');
    const domData = await page.evaluate(() => {
      const empleos = [];
      
      // Buscar todos los elementos que podrían ser tarjetas de empleos
      const posiblesCards = Array.from(document.querySelectorAll('div, article, section, li')).filter(el => {
        const text = el.textContent || '';
        const hasOrg = /UNICEF|UNWomen|IOM|ACDA|UNV|UNDP|UNHCR/i.test(text);
        const hasAssignment = /assignment|job|opportunity/i.test(text);
        const hasDuration = /\d+\s*(weeks?|months?|days?)/i.test(text);
        return (hasOrg || hasAssignment || hasDuration) && text.length > 50;
      });
      
      posiblesCards.forEach(card => {
        try {
          const text = card.textContent || '';
          
          // Buscar título
          const titleEl = card.querySelector('h1, h2, h3, h4, h5, h6, [class*="title"], [class*="name"]');
          const titulo = titleEl ? titleEl.textContent.trim() : '';
          
          // Buscar enlace
          const linkEl = card.querySelector('a[href*="assignment"], a[href*="job"], a[href*="opportunity"], a');
          const enlace = linkEl ? linkEl.href : '';
          
          // Buscar organización
          const orgMatch = text.match(/(UNICEF|UNWomen|IOM|ACDA|UNV|UNDP|UNHCR|International Organization[^)]+)/i);
          const organizacion = orgMatch ? orgMatch[1] : 'UNV';
          
          // Buscar ubicación
          const locationMatch = text.match(/(Bolivia|Uganda|Jordan|Philippines|Madrid|Barcelona|España|Spain|Remote|Remoto)[^)]*/i);
          const ubicacion = locationMatch ? locationMatch[1] : '';
          
          // Buscar duración
          const durationMatch = text.match(/(\d+\s*(weeks?|months?|days?))/i);
          const duracion = durationMatch ? durationMatch[1] : '';
          
          // Buscar tipo
          const tipoMatch = text.match(/\b(Online|Onsite|Remote|Remoto)\b/i);
          const tipo = tipoMatch ? tipoMatch[1] : '';
          
          if (titulo && titulo.length > 5) {
            empleos.push({
              titulo: titulo.substring(0, 255),
              organizacion: organizacion.substring(0, 255),
              ubicacion: ubicacion.substring(0, 255),
              tipo_asignacion: tipo.substring(0, 50),
              duracion: duracion.substring(0, 100),
              fecha_limite: '',
              enlace_original: enlace.substring(0, 500) || 'https://app.unv.org',
              descripcion: text.substring(0, 500)
            });
          }
        } catch (e) {
          // Continuar con el siguiente
        }
      });
      
      return empleos;
    });
    
    const $ = cheerio.load(html);
    let empleos = [];
    
    // Si ya encontramos empleos con extracción directa del DOM, usarlos
    if (domData.length > 0) {
      console.log(`✅ Se encontraron ${domData.length} empleos mediante extracción directa del DOM`);
      empleos = domData;
    }
    
    // Método 0: Buscar datos JSON embebidos en scripts (más común en SPA)
    console.log('🔍 Buscando datos JSON en scripts...');
    const scripts = $('script').toArray();
    for (const script of scripts) {
      const content = $(script).html();
      if (content) {
        // Buscar objetos JSON grandes que contengan "assignment" o "job"
        const jsonMatches = content.match(/\{[^{}]*"(assignment|job|opportunity|description)[^{}]*\}/gi);
        if (jsonMatches) {
          console.log('📊 Se encontraron posibles JSON en scripts');
          for (const jsonStr of jsonMatches) {
            try {
              const data = JSON.parse(jsonStr);
              if (data.title || data.titulo || data.name) {
                console.log('✅ Datos JSON encontrados:', Object.keys(data));
              }
            } catch (e) {
              // Continuar con otros métodos
            }
          }
        }
        
        // Buscar datos de React/Next.js (__NEXT_DATA__ o similar)
        if (content.includes('__NEXT_DATA__') || content.includes('__NEXT_DATA')) {
          console.log('⚛️ Datos Next.js detectados');
          try {
            const nextDataMatch = content.match(/__NEXT_DATA__\s*=\s*({.+?});/s);
            if (nextDataMatch) {
              const nextData = JSON.parse(nextDataMatch[1]);
              console.log('📦 Estructura Next.js:', Object.keys(nextData));
            }
          } catch (e) {
            console.log('⚠️ No se pudo parsear __NEXT_DATA__');
          }
        }
      }
    }
    
    // Método 1: Buscar por estructura de tarjetas
    // Buscar elementos que contengan texto de organizaciones conocidas
    const organizacionesComunes = ['UNICEF', 'UNWomen', 'IOM', 'ACDA', 'UNV', 'UNDP', 'UNHCR'];
    
    // Buscar todas las posibles tarjetas de empleos
    const posiblesTarjetas = $('div, article, section').filter((i, el) => {
      const texto = $(el).text().toUpperCase();
      return organizacionesComunes.some(org => texto.includes(org.toUpperCase())) ||
             texto.includes('WEEKS') || texto.includes('MONTHS') ||
             texto.includes('ONLINE') || texto.includes('ONSITE') ||
             texto.includes('ASSIGNMENT') || texto.includes('DESCRIPTION');
    });
    
    console.log(`🔍 Se encontraron ${posiblesTarjetas.length} posibles tarjetas de empleos`);
    
    if (posiblesTarjetas.length === 0) {
      // Intentar buscar enlaces que contengan "assignment"
      const enlacesAssignment = $('a[href*="assignment"], a[href*="job"], a[href*="opportunity"]');
      console.log(`🔗 Se encontraron ${enlacesAssignment.length} enlaces relacionados con empleos`);
    }
    
    posiblesTarjetas.each((index, element) => {
      try {
        const $el = $(element);
        const textoCompleto = $el.text();
        
        // Extraer información usando regex y búsqueda de texto
        const organizacionMatch = textoCompleto.match(/(UNICEF|UNWomen|IOM|ACDA|UNV|UNDP|UNHCR|International Organization[^)]+)/i);
        const organizacion = organizacionMatch ? organizacionMatch[1] : '';
        
        // Buscar título (generalmente el texto más grande o en negrita)
        const titulo = $el.find('h1, h2, h3, h4, strong, b').first().text().trim() ||
                      $el.find('a[href*="assignment"]').first().text().trim() ||
                      $el.find('a').first().text().trim();
        
        // Buscar tipo de asignación
        const tipoAsignacion = textoCompleto.match(/\b(Online|Onsite)\b/i) ? 
                              textoCompleto.match(/\b(Online|Onsite)\b/i)[1] : '';
        
        // Buscar ubicación (país o ciudad)
        const ubicacionMatch = textoCompleto.match(/(Bolivia|Uganda|Jordan|Philippines|Madrid|Barcelona|España|Spain)[^)]*/i);
        const ubicacion = ubicacionMatch ? ubicacionMatch[1] : '';
        
        // Buscar duración
        const duracionMatch = textoCompleto.match(/(\d+\s*(weeks?|months?|days?))/i);
        const duracion = duracionMatch ? duracionMatch[1] : '';
        
        // Buscar fecha límite (formato DD/MM/YYYY)
        const fechaLimiteMatch = textoCompleto.match(/(\d{1,2}\/\d{1,2}\/\d{4})/);
        const fechaLimite = fechaLimiteMatch ? fechaLimiteMatch[1] : '';
        
        // Buscar enlace
        const enlaceOriginal = $el.find('a[href*="assignment"]').first().attr('href') || 
                              $el.find('a').first().attr('href') || '';
        const enlaceCompleto = enlaceOriginal.startsWith('http') ? enlaceOriginal : 
                              enlaceOriginal ? `https://app.unv.org${enlaceOriginal}` : '';
        
        // Solo agregar si tiene título válido (relajamos el requisito de organización)
        if (titulo && titulo.length > 5) {
          // Si no hay organización pero hay título válido, usar UNV como default
          const orgFinal = organizacion || 'UNV';
          empleos.push({
            titulo: titulo.substring(0, 255),
            organizacion: orgFinal.substring(0, 255),
            ubicacion: ubicacion.substring(0, 255),
            tipo_asignacion: tipoAsignacion.substring(0, 50),
            duracion: duracion.substring(0, 100),
            fecha_limite: fechaLimite.substring(0, 50),
            enlace_original: enlaceCompleto.substring(0, 500),
            descripcion: `${orgFinal ? `Organización: ${orgFinal}. ` : ''}${duracion ? `Duración: ${duracion}. ` : ''}${fechaLimite ? `Fecha límite: ${fechaLimite}` : ''}`.trim()
          });
          console.log(`  ✅ Empleo encontrado: ${titulo.substring(0, 50)}...`);
        }
      } catch (error) {
        console.error(`Error al procesar elemento ${index}:`, error.message);
      }
    });
    
    // Si no encontramos empleos con el método anterior, intentar método alternativo
    if (empleos.length === 0) {
      console.log('⚠️ No se encontraron empleos con el método principal. Intentando método alternativo...');
      
      // Método alternativo 1: buscar todos los enlaces que contengan "assignment"
      $('a[href*="assignment"], a[href*="job"], a[href*="opportunity"]').each((index, element) => {
        const $el = $(element);
        const titulo = $el.text().trim();
        const enlace = $el.attr('href');
        
        if (titulo && titulo.length > 5 && !titulo.match(/^(assignment|job|opportunity)$/i)) {
          empleos.push({
            titulo: titulo,
            organizacion: 'UNV',
            ubicacion: '',
            tipo_asignacion: '',
            duracion: '',
            fecha_limite: '',
            enlace_original: enlace.startsWith('http') ? enlace : `https://app.unv.org${enlace}`,
            descripcion: ''
          });
          console.log(`  ✅ Empleo encontrado (enlace): ${titulo.substring(0, 50)}...`);
        }
      });
      
      // Método alternativo 2: buscar cualquier texto que parezca un título de empleo
      if (empleos.length === 0) {
        console.log('🔍 Buscando en todo el contenido de la página...');
        const bodyText = $('body').text();
        
        // Buscar patrones de texto que puedan ser títulos
        const titulosPotenciales = bodyText.match(/([A-Z][a-z]+(?:\s+[A-Z][a-z]+){2,})/g);
        if (titulosPotenciales) {
          console.log(`📝 Se encontraron ${titulosPotenciales.length} posibles títulos`);
          // Tomar los primeros 10 que sean únicos
          const titulosUnicos = [...new Set(titulosPotenciales)].slice(0, 10);
          titulosUnicos.forEach(titulo => {
            if (titulo.length > 10 && titulo.length < 100) {
              empleos.push({
                titulo: titulo,
                organizacion: 'UNV',
                ubicacion: '',
                tipo_asignacion: '',
                duracion: '',
                fecha_limite: '',
                enlace_original: 'https://app.unv.org',
                descripcion: 'Empleo extraído de app.unv.org'
              });
            }
          });
        }
      }
    }
    
    console.log(`✅ Se encontraron ${empleos.length} empleos`);
    
    // Cerrar el navegador
    if (browser) {
      await browser.close();
      console.log('🔒 Navegador cerrado');
    }
    
    // Guardar empleos en la base de datos
    if (empleos.length > 0) {
      await guardarEmpleos(empleos);
    }
    
    return empleos;
    
  } catch (error) {
    console.error('❌ Error en el scraping:', error.message);
    if (error.response) {
      console.error('Status:', error.response.status);
      console.error('Data:', error.response.data);
    }
    
    // Asegurar que el navegador se cierre en caso de error
    if (browser) {
      try {
        await browser.close();
      } catch (e) {
        console.error('Error al cerrar navegador:', e.message);
      }
    }
    
    throw error;
  }
}

// Función para guardar empleos en la base de datos
async function guardarEmpleos(empleos) {
  let connection;
  let nuevosEmpleos = 0;
  
  try {
    connection = await getConnection();
    
    for (const empleo of empleos) {
      try {
        // Generar ID externo único
        const idExterno = generarIdExterno(empleo);
        
        // Verificar si el empleo ya existe
        const [existing] = await connection.execute(
          'SELECT id FROM empleos WHERE id_externo = ?',
          [idExterno]
        );
        
        if (existing.length === 0) {
          // Insertar nuevo empleo
          await connection.execute(
            `INSERT INTO empleos 
             (titulo, descripcion, organizacion, ubicacion, tipo_asignacion, duracion, fecha_limite, enlace_original, id_externo) 
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [
              empleo.titulo,
              empleo.descripcion || '',
              empleo.organizacion || '',
              empleo.ubicacion || '',
              empleo.tipo_asignacion || '',
              empleo.duracion || '',
              empleo.fecha_limite || '',
              empleo.enlace_original || '',
              idExterno
            ]
          );
          
          nuevosEmpleos++;
          console.log(`✅ Nuevo empleo guardado: ${empleo.titulo}`);
        }
      } catch (error) {
        console.error(`Error al guardar empleo "${empleo.titulo}":`, error.message);
      }
    }
    
    console.log(`📊 Total: ${nuevosEmpleos} nuevos empleos guardados de ${empleos.length} encontrados`);
    
    return nuevosEmpleos;
    
  } catch (error) {
    console.error('❌ Error al guardar empleos:', error.message);
    throw error;
  } finally {
    if (connection) {
      connection.release();
    }
  }
}

// Función para obtener nuevos empleos (para notificaciones)
async function obtenerNuevosEmpleos() {
  try {
    const empleos = await scrapeUnvJobs();
    return empleos;
  } catch (error) {
    console.error('Error al obtener nuevos empleos:', error);
    return [];
  }
}

module.exports = {
  scrapeUnvJobs,
  guardarEmpleos,
  obtenerNuevosEmpleos
};

// Si se ejecuta directamente
if (require.main === module) {
  scrapeUnvJobs()
    .then(() => {
      console.log('✅ Scraping completado');
      process.exit(0);
    })
    .catch((error) => {
      console.error('❌ Error:', error);
      process.exit(1);
    });
}

