// Banco oficial de 24 preguntas de Trivia (8 cursos x 3 niveles de dificultad).
// Datos puros compartidos entre servidor y clientes (el servidor oculta `answer` hasta revelar).

export const TRIVIA_COURSES = [
  'Marketing y Medios Sociales',
  'Seguridad de la Información',
  'Internet de las Cosas',
  'Inteligencia de Negocios',
  'Redes y Comunicaciones II',
  'Ingeniería del Software II',
  'Deontología y Derecho Informático',
  'Arquitectura Basada en Microservicios',
];

export const TRIVIA_DIFFICULTY_LABEL = {
  facil: 'Fácil',
  media: 'Media',
  dificil: 'Difícil',
};

export const TRIVIA_OPTION_LETTERS = ['A', 'B', 'C', 'D'];

export const TRIVIA_QUESTIONS = [
  // 1. Marketing y Medios Sociales
  {
    id: 1,
    course: 'Marketing y Medios Sociales',
    difficulty: 'facil',
    prompt: 'Una campaña digital consigue incrementar considerablemente su alcance y número de interacciones, pero las ventas permanecen constantes. ¿Qué debería analizar prioritariamente la empresa?',
    options: [
      'La cantidad de publicaciones realizadas por sus competidores',
      'El número total de seguidores acumulados',
      'El embudo de conversión y las posibles barreras que impiden completar la compra',
      'La frecuencia de publicación, independientemente del comportamiento del consumidor',
    ],
    answer: 2,
  },
  {
    id: 2,
    course: 'Marketing y Medios Sociales',
    difficulty: 'media',
    prompt: 'Un sitio web recibe numerosas impresiones orgánicas en Google, pero presenta un bajo porcentaje de clics (CTR). ¿Qué estrategia SEO sería la más adecuada?',
    options: [
      'Optimizar los títulos y metadescripciones según la intención de búsqueda del usuario',
      'Incrementar exclusivamente la inversión en publicidad pagada',
      'Aumentar indiscriminadamente la densidad de palabras clave',
      'Eliminar las páginas con mayor número de impresiones',
    ],
    answer: 0,
  },
  {
    id: 3,
    course: 'Marketing y Medios Sociales',
    difficulty: 'dificil',
    prompt: 'Una empresa invierte S/ 12 000 en actividades de marketing y S/ 3 000 en ventas, logrando adquirir 300 nuevos clientes. Si el valor del ciclo de vida de cada cliente (LTV) es de S/ 180, ¿cuál es su CAC y la relación LTV/CAC?',
    options: [
      'CAC de S/ 40 y relación de 4,5:1',
      'CAC de S/ 50 y relación de 3,6:1',
      'CAC de S/ 60 y relación de 3:1',
      'CAC de S/ 45 y relación de 4:1',
    ],
    answer: 1,
  },

  // 2. Seguridad de la Información
  {
    id: 4,
    course: 'Seguridad de la Información',
    difficulty: 'facil',
    prompt: '¿Qué afirmación es correcta respecto a una vulnerabilidad en seguridad de la información?',
    options: [
      'Solo se origina por defectos técnicos negativos, como sistemas sin parches o claves débiles',
      'Produce daño inmediato al activo apenas existe, aunque no haya ninguna amenaza presente',
      'Puede derivarse incluso de una característica positiva del activo (como la portabilidad de una laptop) y requiere una amenaza para generar daño',
      'Desaparece por completo al aplicar un control preventivo, eliminando todo riesgo residual',
    ],
    answer: 2,
  },
  {
    id: 5,
    course: 'Seguridad de la Información',
    difficulty: 'media',
    prompt: 'Al integrar la biometría en una estrategia de seguridad, ¿qué principio de diseño evita que un ataque escale de forma masiva?',
    options: [
      'Exigir obligatoriamente triple factor de autenticación incluso en operaciones de bajo riesgo',
      'No utilizar la representación de la característica corporal como un secreto ni almacenarla en una ubicación centralizada',
      'Reemplazar la biometría fisiológica por contraseñas con cambio obligatorio cada seis meses',
      'Guardar las plantillas biométricas sin cifrar en un servidor interno separado de la red',
    ],
    answer: 1,
  },
  {
    id: 6,
    course: 'Seguridad de la Información',
    difficulty: 'dificil',
    prompt: 'Un auditor de sistemas llega con un USB y exige de inmediato una copia íntegra de la base de datos de producción para investigar una presunta manipulación de registros. ¿Cuál es el proceder correcto?',
    options: [
      'Entregarle la copia en su USB en el acto para evitar una opinión de auditoría denegada',
      'Entregarle una copia con los datos enmascarados y alterados, bajo la misma regla que aplica a los desarrolladores',
      'Negarle cualquier acceso a datos reales porque la base de producción es confidencial y nadie externo puede consultarla',
      'Validar la autorización formal con la administración, documentar el pedido y habilitarle acceso a los datos en un equipo controlado y monitoreado que preserve la trazabilidad',
    ],
    answer: 3,
  },

  // 3. Internet de las Cosas
  {
    id: 7,
    course: 'Internet de las Cosas',
    difficulty: 'facil',
    prompt: 'En una arquitectura IoT de cuatro capas, ¿qué función distingue a un sensor de un actuador dentro del proceso de interacción con el entorno físico?',
    options: [
      'Transformar instrucciones digitales en acciones físicas sobre el entorno',
      'Convertir magnitudes físicas en señales susceptibles de ser interpretadas y procesadas por un sistema electrónico',
      'Procesar las señales adquiridas para determinar las acciones que debe ejecutar el sistema',
      'Adaptar y transmitir las señales digitales mediante protocolos de comunicación hacia dispositivos remotos',
    ],
    answer: 1,
  },
  {
    id: 8,
    course: 'Internet de las Cosas',
    difficulty: 'media',
    prompt: 'Una red de dispositivos IoT con recursos computacionales limitados necesita transmitir información a múltiples aplicaciones consumidoras, evitando solicitudes periódicas y sin conocer la identidad de los destinatarios. ¿Qué mecanismo satisface mejor estos requerimientos?',
    options: [
      'CoAP mediante un modelo de comunicación solicitud-respuesta',
      'HTTP mediante consultas periódicas a una API REST',
      'WebSocket mediante conexiones bidireccionales persistentes entre clientes y servidor',
      'MQTT mediante un modelo de publicación/suscripción basado en temas y gestionado por un bróker',
    ],
    answer: 3,
  },
  {
    id: 9,
    course: 'Internet de las Cosas',
    difficulty: 'dificil',
    prompt: 'Una planta industrial con sensores IoT que generan grandes volúmenes de datos debe detectar anomalías, activar respuestas inmediatas y mantener su operación crítica ante cortes de conexión con la nube. ¿Qué estrategia arquitectónica satisface mejor estos requerimientos?',
    options: [
      'Centralizar el procesamiento en un clúster de servidores remotos y utilizar balanceo de carga para distribuir las solicitudes',
      'Implementar almacenamiento temporal en los dispositivos y delegar la detección de anomalías a servicios de procesamiento en la nube',
      'Distribuir el procesamiento y la ejecución de reglas críticas en nodos cercanos al origen de los datos, enviando información relevante a la nube para su análisis y almacenamiento',
      'Implementar un bróker MQTT local para gestionar la mensajería, manteniendo la ejecución de las reglas de decisión en un servidor remoto',
    ],
    answer: 2,
  },

  // 4. Inteligencia de Negocios
  {
    id: 10,
    course: 'Inteligencia de Negocios',
    difficulty: 'facil',
    prompt: '¿Cuál es la diferencia principal entre una base OLTP y un Data Mart / Data Warehouse en un flujo BI?',
    options: [
      'El OLTP almacena datos desnormalizados para acelerar reportes históricos, mientras el Data Mart está altamente normalizado (3FN)',
      'El OLTP está optimizado para operaciones transaccionales concurrentes del día a día, mientras el Data Mart integra datos históricos en un modelo dimensional para consultas analíticas',
      'El Data Mart reemplaza físicamente al OLTP una vez ejecutado el proceso ETL para evitar redundancia',
      'El OLTP solo usa claves sustitutas (SK), mientras el Data Mart trabaja exclusivamente con claves naturales',
    ],
    answer: 1,
  },
  {
    id: 11,
    course: 'Inteligencia de Negocios',
    difficulty: 'media',
    prompt: 'Al diseñar un modelo dimensional bajo metodología Kimball, ¿cuál de los siguientes errores provoca duplicación de medidas al consultar un reporte?',
    options: [
      'Usar claves sustitutas (SK) en lugar de claves de negocio (BK) en las dimensiones',
      'Compartir dimensiones conformadas entre dos tablas de hechos distintas',
      'Hacer un JOIN directo entre dos tablas de hechos con distinto grano (por ejemplo, planes 1:N sesiones) sin agregar antes',
      'Colocar atributos descriptivos numéricos (como ciclo o código postal) dentro de una tabla de dimensión',
    ],
    answer: 2,
  },
  {
    id: 12,
    course: 'Inteligencia de Negocios',
    difficulty: 'dificil',
    prompt: 'Un estudiante pasa del ciclo VI al ciclo VIII a mitad del periodo y necesitas conservar su ciclo histórico sin sobrescribir el pasado, además de medir «Antes vs. Durante» con un KPI. ¿Qué diseño es correcto?',
    options: [
      'Aplicar SCD Tipo 1 en DimEstudiante e incluir la fórmula (Durante − Antes) / Antes directamente como definición base del KPI',
      'Aplicar SCD Tipo 2 (valid_from / valid_to) en DimEstudiante, usar una misma fórmula normalizada para cada medición del KPI con semáforo, y calcular el impacto (Final − Inicial) aparte en el reporte',
      'Promover el atributo Ciclo a una nueva tabla de hechos y recalcular todos los registros históricos con UPDATE sobre el Data Mart',
      'Mantener DimEstudiante como SCD Tipo 0 y guardar el porcentaje de mejora dentro de la tabla de hechos como medida aditiva',
    ],
    answer: 1,
  },

  // 5. Redes y Comunicaciones II
  {
    id: 13,
    course: 'Redes y Comunicaciones II',
    difficulty: 'facil',
    prompt: 'En la terminología de impresión de Windows Server 2025, ¿cuál es la diferencia exacta entre un dispositivo de impresión (print device) y una impresora (printer)?',
    options: [
      'El dispositivo de impresión es el hardware físico que imprime el documento, mientras que la impresora es la interfaz lógica de software con la que el sistema operativo gestiona los trabajos y la cola de impresión',
      'La impresora es el equipo físico conectado a la red y el dispositivo de impresión es únicamente el controlador (driver) instalado en el cliente',
      'Ambos términos significan lo mismo; solo cambia el nombre dependiendo de si el equipo se conecta por puerto USB o por puerto TCP/IP estándar',
      'El dispositivo de impresión es el servicio Print Spooler y la impresora es el servidor físico donde se instala el rol',
    ],
    answer: 0,
  },
  {
    id: 14,
    course: 'Redes y Comunicaciones II',
    difficulty: 'media',
    prompt: 'En un servidor de archivos con Windows Server 2025, un usuario accede por red a una carpeta compartida donde tiene el permiso de recurso compartido (SMB) en Lectura, pero en permisos NTFS pertenece a un grupo con Control total. ¿Cuál será su permiso efectivo desde la red?',
    options: [
      'Control total, porque los permisos NTFS siempre anulan a los permisos de recurso compartido SMB',
      'Lectura y escritura, ya que Windows Server combina ambos conjuntos y otorga el nivel más permisivo',
      'Solo lectura, porque al acceder por red Windows evalúa ambos niveles y aplica el permiso más restrictivo entre SMB y NTFS',
      'Acceso denegado, debido a que existe una contradicción directa entre SMB y NTFS que bloquea automáticamente la sesión',
    ],
    answer: 2,
  },
  {
    id: 15,
    course: 'Redes y Comunicaciones II',
    difficulty: 'dificil',
    prompt: 'Un administrador debe alojar dos sitios web distintos (intranet.empresa.local y portal.empresa.local) en un mismo servidor IIS sobre Windows Server 2025, compartiendo una sola IP y los puertos 80 y 443. ¿Qué configuración garantiza que ambos respondan simultáneamente y que una caída en uno no afecte al otro?',
    options: [
      'Ubicar ambos sitios en el mismo Application Pool sin especificar nombre de host, dejando que IIS los diferencie por la ruta física en C:\\inetpub\\wwwroot',
      'Configurar un Nombre de host (Host Name) distinto en los enlaces (Bindings) de cada sitio —habilitando SNI en HTTPS— y asignar a cada sitio un Application Pool independiente para aislar sus procesos de trabajo (w3wp.exe)',
      'Cambiar obligatoriamente el puerto de escucha del segundo sitio a 8080 y 8443, ya que IIS no permite reutilizar la misma IP y puerto TCP en dos sitios activos',
      'Detener el servicio W3SVC del sitio predeterminado y crear un directorio virtual compartido para ambos dominios en el puerto 80',
    ],
    answer: 1,
  },

  // 6. Ingeniería del Software II
  {
    id: 16,
    course: 'Ingeniería del Software II',
    difficulty: 'facil',
    prompt: '¿Qué busca principalmente la práctica de Integración Continua (CI)?',
    options: [
      'Desplegar a producción sin ejecutar pruebas',
      'Integrar cambios con frecuencia y validarlos con pruebas automáticas',
      'Concentrar todo el código fuente en un único archivo',
      'Evitar el uso de ramas en el control de versiones',
    ],
    answer: 1,
  },
  {
    id: 17,
    course: 'Ingeniería del Software II',
    difficulty: 'media',
    prompt: 'En los principios SOLID, ¿qué establece la "S" (Responsabilidad Única)?',
    options: [
      'Todo el sistema debe concentrarse en una sola clase',
      'Solo un desarrollador puede editar cada archivo',
      'Cada módulo o clase debe tener una única razón para cambiar',
      'Las bases de datos no deben tener claves foráneas',
    ],
    answer: 2,
  },
  {
    id: 18,
    course: 'Ingeniería del Software II',
    difficulty: 'dificil',
    prompt: '¿Qué tipo de prueba verifica la interacción correcta entre varios módulos trabajando juntos?',
    options: [
      'Prueba de integración',
      'Revisión ortográfica de comentarios',
      'Minificación de archivos estáticos',
      'Formateo automático de sangría',
    ],
    answer: 0,
  },

  // 7. Deontología y Derecho Informático
  {
    id: 19,
    course: 'Deontología y Derecho Informático',
    difficulty: 'facil',
    prompt: 'Un ingeniero de sistemas descubre una vulnerabilidad que compromete los datos de los clientes, pero su jefe le ordena ocultarla para cumplir con el plazo de entrega. ¿Cómo debería actuar de acuerdo con la deontología profesional?',
    options: [
      'Cumplir la orden, ya que la responsabilidad corresponde exclusivamente a su superior',
      'Publicar inmediatamente la vulnerabilidad en redes sociales',
      'Documentar el riesgo, comunicarlo por los canales correspondientes y proponer medidas correctivas',
      'Entregar el sistema y corregir la vulnerabilidad únicamente si ocurre un incidente',
    ],
    answer: 2,
  },
  {
    id: 20,
    course: 'Deontología y Derecho Informático',
    difficulty: 'media',
    prompt: 'Una empresa recopila datos personales para gestionar compras en línea y posteriormente decide utilizarlos para campañas publicitarias no informadas inicialmente. ¿Qué principios de protección de datos se ven principalmente comprometidos?',
    options: [
      'Calidad y disponibilidad de la información',
      'Finalidad y consentimiento, cuando este resulte exigible',
      'Integridad y neutralidad tecnológica',
      'Interoperabilidad y portabilidad de la información',
    ],
    answer: 1,
  },
  {
    id: 21,
    course: 'Deontología y Derecho Informático',
    difficulty: 'dificil',
    prompt: 'Una empresa comercializa un software desarrollado por sus trabajadores que incorpora bibliotecas de código abierto. ¿Qué debe verificar antes de distribuirlo legalmente?',
    options: [
      'Únicamente que las bibliotecas estén disponibles gratuitamente en Internet',
      'Que el software haya sido registrado previamente como patente',
      'Que los desarrolladores hayan renunciado a todos sus derechos morales',
      'La titularidad de los derechos patrimoniales, la compatibilidad de las licencias y las obligaciones de atribución y distribución',
    ],
    answer: 3,
  },

  // 8. Arquitectura Basada en Microservicios
  {
    id: 22,
    course: 'Arquitectura Basada en Microservicios',
    difficulty: 'facil',
    prompt: '¿Cuál es una característica esencial de una arquitectura de microservicios?',
    options: [
      'Todos los módulos se empaquetan en un único binario monolítico',
      'No utiliza redes ni APIs para comunicarse entre componentes',
      'Divide el sistema en servicios pequeños, autónomos y desplegables aparte',
      'Exige usar un único lenguaje de programación en todo el sistema',
    ],
    answer: 2,
  },
  {
    id: 23,
    course: 'Arquitectura Basada en Microservicios',
    difficulty: 'media',
    prompt: '¿Qué rol cumple un API Gateway en una arquitectura de microservicios?',
    options: [
      'Reemplazar las bases de datos por archivos de texto',
      'Compilar el código frontend dentro del navegador',
      'Eliminar la necesidad de monitoreo y registros de logs',
      'Actuar como punto único de entrada para enrutamiento, auth y control',
    ],
    answer: 3,
  },
  {
    id: 24,
    course: 'Arquitectura Basada en Microservicios',
    difficulty: 'dificil',
    prompt: '¿Para qué sirve el patrón Circuit Breaker entre microservicios?',
    options: [
      'Cortar el suministro eléctrico de un servidor sobrecargado',
      'Evitar fallos en cascada deteniendo llamadas a un servicio que falla',
      'Duplicar cada solicitud HTTP para acelerar la respuesta',
      'Fusionar varios microservicios en un solo proceso',
    ],
    answer: 1,
  },
];
