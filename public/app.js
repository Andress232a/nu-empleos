// Conectar a Socket.io
const socket = io();

// Estado de la aplicación
let empleos = [];
let filteredEmpleos = [];

// Elementos del DOM
const empleosContainer = document.getElementById('empleos-container');
const searchInput = document.getElementById('search-input');
const totalEmpleosSpan = document.getElementById('total-empleos');
const empleosHoySpan = document.getElementById('empleos-hoy');
const notification = document.getElementById('notification');
const langBtn = document.getElementById('lang-btn');
const langDropdown = document.getElementById('lang-dropdown');
const currentLangSpan = document.getElementById('current-lang');
const viewButtons = document.querySelectorAll('.view-btn');
const sortSelector = document.querySelector('.sort-selector');

// Idioma actual
let currentLang = 'es';

// Estado de ordenamiento
let sortOrder = 'fecha_desc'; // fecha_desc, fecha_asc, titulo_asc, titulo_desc

// Traducciones
const translations = {
    es: {
        title: 'Descripciones de Asignación',
        searchPlaceholder: 'Buscar por título, empresa o ubicación...',
        empleosDisponibles: 'Empleos Disponibles',
        publicadosHoy: 'Publicados Hoy',
        cargando: 'Cargando empleos...',
        noEmpleos: 'No hay empleos disponibles',
        verMas: 'Ver más detalles',
        sincronizado: 'Sincronizado',
        nuevoEmpleo: 'Nuevo empleo publicado'
    },
    en: {
        title: 'Assignment Descriptions',
        searchPlaceholder: 'Search by title, company or location...',
        empleosDisponibles: 'Available Jobs',
        publicadosHoy: 'Published Today',
        cargando: 'Loading jobs...',
        noEmpleos: 'No jobs available',
        verMas: 'View details',
        sincronizado: 'Synced',
        nuevoEmpleo: 'New job published'
    },
    fr: {
        title: 'Descriptions d\'Affectation',
        searchPlaceholder: 'Rechercher par titre, entreprise ou lieu...',
        empleosDisponibles: 'Emplois Disponibles',
        publicadosHoy: 'Publiés Aujourd\'hui',
        cargando: 'Chargement des emplois...',
        noEmpleos: 'Aucun emploi disponible',
        verMas: 'Voir les détails',
        sincronizado: 'Synchronisé',
        nuevoEmpleo: 'Nouvel emploi publié'
    }
};

// Cargar empleos iniciales desde la API
async function cargarEmpleos() {
    try {
        const response = await fetch('/api/empleos');
        
        if (!response.ok) {
            throw new Error(`Error del servidor: ${response.status}`);
        }
        
        const data = await response.json();
        empleos = data;
        filteredEmpleos = data;
        renderizarEmpleos();
        actualizarEstadisticas();
        
        // Log para depuración
        console.log(`✅ Empleos cargados: ${data.length}`);
    } catch (error) {
        console.error('❌ Error al cargar empleos:', error);
        mostrarNotificacion(`Error al cargar empleos: ${error.message}. Verifica la consola del servidor.`, 'error');
        
        // Mostrar mensaje en el contenedor
        empleosContainer.innerHTML = `
            <div class="empty">
                <p>⚠️ Error al conectar con el servidor</p>
                <p style="font-size: 0.9em; margin-top: 10px;">Verifica que:</p>
                <ul style="text-align: left; display: inline-block; margin-top: 10px;">
                    <li>El servidor esté corriendo</li>
                    <li>MySQL esté configurado correctamente</li>
                    <li>La base de datos exista y tenga la tabla 'empleos'</li>
                </ul>
            </div>
        `;
    }
}

// Renderizar empleos en el DOM
function renderizarEmpleos() {
    const t = translations[currentLang];
    
    if (filteredEmpleos.length === 0) {
        empleosContainer.innerHTML = `<div class="empty">${t.noEmpleos}</div>`;
        return;
    }

    empleosContainer.innerHTML = filteredEmpleos.map(empleo => crearCardEmpleo(empleo)).join('');
}

// Crear card de empleo
function crearCardEmpleo(empleo) {
    const fecha = new Date(empleo.fecha_publicacion || empleo.fecha_scraping);
    const locale = currentLang === 'es' ? 'es-ES' : currentLang === 'en' ? 'en-US' : 'fr-FR';
    const fechaFormateada = fecha.toLocaleDateString(locale, {
        year: 'numeric',
        month: 'long',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit'
    });
    
    const t = translations[currentLang];

    // Determinar organización
    const organizacion = empleo.organizacion || empleo.empresa || 'Organización no especificada';
    
    // Badge de tipo de asignación
    const tipoBadge = empleo.tipo_asignacion ? 
        `<span class="badge ${empleo.tipo_asignacion.toLowerCase()}">${escapeHtml(empleo.tipo_asignacion)}</span>` : '';

    return `
        <div class="empleo-card" data-id="${empleo.id}">
            ${tipoBadge}
            <div class="empleo-titulo">${escapeHtml(empleo.titulo)}</div>
            <div class="empleo-empresa">${escapeHtml(organizacion)}</div>
            <div class="empleo-descripcion">${escapeHtml(empleo.descripcion || 'Sin descripción')}</div>
            <div class="empleo-detalles">
                ${empleo.ubicacion ? `<div class="empleo-detalle"><strong>📍</strong> ${escapeHtml(empleo.ubicacion)}</div>` : ''}
                ${empleo.duracion ? `<div class="empleo-detalle"><strong>⏱️</strong> ${escapeHtml(empleo.duracion)}</div>` : ''}
                ${empleo.fecha_limite ? `<div class="empleo-detalle"><strong>📅</strong> ${escapeHtml(empleo.fecha_limite)}</div>` : ''}
                ${empleo.salario ? `<div class="empleo-detalle"><strong>💰</strong> ${escapeHtml(empleo.salario)}</div>` : ''}
            </div>
            <div class="empleo-footer">
                ${empleo.enlace_original ? `<a href="${escapeHtml(empleo.enlace_original)}" target="_blank" class="btn-ver-mas">${t.verMas}</a>` : ''}
                <div class="empleo-fecha">${t.sincronizado}: ${fechaFormateada}</div>
            </div>
        </div>
    `;
}

// Actualizar estadísticas
function actualizarEstadisticas() {
    totalEmpleosSpan.textContent = empleos.length;
    
    const hoy = new Date();
    hoy.setHours(0, 0, 0, 0);
    const empleosHoy = empleos.filter(empleo => {
        const fechaEmpleo = new Date(empleo.fecha_publicacion);
        fechaEmpleo.setHours(0, 0, 0, 0);
        return fechaEmpleo.getTime() === hoy.getTime();
    }).length;
    
    empleosHoySpan.textContent = empleosHoy;
}

// Filtrar empleos
function filtrarEmpleos() {
    const searchTerm = searchInput.value.toLowerCase().trim();
    
    if (!searchTerm) {
        filteredEmpleos = [...empleos];
    } else {
        filteredEmpleos = empleos.filter(empleo => 
            empleo.titulo.toLowerCase().includes(searchTerm) ||
            (empleo.empresa && empleo.empresa.toLowerCase().includes(searchTerm)) ||
            (empleo.organizacion && empleo.organizacion.toLowerCase().includes(searchTerm)) ||
            (empleo.ubicacion && empleo.ubicacion.toLowerCase().includes(searchTerm)) ||
            (empleo.descripcion && empleo.descripcion.toLowerCase().includes(searchTerm))
        );
    }
    
    // Aplicar ordenamiento
    aplicarOrdenamiento();
    renderizarEmpleos();
}

// Aplicar ordenamiento
function aplicarOrdenamiento() {
    filteredEmpleos.sort((a, b) => {
        switch(sortOrder) {
            case 'fecha_desc':
                const fechaA = new Date(a.fecha_scraping || a.fecha_publicacion);
                const fechaB = new Date(b.fecha_scraping || b.fecha_publicacion);
                return fechaB - fechaA;
            case 'fecha_asc':
                const fechaA2 = new Date(a.fecha_scraping || a.fecha_publicacion);
                const fechaB2 = new Date(b.fecha_scraping || b.fecha_publicacion);
                return fechaA2 - fechaB2;
            case 'titulo_asc':
                return a.titulo.localeCompare(b.titulo);
            case 'titulo_desc':
                return b.titulo.localeCompare(a.titulo);
            default:
                return 0;
        }
    });
}

// Mostrar notificación
function mostrarNotificacion(mensaje, tipo = 'success') {
    notification.textContent = mensaje;
    notification.className = `notification ${tipo} show`;
    
    setTimeout(() => {
        notification.classList.remove('show');
    }, 3000);
}

// Escapar HTML para prevenir XSS
function escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
}

// Event Listeners

// Búsqueda en tiempo real
searchInput.addEventListener('input', filtrarEmpleos);

// Socket.io Event Listeners

// Recibir empleos iniciales
socket.on('empleos_iniciales', (data) => {
    empleos = data;
    filteredEmpleos = data;
    renderizarEmpleos();
    actualizarEstadisticas();
});

// Nuevo empleo publicado
socket.on('nuevo_empleo', (empleo) => {
    empleos.unshift(empleo); // Agregar al inicio
    filtrarEmpleos(); // Re-filtrar con el nuevo empleo
    actualizarEstadisticas();
    
    // Agregar clase "new" para animación
    setTimeout(() => {
        const card = document.querySelector(`[data-id="${empleo.id}"]`);
        if (card) {
            card.classList.add('new');
            setTimeout(() => card.classList.remove('new'), 500);
        }
    }, 100);
    
    const t = translations[currentLang];
    mostrarNotificacion(`${t.nuevoEmpleo}: ${empleo.titulo}`);
});

// Empleo actualizado
socket.on('empleo_actualizado', (empleo) => {
    const index = empleos.findIndex(e => e.id === empleo.id);
    if (index !== -1) {
        empleos[index] = empleo;
        filtrarEmpleos();
        actualizarEstadisticas();
        mostrarNotificacion(`Empleo actualizado: ${empleo.titulo}`);
    }
});

// Empleo eliminado
socket.on('empleo_eliminado', ({ id }) => {
    empleos = empleos.filter(e => e.id !== id);
    filtrarEmpleos();
    actualizarEstadisticas();
    mostrarNotificacion('Un empleo ha sido eliminado', 'error');
});

// Funciones de idioma
function cambiarIdioma(lang) {
    currentLang = lang;
    currentLangSpan.textContent = lang === 'es' ? 'Es' : lang === 'en' ? 'En' : 'Fr';
    
    // Actualizar traducciones
    const t = translations[lang];
    document.querySelector('.section-title').textContent = t.title;
    searchInput.placeholder = t.searchPlaceholder;
    document.querySelectorAll('.stat-label')[0].textContent = t.empleosDisponibles;
    document.querySelectorAll('.stat-label')[1].textContent = t.publicadosHoy;
    
    // Actualizar lang dropdown
    document.querySelectorAll('.lang-option').forEach(opt => {
        opt.classList.remove('active');
        if (opt.dataset.lang === lang) {
            opt.classList.add('active');
        }
    });
    
    // Re-renderizar empleos con nuevo idioma
    renderizarEmpleos();
}

// Event listeners para idioma
langBtn.addEventListener('click', (e) => {
    e.stopPropagation(); // Evitar que se cierre inmediatamente
    const isOpen = langDropdown.classList.contains('show');
    langDropdown.classList.toggle('show');
    
    // Agregar clase active al contenedor cuando está abierto
    const languageSelector = document.querySelector('.language-selector');
    if (langDropdown.classList.contains('show')) {
        languageSelector.classList.add('active');
    } else {
        languageSelector.classList.remove('active');
    }
});

// Prevenir que el click en el dropdown lo cierre
langDropdown.addEventListener('click', (e) => {
    e.stopPropagation();
});

document.querySelectorAll('.lang-option').forEach(option => {
    option.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        const lang = e.target.dataset.lang || e.target.closest('.lang-option').dataset.lang;
        if (lang) {
            cambiarIdioma(lang);
            langDropdown.classList.remove('show');
            const languageSelector = document.querySelector('.language-selector');
            languageSelector.classList.remove('active');
        }
    });
});

// Cerrar dropdown solo al hacer click fuera del contenedor
document.addEventListener('click', (e) => {
    const languageSelector = document.querySelector('.language-selector');
    if (!languageSelector.contains(e.target)) {
        langDropdown.classList.remove('show');
        languageSelector.classList.remove('active');
    }
});

// Funciones de vista
viewButtons.forEach(btn => {
    btn.addEventListener('click', () => {
        const view = btn.dataset.view;
        viewButtons.forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        
        if (view === 'list') {
            empleosContainer.classList.add('list-view');
        } else {
            empleosContainer.classList.remove('list-view');
        }
    });
});

// Funcionalidad de Ordenamiento
sortSelector.addEventListener('click', (e) => {
    e.stopPropagation();
    const sortMenu = document.getElementById('sort-menu');
    
    if (!sortMenu) {
        // Crear menú de ordenamiento
        const menu = document.createElement('div');
        menu.id = 'sort-menu';
        menu.className = 'sort-dropdown';
        menu.innerHTML = `
            <a href="#" data-sort="fecha_desc" class="sort-option ${sortOrder === 'fecha_desc' ? 'active' : ''}">
                Fecha de creación (más reciente)
            </a>
            <a href="#" data-sort="fecha_asc" class="sort-option ${sortOrder === 'fecha_asc' ? 'active' : ''}">
                Fecha de creación (más antiguo)
            </a>
            <a href="#" data-sort="titulo_asc" class="sort-option ${sortOrder === 'titulo_asc' ? 'active' : ''}">
                Título (A-Z)
            </a>
            <a href="#" data-sort="titulo_desc" class="sort-option ${sortOrder === 'titulo_desc' ? 'active' : ''}">
                Título (Z-A)
            </a>
        `;
        
        // Posicionar el menú
        const rect = sortSelector.getBoundingClientRect();
        menu.style.position = 'absolute';
        menu.style.top = `${rect.bottom + 8}px`;
        menu.style.left = `${rect.left}px`;
        menu.style.zIndex = '1001';
        
        document.body.appendChild(menu);
        
        // Event listeners para opciones
        menu.querySelectorAll('.sort-option').forEach(option => {
            option.addEventListener('click', (e) => {
                e.preventDefault();
                e.stopPropagation();
                const sort = e.target.dataset.sort;
                sortOrder = sort;
                
                // Actualizar texto del selector
                const sortTexts = {
                    'fecha_desc': 'Fecha de creación',
                    'fecha_asc': 'Fecha de creación',
                    'titulo_asc': 'Título',
                    'titulo_desc': 'Título'
                };
                sortSelector.querySelector('span').textContent = sortTexts[sort];
                
                // Aplicar ordenamiento
                aplicarOrdenamiento();
                renderizarEmpleos();
                
                // Remover menú
                menu.remove();
            });
        });
        
        // Cerrar al hacer click fuera
        setTimeout(() => {
            document.addEventListener('click', function closeMenu(e) {
                if (!sortSelector.contains(e.target) && !menu.contains(e.target)) {
                    menu.remove();
                    document.removeEventListener('click', closeMenu);
                }
            });
        }, 0);
    } else {
        menu.remove();
    }
});

// Cargar empleos al iniciar
cargarEmpleos();

