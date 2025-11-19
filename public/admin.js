const form = document.getElementById('empleo-form');
const messageDiv = document.getElementById('message');
const empleosListContainer = document.getElementById('empleos-list-container');

// Cargar empleos al iniciar
cargarEmpleos();

// Manejar envío del formulario
form.addEventListener('submit', async (e) => {
    e.preventDefault();
    
    const formData = {
        titulo: document.getElementById('titulo').value,
        empresa: document.getElementById('empresa').value,
        descripcion: document.getElementById('descripcion').value,
        ubicacion: document.getElementById('ubicacion').value,
        salario: document.getElementById('salario').value
    };
    
    try {
        const response = await fetch('/api/empleos', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify(formData)
        });
        
        const data = await response.json();
        
        if (response.ok) {
            mostrarMensaje('Empleo publicado exitosamente. Se reflejará inmediatamente en la página "Nosotros"', 'success');
            form.reset();
            cargarEmpleos();
        } else {
            mostrarMensaje(data.error || 'Error al publicar empleo', 'error');
        }
    } catch (error) {
        console.error('Error:', error);
        mostrarMensaje('Error al conectar con el servidor', 'error');
    }
});

// Cargar lista de empleos
async function cargarEmpleos() {
    try {
        const response = await fetch('/api/empleos');
        const empleos = await response.json();
        
        if (empleos.length === 0) {
            empleosListContainer.innerHTML = '<p>No hay empleos publicados</p>';
            return;
        }
        
        empleosListContainer.innerHTML = empleos.map(empleo => `
            <div class="empleo-item">
                <div class="empleo-info">
                    <h3>${escapeHtml(empleo.titulo)}</h3>
                    <p>${escapeHtml(empleo.empresa || 'Empresa no especificada')} - ${new Date(empleo.fecha_publicacion).toLocaleDateString('es-ES')}</p>
                </div>
                <button class="btn-delete" onclick="eliminarEmpleo(${empleo.id})">Eliminar</button>
            </div>
        `).join('');
    } catch (error) {
        console.error('Error al cargar empleos:', error);
    }
}

// Eliminar empleo
async function eliminarEmpleo(id) {
    if (!confirm('¿Estás seguro de eliminar este empleo?')) {
        return;
    }
    
    try {
        const response = await fetch(`/api/empleos/${id}`, {
            method: 'DELETE'
        });
        
        const data = await response.json();
        
        if (response.ok) {
            mostrarMensaje('Empleo eliminado exitosamente', 'success');
            cargarEmpleos();
        } else {
            mostrarMensaje(data.error || 'Error al eliminar empleo', 'error');
        }
    } catch (error) {
        console.error('Error:', error);
        mostrarMensaje('Error al conectar con el servidor', 'error');
    }
}

// Mostrar mensaje
function mostrarMensaje(texto, tipo) {
    messageDiv.textContent = texto;
    messageDiv.className = `message ${tipo}`;
    
    setTimeout(() => {
        messageDiv.className = 'message';
    }, 5000);
}

// Escapar HTML
function escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
}





