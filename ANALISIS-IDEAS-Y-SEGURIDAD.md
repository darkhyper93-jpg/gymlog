GYMLOG — ANÁLISIS DE IDEAS, SEGURIDAD Y RED TEAM

Consolidación de dos rondas de ideas (auditoría barata, seguridad del backend, optimización y
features). Para cada idea: veredicto para TU arquitectura, cómo implementarla, qué vulnerabilidad
podría generar y cómo eliminarla, y —donde aplica— cómo te atacaría yo y cómo te defendés.

Tu arquitectura (punto de partida, ya verificado): React (PWA) → backend Express/Prisma → Postgres
en Supabase, con la Data API de Supabase APAGADA y sin supabase-js. La seguridad NO está delegada a
la base (RLS); recae 100% en tu backend: middleware JWT + scoping por userId en cada endpoint.
Prisma se conecta con el rol dueño de la base (ignora RLS). La auditoría previa confirmó que el
aislamiento por usuario y la validación de input son sólidos. Esto es lo correcto y define qué
consejos aplican y cuáles no.


══════════════════════════════════════════════════════════════════════════════
PARTE 1 — PROCESO DE AUDITORÍA BARATO (ahorro de tokens)
══════════════════════════════════════════════════════════════════════════════

1) DELTA AUDIT — auditar solo el git diff, nunca toda la app.
· Veredicto: buena. Es lo que ya hacemos (auditamos cambios, no el repo entero).
· Cómo: un script local que haga `git diff` de los últimos cambios y lo pegás al prompt, junto
  al archivo afectado si es chico.
· Vulnerabilidad que genera: punto ciego — el diff suelto pierde problemas que solo se ven en
  contexto (interacciones entre archivos, fallas de arquitectura).
· Cómo eliminarla: diff-audit para el día a día, y cada tanto una auditoría full (como la que
  hicimos) que es la que caza lo arquitectónico.

2) SECURITY LINTER — un system prompt fijo, especializado en Express/Prisma/IDOR.
· Veredicto: buena, barata, reutilizable.
· Cómo: guardás un prompt tipo "actuá como security engineer senior en Express+Prisma; analizá
  este diff de API REST; reportá solo fallos críticos, IDOR o fugas de datos; andá directo a la
  vulnerabilidad y el fix, sin explicar el código".
· Vulnerabilidad: falsa tranquilidad si solo mira el diff, o que aluciné un fix.
· Cómo eliminarla: que cite archivo+línea, que diga explícito "no encontré nada", y verificar
  todo fix antes de aplicarlo (no auto-merge).

3) AUDITORÍA FOCALIZADA — pasarle solo el middleware JWT + un controlador Prisma representativo.
· Veredicto: muy buena, y es la versión correcta de lo que el primer mensaje proponía para RLS.
  Como tu seguridad vive en el middleware y el scoping, auditás eso, no toda la app.
· Cómo: extraés `auth.ts` (requireAuth/getUserId) y un router como `sets.ts`, y preguntás:
  "¿hay alguna vulnerabilidad IDOR que permita leer o modificar registros de otro usuario pasando
  otro id en params o body?".
· Vulnerabilidad: revisar un controlador y asumir que el resto está igual de bien.
· Cómo eliminarla: revisar un representante de cada patrón (uno con :id, uno con propiedad
  transitiva como routine-days, uno de creación), no uno solo.

YA IMPLEMENTADA(PARTE 1(PUNTOS 1-3))

══════════════════════════════════════════════════════════════════════════════
PARTE 2 — TU SEGURIDAD REAL (el backend)
══════════════════════════════════════════════════════════════════════════════

4) PREVENCIÓN DE IDOR POR DISEÑO — todo query de Prisma scopeado por userId.
· Veredicto: es EL principio de seguridad de tu app, y ya lo cumplís. Nunca
  `findUnique({ where: { id } })` solo; siempre `findFirst({ where: { id, userId } })` o
  propiedad transitiva (set→exercise→userId, item→day→routine→userId). La auditoría lo verificó.
· Cómo (mantenerlo): que CADA endpoint nuevo arranque por `getUserId(req)` y filtre por ese id;
  jamás confiar en un id del cliente sin cruzarlo con el dueño.
· Vulnerabilidad que genera si se rompe: un solo endpoint que olvide el userId = IDOR (un usuario
  lee/edita datos de otro).
· Cómo eliminarla: el fuzzing del punto 7 + la auditoría focalizada del punto 3 en cada feature.

5) VALIDACIÓN DE JWT — expiración y (si hace falta) revocación.
· Veredicto: parcialmente cubierto, con una limitación conocida. Tu `jwt.verify` ya valida la
  firma y la expiración. PERO el token dura 30 días y NO hay revocación: el logout solo borra el
  token del navegador; del lado servidor sigue válido hasta que expira. Si un token se filtra, no
  lo podés matar.
· Cómo mejorarlo (opcional, para 3 usuarios es prioridad baja): bajar la expiración, o agregar un
  campo `tokenVersion` por usuario y meterlo en el token; al verificar, comparás versiones, y para
  invalidar todas las sesiones de alguien subís su versión.
· Vulnerabilidad: token filtrado = acceso por hasta 30 días sin forma de cortarlo.
· Cómo eliminarla: lo de tokenVersion, o expiración corta + refresh (más complejo; no lo necesitás
  todavía).

6) VALIDACIÓN DE PAYLOAD EN EL SERVIDOR — nunca confiar en lo que manda React.
· Veredicto: ya lo cumplís con tus parsers manuales (validan tipos y rangos: peso ≥ 0, reps entero
  > 0, rir ≥ 0). El consejo de Zod/Joi es un upgrade opcional, no una falla.
· Cómo (si querés formalizar): mover esas validaciones a esquemas Zod, que dan errores más claros y
  tipos derivados. Detalle: tu app NO limita el RIR a 0–5 como sugería el mensaje; si querés ese
  tope, agregalo al parser, pero es decisión de dominio, no seguridad.
· Vulnerabilidad: un endpoint nuevo que olvide validar y meta basura en la base.
· Cómo eliminarla: que validar el body sea el primer paso de todo handler (lo es hoy).

7) FUZZING — mandar JWTs malformados/expirados, ids ajenos y datos basura a los endpoints.
· Veredicto: la mejor de todo el mensaje para tu caso, porque ataca tu verdadera capa (los
  validadores y el scoping de Express). Es tu "Red Team" práctico.
· Cómo: un script que le pegue a tus endpoints con (a) sin token, (b) token expirado/firmado con
  otro secreto, (c) token válido tuyo pero pidiendo ids de otro usuario, (d) bodies inválidos
  (negativos, tipos cambiados, payloads gigantes). Registrás qué responde cada uno.
· Lo esperado (defensa correcta): (a)(b) → 401; (c) → 404 (no 200 con datos ajenos); (d) → 400.
· Vulnerabilidad que GENERA el fuzzing mismo: si lo corrés contra PRODUCCIÓN, ensuciás datos
  reales, gatillás el rate limit o gastás cuota de push.
· Cómo eliminarla: fuzzeá contra una instancia local o un usuario de prueba descartable, NUNCA
  contra tu data real. Si algo crashea o devuelve datos ajenos, recién ahí usás la IA con el log.


══════════════════════════════════════════════════════════════════════════════
PARTE 3 — RED TEAM: cómo te atacaría yo, y cómo te defendés
══════════════════════════════════════════════════════════════════════════════

Esto responde directo a "si fueras a atacar, cómo lo harías y cómo nos defendemos". Ordenado por
impacto.

A) FORJAR TOKENS si JWT_SECRET no está bien seteado. ESTE ES EL DE MAYOR IMPACTO.
· Ataque: tu código tiene un secreto de fallback hardcodeado ('dev-gymlog-secret-cambialo-en-
  produccion') que está EN EL REPO. Si en Render la env `JWT_SECRET` no está seteada, el server
  firma con ese secreto público → cualquiera que lea tu repo puede generar un token válido para
  CUALQUIER usuario y entrar como él. Es game over total.
· Defensa: confirmá YA que `JWT_SECRET` está seteada en Render con un valor largo y aleatorio,
  distinto del fallback. Idealmente, que el server se niegue a arrancar en producción si la env no
  está (fail-fast) en vez de caer al fallback. Es lo primero que yo revisaría.

B) IDOR — pedir datos de otro usuario cambiando el id.
· Ataque: con mi propio token, hago GET/PATCH/DELETE a /exercises/:id, /sets/:id,
  /routine-days/:id, etc., con ids que no son míos, a ver si alguno responde 200.
· Defensa: ya la tenés — todo filtra por userId y devuelve 404 si no es tuyo. Se mantiene con el
  fuzzing del punto 7 en cada feature nueva.

C) ENDPOINTS SIN AUTENTICAR.
· Ataque: pegarle a las rutas de datos sin token, a ver si alguna se olvidó del middleware.
· Defensa: ya la tenés — `requireAuth` está en todas las rutas de datos; solo /health y /auth son
  públicas, y /push/send-daily ahora exige CRON_SECRET (lo arreglamos).

D) FUERZA BRUTA al login.
· Ataque: miles de intentos de password contra /auth/login.
· Defensa: ya tenés rate limit (20 por 15 min en /auth). Reforzable bajando el límite si querés.

E) ABUSO DE INPUT / DoS liviano.
· Ataque: mandar un body enorme o miles de requests para tumbar el server o llenar la base.
· Defensa: `express.json()` ya limita el body (~100kb por defecto). Para más, podés bajar ese
  límite y sumar rate limit global. Tu instancia de Render es chica, así que un límite global no
  estaría de más si algún día abrís a más gente.

F) ROBO DE TOKEN (XSS / dispositivo ajeno).
· Ataque: si lográs inyectar JS o agarrar el localStorage, te llevás el token (vive 30 días).
· Defensa: React escapa el HTML por defecto (no metas dangerouslySetInnerHTML); y para acotar el
  daño de un token robado, lo de tokenVersion del punto 5.

G) CORS / origen.
· Ataque: una web maliciosa intenta llamar a tu API desde el navegador de la víctima.
· Defensa: ya tenés CORS_ORIGIN limitado al dominio del front en producción. Confirmá que apunte
  exactamente a tu front (sin barra final, https).

Resumen del Red Team: tu única brecha potencial REAL hoy es A (que JWT_SECRET no esté seteado en
Render). El resto ya está defendido. Por eso, antes que cualquier feature, verificá A.


══════════════════════════════════════════════════════════════════════════════
PARTE 4 — RLS DE SUPABASE (por qué NO aplica a tu caso)
══════════════════════════════════════════════════════════════════════════════

El primer mensaje insistía con blindar RLS. El segundo se corrigió solo y tiene razón: en tu
arquitectura las RLS son casi irrelevantes. Solo protegen a los roles que usa la Data API
(PostgREST), y vos la tenés apagada; además Prisma entra con el rol dueño que ignora las RLS. O
sea, escribir políticas RLS no te suma seguridad real hoy. Solo importaría si algún día prendés la
Data API o migrás a supabase-js. Recomendación: dejala apagada; tu API propia + Data API off ya es
más cerrado que RLS. Lo dejo anotado, no para hacer ahora.


══════════════════════════════════════════════════════════════════════════════
PARTE 5 — GASTO DE TOKENS / DÓNDE INVERTIR
══════════════════════════════════════════════════════════════════════════════

8) OPTIMIZAR QUERIES/ARQUITECTURA (índices Postgres, "10x más rápida") en vez de auditoría básica.
· Veredicto: buena filosofía de gasto, pero para TU app el impacto es chico: es personal, pocas
  tablas, poco volumen, y ya tenés un índice en WorkoutSet (exerciseId, date).
· Cómo (si crece): índices sobre las columnas que más filtrás; medir con EXPLAIN antes y después.
· Vulnerabilidad: un índice de más enlentece las escrituras; una vista materializada da datos
  viejos. Cómo eliminarla: medir antes de optimizar, no agregar índices "por las dudas".

9) MODELOS LOCALES / limitar prompts a bloques.
· Veredicto: lo de modelos locales no te conviene (necesitás GPU seria y baja la calidad). Lo de
  limitar prompts a bloques es buena práctica y ya lo hacemos. Tu ahorro real es el delta-audit
  (1) y planear con Opus / ejecutar con Sonnet.

12) DATOS: ¿predictivo sobre el histórico actual o limpiar antes?
· Veredicto: tu data es chica y limpia (sos el usuario principal), no hace falta limpieza previa.
· Cómo: que el módulo predictivo filtre outliers en runtime (series obviamente mal cargadas,
  ceros). Vulnerabilidad: una serie mal cargada sesga la predicción; mitigación: filtro de
  outliers + ya podés borrar/editar series (lo arreglamos en la ronda 1).


══════════════════════════════════════════════════════════════════════════════
PARTE 6 — FEATURES DE PRODUCTO (lo MÁS importante: cuándo subir/bajar peso)
══════════════════════════════════════════════════════════════════════════════

Esta es la parte que pediste que no deje atrás. Es, además, la más alineada con tu visión original
(comparar lo hecho vs lo planeado) y con lo que te engancha (lo práctico, el "juego"). Son features,
no seguridad: el "ataque" acá no es un hacker, es la mala calidad de datos. Van de postre, después
de tener el núcleo sólido y usado.

10) AUTORREGULACIÓN — detectar estancamiento y sugerir descarga (deload) o ajuste.
· Qué: el cuerpo se adapta (homeostasis); si tu fuerza/volumen se aplana, conviene una semana de
  descarga o bajar intensidad. El sistema lo detecta solo a partir de tu RIR y tu volumen.
· Cómo: un módulo de análisis DESACOPLADO (una función pura que recibe el histórico de un ejercicio
  y devuelve un diagnóstico). Señal de estancamiento: tomás el mejor set o el 1RM estimado (Epley,
  que ya está en el código) por sesión; si no mejora en N sesiones seguidas (ej. 3–4) para ese
  ejercicio, marcás meseta → sugerís deload (bajar volumen/intensidad ~10–20% una semana) o revisar
  técnica/descanso.
· Datos que necesita: varias sesiones del mismo ejercicio; el RIR ayuda pero es opcional en tu app
  (muchas series pueden no tenerlo) → el algoritmo tiene que degradar elegante si falta RIR.
· Vulnerabilidad (de correctitud, no de seguridad): con pocos datos o datos ruidosos sugiere
  cualquier cosa, y una mala sugerencia en el gym tiene consecuencias reales (lesión, frustración).
· Cómo eliminarla: exigir un mínimo de sesiones antes de sugerir, filtrar outliers, incrementos
  conservadores, y presentarlo SIEMPRE como sugerencia, nunca como orden.

11) PREDICCIÓN DE CARGA — cuándo subir y cuándo bajar el peso de cada ejercicio.
· Qué: la versión "por ejercicio, por sesión" de lo anterior: te dice qué hacer la próxima vez.
· Cómo (regla clásica de doble progresión + RIR, simple y robusta): si en la última sesión
  cumpliste las reps objetivo con RIR alto (te quedaron reps en el tanque, ej. RIR ≥ 2) → sugerir
  subir peso o reps. Si llegaste justo (RIR 0–1) → mantener. Si no llegaste a las reps o el RIR fue
  0 fallando → mantener o bajar. Todo como función pura que recibe el histórico del ejercicio y
  devuelve {accion: subir/mantener/bajar, sugerencia}.
· Datos que necesita: la última sesión del ejercicio (peso, reps, RIR, y el objetivo si lo cargaste).
· Vulnerabilidad: misma que arriba (basura entra, basura sale) y, sobre todo, que se lea como
  verdad absoluta y te lleve a forzar de más.
· Cómo eliminarla: función pura testeada con casos, umbral mínimo de datos, incrementos chicos
  (ej. +2.5 kg), y etiqueta clara de "sugerencia, vos decidís".

Nota de implementación para 10 y 11: hacelos como UN módulo de análisis aparte (ej. una librería
pura en el front o un endpoint de solo-lectura en el back que no escribe nada), desacoplado de la
UI, fácil de testear con datos de ejemplo. No toca seguridad ni el esquema; solo lee lo que ya
tenés.


══════════════════════════════════════════════════════════════════════════════
PARTE 7 — VEREDICTO Y PRIORIDADES
══════════════════════════════════════════════════════════════════════════════

Lo que yo haría, en orden:
1. AHORA, sin gastar casi tokens: verificar que JWT_SECRET esté seteada en Render (Parte 3-A). Es
   la única brecha real posible y es de impacto total.
2. Proceso: adoptar el delta-audit + el prompt de security-linter (Parte 1) para el día a día.
3. Seguridad activa: el fuzzing (punto 7) contra una instancia de prueba, enfocado en IDOR y JWT.
   Es tu "Red Team" real y barato.
4. Producto: las features 10 y 11 (autorregulación + predicción de carga) como el próximo gran paso
   de valor, de postre, después del núcleo. Son las más alineadas con por qué hacés esta app.
5. Anotar y NO hacer: RLS (no aplica), modelos locales (no conviene), tope de RIR 0–5 (decisión de
   dominio, opcional), tokenVersion (solo si te preocupa el robo de token).
