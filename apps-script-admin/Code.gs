/** Administrador seguro de herramientas de Gestión Administrativa C4.
 * Desplegar como aplicación web de Apps Script ejecutada como propietario.
 * La contraseña inicial se configura manualmente en Propiedades del script:
 * ADMIN_PASSWORD_HASH y ADMIN_PASSWORD_SALT. Nunca guardar la contraseña en GitHub.
 */
const ADMIN_CONFIG_KEY = 'REMOTE_TOOLS_CONFIG';
const ADMIN_SESSION_PREFIX = 'ADMIN_SESSION_';
const ADMIN_SESSION_SECONDS = 1800;
const ADMIN_ALLOWED_HOST = 'https://juanptorrilla.github.io';

function doGet(e) {
  const p = (e && e.parameter) || {};
  if (p.data === 'tools' && p.callback && /^[A-Za-z_$][0-9A-Za-z_$\.]*$/.test(p.callback)) {
    const data = JSON.stringify(getPublicTools_()).replace(/</g, '\\u003c');
    return ContentService.createTextOutput(p.callback + '(' + data + ');')
      .setMimeType(ContentService.MimeType.JAVASCRIPT);
  }
  return HtmlService.createTemplateFromFile('Admin')
    .evaluate().setTitle('Administrar herramientas · Gestión Administrativa C4')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1')
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}

function include(filename) {
  return HtmlService.createHtmlOutputFromFile(filename).getContent();
}

function getPublicTools_() {
  const raw = PropertiesService.getScriptProperties().getProperty(ADMIN_CONFIG_KEY);
  if (!raw) return { tools: [], hiddenBuiltins: [], updatedAt: null };
  try {
    const obj = JSON.parse(raw);
    return { tools: sanitizeTools_(obj.tools || []), hiddenBuiltins: sanitizeHiddenBuiltins_(obj.hiddenBuiltins || []), updatedAt: obj.updatedAt || null };
  } catch (err) {
    throw new Error('La configuración de herramientas está dañada. No se modificó.');
  }
}

function listTools() {
  return getPublicTools_();
}

function loginAdmin(password) {
  const props = PropertiesService.getScriptProperties();
  const salt = props.getProperty('ADMIN_PASSWORD_SALT');
  const expected = props.getProperty('ADMIN_PASSWORD_HASH');
  if (!salt || !expected) throw new Error('El administrador todavía no fue configurado.');
  const cache = CacheService.getScriptCache();
  // Apps Script ejecutado como propietario puede no exponer una identidad
  // distinta para visitantes anónimos. En ese caso no se aplica un bloqueo
  // global que permitiría que un tercero bloquee a todos los administradores.
  const activeUserKey = Session.getTemporaryActiveUserKey();
  const lockKey = activeUserKey
    ? 'ADMIN_FAIL_' + Utilities.base64EncodeWebSafe(
        Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, activeUserKey)
      ).slice(0, 20)
    : null;
  const failures = lockKey ? Number(cache.get(lockKey) || 0) : 0;
  if (lockKey && failures >= 6) throw new Error('Demasiados intentos. Esperá 15 minutos.');
  const actual = hashPassword_(String(password || ''), salt);
  if (!constantTimeEquals_(actual, expected)) {
    if (lockKey) cache.put(lockKey, String(failures + 1), 900);
    throw new Error('Contraseña incorrecta.');
  }
  if (lockKey) cache.remove(lockKey);
  const token = Utilities.getUuid() + Utilities.getUuid();
  cache.put(ADMIN_SESSION_PREFIX + token, '1', ADMIN_SESSION_SECONDS);
  return { token: token, expiresIn: ADMIN_SESSION_SECONDS };
}

function saveTools(token, tools, hiddenBuiltins) {
  requireSession_(token);
  const clean = sanitizeTools_(tools);
  const hidden = sanitizeHiddenBuiltins_(hiddenBuiltins || []);
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    PropertiesService.getScriptProperties().setProperty(ADMIN_CONFIG_KEY, JSON.stringify({
      tools: clean,
      hiddenBuiltins: hidden,
      updatedAt: new Date().toISOString()
    }));
  } finally {
    lock.releaseLock();
  }
  return { ok: true, tools: clean, hiddenBuiltins: hidden };
}

function changeAdminPassword(token, currentPassword, newPassword) {
  requireSession_(token);
  const props = PropertiesService.getScriptProperties();
  const salt = props.getProperty('ADMIN_PASSWORD_SALT');
  const expected = props.getProperty('ADMIN_PASSWORD_HASH');
  if (!constantTimeEquals_(hashPassword_(String(currentPassword || ''), salt), expected)) {
    throw new Error('La contraseña actual no es correcta.');
  }
  const next = String(newPassword || '');
  if (next.length < 14) throw new Error('La nueva contraseña debe tener al menos 14 caracteres.');
  const nextSalt = Utilities.getUuid() + Utilities.getUuid();
  props.setProperties({
    ADMIN_PASSWORD_SALT: nextSalt,
    ADMIN_PASSWORD_HASH: hashPassword_(next, nextSalt)
  }, false);
  CacheService.getScriptCache().remove(ADMIN_SESSION_PREFIX + token);
  return { ok: true };
}

function logoutAdmin(token) {
  if (token) CacheService.getScriptCache().remove(ADMIN_SESSION_PREFIX + token);
  return { ok: true };
}

function requireSession_(token) {
  if (!token || CacheService.getScriptCache().get(ADMIN_SESSION_PREFIX + token) !== '1') {
    throw new Error('La sesión venció. Volvé a ingresar la contraseña.');
  }
}

function hashPassword_(password, salt) {
  let value = String(salt) + ':' + String(password);
  for (let i = 0; i < 12000; i++) {
    const bytes = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, value, Utilities.Charset.UTF_8);
    value = Utilities.base64Encode(bytes);
  }
  return value;
}

function constantTimeEquals_(a, b) {
  a = String(a || ''); b = String(b || '');
  let diff = a.length ^ b.length;
  const n = Math.max(a.length, b.length);
  for (let i = 0; i < n; i++) diff |= (a.charCodeAt(i % (a.length || 1)) || 0) ^ (b.charCodeAt(i % (b.length || 1)) || 0);
  return diff === 0;
}

const BUILTIN_MENU_IDS = [
  'relevamiento','suaci','suaci-sheet','suaci-map','buscador-actas',
  'extracciones','extracciones-sheet','extracciones-book',
  'puntuales','puntuales-sheet','puntuales-map',
  'presupuestos','agenda','tablero','base-general'
];

function sanitizeHiddenBuiltins_(ids) {
  if (!Array.isArray(ids)) throw new Error('La configuración de elementos ocultos no es válida.');
  return ids.filter(function(id, index, all) {
    return BUILTIN_MENU_IDS.indexOf(String(id)) !== -1 && all.indexOf(id) === index;
  });
}

function sanitizeTools_(tools) {
  if (!Array.isArray(tools) || tools.length > 60) throw new Error('La lista debe contener hasta 60 herramientas.');
  const seen = {};
  return tools.map(function(t) {
    const title = String(t && t.title || '').trim().slice(0, 70);
    const description = String(t && t.description || '').trim().slice(0, 140);
    const icon = String(t && t.icon || '🔗').trim().slice(0, 8);
    const url = String(t && t.url || '').trim();
    const account = String(t && t.account || 'Sin especificar').trim().slice(0, 120);
    const resourceType = String(t && t.resourceType || 'Enlace').trim().slice(0, 40);
    if (!title) throw new Error('Cada herramienta necesita un nombre.');
    if (!/^https:\/\//i.test(url)) throw new Error('Solo se permiten direcciones HTTPS.');
    const parsed = url.match(/^https:\/\/([^/?#]+)(?:[/?#]|$)/i);
    if (!parsed || /^(localhost|127\.0\.0\.1)(:|$)/i.test(parsed[1])) throw new Error('Dirección web no válida.');
    if (!account) throw new Error('Seleccioná la cuenta propietaria de cada recurso.');
    if (account !== 'Sin especificar' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(account)) throw new Error('La cuenta debe ser una dirección de correo válida.');
    if (!resourceType) throw new Error('Seleccioná el tipo de recurso.');
    const key = title.toLocaleLowerCase();
    if (seen[key]) throw new Error('Hay dos herramientas con el mismo nombre.');
    seen[key] = true;
    return { title: title, description: description, icon: icon || '🔗', url: url, account: account, resourceType: resourceType };
  });
}

/** CONFIGURACIÓN INICIAL:
 * 1) Elegí una contraseña única de al menos 14 caracteres.
 * 2) Reemplazá SOLO el texto de ejemplo por esa contraseña.
 * 3) Ejecutá esta función una vez desde el editor de Apps Script.
 * 4) Volvé a reemplazar el texto por el ejemplo y guardá el proyecto.
 * No compartas el proyecto con usuarios que no deban administrar herramientas.
 */
function configurarClaveInicial() {
  const initialPassword = 'REEMPLAZAR_POR_TU_CLAVE_UNICA_DE_14_CARACTERES_O_MAS';
  if (initialPassword.indexOf('REEMPLAZAR_') === 0 || initialPassword.length < 14) {
    throw new Error('Configurá una contraseña única de al menos 14 caracteres antes de ejecutar.');
  }
  const props = PropertiesService.getScriptProperties();
  if (props.getProperty('ADMIN_PASSWORD_HASH')) {
    throw new Error('Ya existe una contraseña. Usá el cambio de contraseña desde el administrador.');
  }
  const salt = Utilities.getUuid() + Utilities.getUuid();
  props.setProperties({
    ADMIN_PASSWORD_SALT: salt,
    ADMIN_PASSWORD_HASH: hashPassword_(initialPassword, salt)
  }, false);
  return 'Contraseña inicial guardada de forma hash.';
}

/** Ejecutar manualmente desde el editor solo para comprobar la configuración. */
function verificarConfiguracionAdministrador() {
  const p = PropertiesService.getScriptProperties();
  if (!p.getProperty('ADMIN_PASSWORD_HASH') || !p.getProperty('ADMIN_PASSWORD_SALT')) {
    throw new Error('Faltan ADMIN_PASSWORD_HASH y ADMIN_PASSWORD_SALT en Propiedades del script.');
  }
  return 'Configuración de administrador presente.';
}
