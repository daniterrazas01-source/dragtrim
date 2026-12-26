%% Drag_tree_v2_unico.m
% Medidor de 1/8 y 1/4 de milla para MATLAB Mobile - versión 2
%
% Versión de UN SOLO ARCHIVO: no necesita nada más en la carpeta.
%
% Cambios principales respecto a la v1:
%  - Usa las marcas de tiempo reales de los sensores (no el reloj del bucle).
%  - Distancia = integral de la velocidad (GPS + acelerómetro), no posición GPS.
%  - Cada hito se interpola al instante exacto en que se cruzó.
%  - Rollout de 1 ft como en pista (configurable en drag_config.m).
%  - G longitudinales reales (sin la gravedad).
%  - Guarda los datos crudos: puedes recalcular con drag_reprocesar.m.
%  - v2.1: ignora burnout, alineación y stage; solo cuenta el arranque real.
%  - v2.2: ventana de confirmación de 8 s (autos más lentos); avisos de uso.
%  - v2.3: instante de arranque más preciso y fusión GPS robusta.
%
% El programa NO da la salida: solo mide. Arranca con el semáforo de la pista;
% el arranque se detecta solo.
%
% IMPORTANTE: MATLAB Mobile debe quedar abierto y con la pantalla encendida
% toda la sesión. Tablets solo-WiFi no tienen GPS (no sirven para medir).

clc; clear;
cfg = drag_config();

%% --- Sensores ---
m = mobiledev;
m.PositionSensorEnabled     = 1;
m.AccelerationSensorEnabled = 1;
try
    m.SampleRate = cfg.acc_hz;
catch
    warning('No se pudo fijar la frecuencia del acelerómetro.');
end

disp('===========================================');
disp(['     DRAG TRIM - MEDIDOR ' cfg.version ' (Mobile)']);
disp('===========================================');
disp('Coloca el teléfono en un soporte FIJO dentro del vehículo.');
disp('No importa la orientación, pero no lo muevas durante la sesión.');
disp('Puedes iniciar antes del burnout: solo cuenta el arranque real.');
disp('Deja MATLAB abierto y la pantalla encendida hasta el final.');
disp(' ');

%% --- Selección de carrera (1/8 o 1/4) ---
while true
    tipo = strtrim(input('¿Medir 1/4 o 1/8 de milla? (4/8): ', 's'));
    if strcmp(tipo, '4')
        cfg.distancia_final = 402.336; disp('Seleccionado: 1/4 de milla.'); break
    elseif strcmp(tipo, '8')
        cfg.distancia_final = 201.168; disp('Seleccionado: 1/8 de milla.'); break
    end
    disp('Entrada no válida. Escribe 4 o 8.');
end
disp(' ');

%% --- Iniciar registro limpio ---
try
    m.Logging = 0; pause(0.2);
    discardlogs(m);
catch
end
m.Logging = 1;

%% --- 1) Esperar señal GPS ---
disp('Esperando señal GPS...');
tEsp = tic; ultMsg = -10;
while true
    [~, ~, tp, ~, ~, ~, ha] = poslog(m);
    if ~isempty(tp) && ha(end) <= cfg.hacc_max
        fprintf('GPS listo (precisión %.0f m).\n\n', ha(end)); break
    end
    if toc(tEsp) - ultMsg >= 3
        if isempty(ha), disp('  sin señal todavía...');
        else, fprintf('  precisión actual: %.0f m\n', ha(end)); end
        ultMsg = toc(tEsp);
    end
    if toc(tEsp) > 120
        warning('El GPS no llegó a la precisión deseada. Se continúa de todos modos.'); break
    end
    pause(0.5);
end

%% --- 2) Esperar el arranque real y seguir la corrida ---
% (Solo es el seguimiento en vivo; el cálculo oficial se hace al final con
%  todos los datos y las mismas reglas.)
disp('>>> MIDIENDO: esperando tu arranque. <<<');
disp('(No da la salida: arranca con el semáforo de la pista.)');
fprintf('Arranque válido: desde detenido hasta %.0f km/h en menos de %.0f s.\n', ...
    cfg.v_confirma*3.6, cfg.t_confirma);
disp('Burnout, alineación y stage se ignoran.');
disp(' ');

fase = 'espera';
tPrev = NaN; vPrev = 0;
tBajo = NaN; dSeg = 0; vMaxSeg = 0;   % movimiento actual desde la última vez casi detenido
dVivo = 0; tQuieto = 0;
tSesion = tic; tArr = NaN;
while true
    [~, ~, tp, sp] = poslog(m);
    if ~isempty(tp) && (isnan(tPrev) || tp(end) > tPrev)   % solo lecturas nuevas
        tN = tp(end); vN = max(sp(end), 0);
        if isnan(tPrev), dtg = 0; else, dtg = tN - tPrev; end
        paso = (vN + vPrev)/2 * dtg;

        switch fase
            case 'espera'
                if vN <= cfg.v_baja
                    if vMaxSeg >= cfg.v_corrida
                        fprintf('  Movimiento ignorado (máx %.0f km/h, %.0f m): no fue arranque.\n', ...
                            vMaxSeg*3.6, dSeg);
                    end
                    tBajo = tN; dSeg = 0; vMaxSeg = 0;
                elseif ~isnan(tBajo)
                    dSeg = dSeg + paso; vMaxSeg = max(vMaxSeg, vN);
                    if vN >= cfg.v_confirma && tN - tBajo <= cfg.t_confirma
                        fase = 'corrida'; dVivo = dSeg; tArr = toc(tSesion);
                        fprintf('Arranque detectado (%.0f km/h a los %.1f s). Midiendo...\n', vN*3.6, tN - tBajo);
                    end
                end
            case 'corrida'
                dVivo = dVivo + paso;
                fprintf('  %5.0f m  %5.1f km/h\n', dVivo, vN*3.6);
                if dVivo >= cfg.distancia_final + cfg.margen_final_m
                    disp('Meta superada.'); pause(1.0); break
                end
                if vN <= cfg.v_quieto
                    tQuieto = tQuieto + dtg;
                else
                    tQuieto = 0;
                end
                if tQuieto >= cfg.t_parada_s
                    fprintf('Vehículo detenido por %.0f s: fin.\n', cfg.t_parada_s); break
                end
        end
        tPrev = tN; vPrev = vN;
    end
    if strcmp(fase, 'espera') && toc(tSesion) > cfg.t_max_espera
        disp('No se detectó arranque. Fin.'); break
    end
    if strcmp(fase, 'corrida') && toc(tSesion) - tArr > cfg.t_max_corrida
        disp('Tiempo máximo de corrida alcanzado.'); break
    end
    pause(0.1);
end

%% --- 3) Leer logs completos ---
m.Logging = 0;
[lat, lon, tp, sp, ~, ~, ha] = poslog(m);
[a, ta] = accellog(m);
if isempty(a), a = zeros(0, 3); ta = zeros(0, 1); end

%% --- 4) Guardar datos crudos (para reprocesar después) ---
sello = char(datetime('now', 'Format', 'yyyyMMdd_HHmmss'));
writetable(table(tp(:), lat(:), lon(:), sp(:), ha(:), ...
    'VariableNames', {'t_s', 'lat', 'lon', 'v_mps', 'hacc_m'}), ...
    ['drag_raw_gps_' sello '.csv']);
writetable(table(ta(:), a(:,1), a(:,2), a(:,3), ...
    'VariableNames', {'t_s', 'ax', 'ay', 'az'}), ...
    ['drag_raw_acc_' sello '.csv']);
meta = struct('version', cfg.version, 'distancia_final', cfg.distancia_final, ...
    't_inicio_busqueda', cfg.t_inicio_busqueda, 'rollout_ft', cfg.rollout_ft);
fid = fopen(['drag_raw_meta_' sello '.json'], 'w');
if fid > 0, fprintf(fid, '%s', jsonencode(meta)); fclose(fid); end
fprintf('\n》 Datos crudos guardados (sello %s)\n', sello);

%% --- 5) Procesar y mostrar ---
gps  = struct('t', tp, 'v', sp, 'hacc', ha, 'lat', lat, 'lon', lon);
accd = struct('t', ta, 'a', a);
R = drag_procesar(gps, accd, cfg);
drag_reporte(R, true);
if ~R.ok, return, end

%% --- 6) CSV procesado ---
T = table(R.t - R.tRo, R.d, R.v*3.6, R.a, R.a/9.80665, ...
    'VariableNames', {'Tiempo_s', 'Distancia_m', 'Velocidad_kmh', 'AccLong_mps2', 'G_long'});
writetable(T, ['drag_trim_result_' sello '.csv']);
fprintf('》 Resultado guardado en drag_trim_result_%s.csv\n', sello);

%% --- 7) Paquete DRAGPACK (Base64) ---
res = R.res;
f = fieldnames(res);
for k = 1:numel(f)                      % compatibilidad v1: NaN -> 0
    if isnumeric(res.(f{k})) && isscalar(res.(f{k})) && isnan(res.(f{k}))
        res.(f{k}) = 0;
    end
end
paso = max(1, round(cfg.fs/10));        % serie a 10 Hz para que el paquete sea ligero
i10 = 1:paso:numel(R.t);
payload.tipo = "drag_trim";
payload.version = cfg.version;
payload.fecha = char(datetime('now', 'Format', 'yyyy-MM-dd HH:mm:ss'));
payload.completo = R.completo;
payload.resultados = res;
payload.estadisticas = struct('tiempo_total', R.est.tiempo_total, ...
    'distancia_total', R.est.distancia_total, 'v_max', R.est.v_max_kmh, ...
    'a_max', R.est.a_max_g*9.80665, 'a_prom', R.est.a_prom_g*9.80665, 'g_max', R.est.a_max_g);
payload.calidad = struct('metodo', R.calidad.metodo, 'gps_hz', R.calidad.gps_hz, ...
    'hacc_m', R.calidad.hacc_mediana_m);
payload.registro = struct('t', R.t(i10) - R.tRo, 'd', R.d(i10), 'v', R.v(i10)*3.6, ...
    'acc_long', R.a(i10));

b64 = matlab.net.base64encode(uint8(jsonencode(payload)));
packfile = ['DRAGPACK_dragtrim_' sello '.txt'];
fid = fopen(packfile, 'w');
if fid > 0
    fprintf(fid, 'DRAGPACK|%s|END', b64); fclose(fid);
    fprintf('》 Paquete guardado en %s\n', packfile);
end
disp(' ');
disp('Script finalizado.');

%% ========================================================================
%% FUNCIONES (versión de un solo archivo)
%% ========================================================================

function cfg = drag_config()
%DRAG_CONFIG  Parámetros del medidor de arrancones. Cambia aquí para experimentar.
%   Después de cambiar algo puedes recalcular una corrida guardada con
%   drag_reprocesar.m sin volver a salir a la pista.

cfg.version = 'v2.6';

% --- Cronometraje ---
cfg.rollout_ft      = 1.0;      % 1 ft = estándar de pista (NHRA). 0 = sin rollout
cfg.distancia_final = 402.336;  % se ajusta al elegir 1/4 o 1/8
cfg.hitos = { ...               % nombre, distancia en metros (estándar de pista)
    '60 ft',            18.288; ...
    '330 ft (101 m)',  100.584; ...
    '1/8 mi (201 m)',  201.168; ...
    '1000 ft (305 m)', 304.800; ...
    '1/4 mi (402 m)',  402.336};
cfg.dist_trampa_m   = 20.1168;  % 66 ft antes de la meta: zona de velocidad de trampa

% --- Detección del arranque real ---
% Un arranque cuenta solo si, saliendo de (casi) detenido, el auto llega a
% v_confirma en menos de t_confirma SIN volver a detenerse. Así se ignoran
% el burnout, la salida del burnout, la alineación y la entrada a stage.
cfg.v_baja      = 1.0;      % m/s: "casi detenido" (~3.6 km/h, velocidad de stage)
cfg.v_confirma  = 50/3.6;   % m/s: velocidad que confirma un arranque (50 km/h)
cfg.t_confirma  = 8.0;      % s: tiempo máximo desde casi detenido hasta v_confirma
cfg.v_corrida   = 3.0;   % m/s: referencia interna para ubicar el arranque (~11 km/h)
cfg.v_quieto    = 0.5;   % m/s: se considera detenido (~1.8 km/h)
cfg.umbral_mov  = 0.35;  % m/s^2: aceleración que marca el inicio del movimiento
cfg.t_inicio_busqueda = -Inf;  % s (tiempo del log): ignorar datos anteriores

% --- Fusión GPS + acelerómetro ---
cfg.usar_acc       = true;  % false = solo GPS (para comparar)
cfg.fs             = 100;   % Hz de la rejilla de procesamiento
cfg.suavizado_s    = 0.10;  % s de promedio móvil del acelerómetro
cfg.ventana_fwd_s  = 1.5;   % s tras el arranque para hallar el eje "hacia adelante"
cfg.latencia_gps_s = NaN;   % s de retraso de la velocidad GPS. NaN = estimar automáticamente
cfg.latencia_max_s = 1.0;   % s: retraso máximo a buscar
cfg.fusion         = 'nodos'; % 'nodos' (v2.4: lineal a tramos, con velocidad y posición GPS; aguanta
                              % que el teléfono se mueva en su soporte), 'modelo' (v2.3: deriva + escala)
                              % o 'puntos' (pasa por cada lectura GPS)
cfg.nodo_s         = 3.0;   % 'nodos': separación de los nodos de la corrección (s)
cfg.suave_nodos    = 2.0;   % 'nodos': qué tanto se pide que la corrección sea suave
cfg.sigma_v        = 0.3;   % 'nodos': error típico de la velocidad GPS (m/s)
cfg.sigma_p        = 1.5;   % 'nodos': error típico de la posición GPS a lo largo de la pista (m)
cfg.sigma_b        = 2.0;   % 'nodos': cuánto puede estar corrida la posición de reposo (m)
cfg.t_min_v        = 0.3;   % 'nodos': s después del arranque desde donde cuenta la velocidad GPS
cfg.t_min_p        = 0.2;   % 'nodos': lo mismo para la posición
cfg.gps_firme_s    = 3.0;   % 'nodos': en los primeros s el GPS se puede quedar pegado; esas lecturas cuentan solo si
cfg.lim_ini_v      = 1.5;   %          cuadran con las demás: velocidad a menos de esto (m/s)
cfg.lim_ini_p      = 3.0;   %          y posición a menos de esto (m)
cfg.latencia_pos_s = 0;     % s de retraso de la posición GPS (normalmente llega a tiempo)
cfg.lateral_max_m  = 15;    % m: si el recorrido se sale más que esto de una recta, no se usa la posición
cfg.peso_residuo   = 0.5;   % en 'modelo': cuánto del residuo de cada lectura GPS se agrega
cfg.usar_giro      = true;  % enderezar el acelerómetro con el giroscopio (si se da)
cfg.busca_antes_s  = 2.5;   % s: si el GPS se pega y avisa tarde, hasta cuánto antes de su última lectura quieta se busca el arranque
cfg.primer_pico    = true;  % el arranque se busca en el primer empujón fuerte (no en el mayor)

% --- Punto inicial (instante de arranque) ---
cfg.refinar_inicio    = true;  % afinar con la recta del frente de subida
cfg.reposo_s          = 0.7;   % s de reposo en stage para medir la gravedad
cfg.pre_integracion_s = 0.2;   % s antes del arranque desde donde se integra
cfg.curva_arranque    = true;  % ajustar el empujón del arranque a una curva que solo sube (quita el ruido en el primer pie)
cfg.curva_vent_s      = 0.8;   % s de arranque que se ajustan
cfg.curva_paso_s      = 0.1;   % la curva puede cambiar de pendiente cada tantos s
cfg.curva_suave       = 1;     % castigo a los cambios bruscos de pendiente
cfg.curva_cola        = 0.10;  % lo que sube antes de esta parte del empujón no cuenta como primer movimiento
cfg.curva_ruido       = 0.7;   % m/s^2: si el teléfono vibra menos que esto, el primer movimiento lo da la recta del frente

% --- Captura en MATLAB Mobile ---
cfg.acc_hz         = 100;   % Hz pedidos al acelerómetro
cfg.hacc_max       = 15;    % m: precisión GPS mínima para empezar
cfg.t_parada_s     = 5;     % s detenido para terminar
cfg.margen_final_m = 15;    % m extra tras la meta antes de cortar
cfg.t_max_corrida  = 60;    % s máximo de corrida
cfg.t_max_espera   = 900;   % s máximo esperando el arranque (15 min)
end

function R = drag_procesar(gps, accd, cfg, gyr)
%DRAG_PROCESAR  Calcula los tiempos de una corrida a partir de los logs crudos.
%
%   R = drag_procesar(gps, accd, cfg)
%   R = drag_procesar(gps, accd, cfg, gyr)
%
%   gps.t [s], gps.v [m/s]; opcionales: gps.hacc [m], gps.lat, gps.lon [deg]
%   accd.t [s], accd.a (Nx3, m/s^2, con gravedad). accd = [] -> solo GPS.
%   cfg  = drag_config() (con distancia_final ajustada)
%   gyr.t [s], gyr.w (Nx3, giro sobre x, y, z en grados/s); opcional: corrige lo
%          que se incline el teléfono en su soporte
%
%   Método:
%    1. Encuentra el arranque real con el GPS (ignora burnout, alineación y stage).
%    2. Calibra la gravedad con el acelerómetro justo antes del arranque.
%    3. Detecta el instante de arranque (t0) con el acelerómetro y lo afina:
%       recta del frente de subida de la aceleración + gravedad medida en el
%       reposo justo antes (auto en stage). Desde la v2.6, el empujón del
%       arranque se ajusta por mínimos cuadrados a una curva que solo sube: en el
%       primer pie el ruido del sensor pesa más que nada.
%    4. Halla el eje longitudinal (no importa cómo esté montado el teléfono).
%    5. Fusión (v2.4, 'nodos'): integra la aceleración desde el reposo y la
%       corrige con una curva lineal a tramos (un nodo cada cfg.nodo_s) ajustada
%       a la velocidad GPS (con su retraso) y a la posición GPS a lo largo de la
%       pista (a tiempo), descartando lecturas GPS atípicas. Aguanta que el
%       teléfono se mueva en su soporte al arrancar. 'modelo' = el de la v2.3
%       (deriva + escala). Desde la v2.5, las lecturas de los primeros segundos
%       (el GPS se queda pegado al arrancar) entran solo si cuadran con las demás.
%    6. Distancia = integral de la velocidad ya corregida.
%    7. Interpola el instante exacto de cada hito y aplica el rollout.

if nargin < 3 || isempty(cfg), cfg = drag_config(); end
if nargin < 4, gyr = []; end
R = calcular(gps, accd, cfg, []);
if ~cfg.usar_giro || ~isstruct(gyr) || numel(gyr.t) < 50 || ~R.ok, return, end
% El giroscopio se usa si el GPS queda explicado igual o mejor; así un sensor con
% los ejes cambiados no echa a perder nada
Rg = calcular(gps, accd, cfg, gyr);
if Rg.ok && isfinite(Rg.calidad.giro_max_deg) && ~(Rg.calidad.ajuste_gps > max(1.5*R.calidad.ajuste_gps, 1))
    R = Rg;
end
end

%% ------------------------------------------------------------------------
function R = calcular(gps, accd, cfg, gyr)
R = struct('ok', false, 'mensaje', '', 'avisos', {{}});
avisos = {};
dt = 1/cfg.fs;

%% 1) GPS: limpiar y ubicar la corrida
tG = gps.t(:); vG = gps.v(:); nG = numel(tG);
hG   = campo(gps, 'hacc', nG);
latG = campo(gps, 'lat',  nG);
lonG = campo(gps, 'lon',  nG);
ok = isfinite(tG) & isfinite(vG) & vG >= 0;   % iOS manda -1 si la velocidad no es válida
tG = tG(ok); vG = vG(ok); hG = hG(ok); latG = latG(ok); lonG = lonG(ok);
[tG, iu] = unique(tG);
vG = vG(iu); hG = hG(iu); latG = latG(iu); lonG = lonG(iu);

if numel(tG) < 3
    R.mensaje = 'Muy pocos datos de GPS.'; return
end
[iRun, iQ] = buscar_arranque(tG, vG, cfg);
if isempty(iRun)
    vm = max([vG(tG >= cfg.t_inicio_busqueda); 0]) * 3.6;
    R.mensaje = sprintf(['No se detectó un arranque: ningún movimiento llegó a %.0f km/h ' ...
        'en menos de %.0f s desde detenido (vel. máxima registrada %.0f km/h).'], ...
        cfg.v_confirma*3.6, cfg.t_confirma, vm);
    return
end
tRun = tG(iRun);
tQ = tG(iQ);                                         % última lectura casi detenido
[nIgn, vIgn] = movimientos_previos(tG, vG, iQ, cfg);
t0g = t0_por_gps(tG, vG, iQ, iRun);

%% 2-4) Acelerómetro: gravedad, arranque y eje longitudinal
usarAcc = cfg.usar_acc && isstruct(accd) && isfield(accd, 'a') && size(accd.a, 1) >= 20;
ruido = NaN; gvec = nan(1,3); u = nan(1,3); tA = []; tIni = NaN; descartadas = 0;
fusionUsada = ''; posUsadas = 0; desfasePos = NaN; ajusteGps = NaN; giroQ = [];
if usarAcc
    tA = accd.t(:); A = double(accd.a);
    okA = isfinite(tA) & all(isfinite(A), 2);
    tA = tA(okA); A = A(okA, :);
    [tA, iu] = unique(tA); A = A(iu, :);
    if numel(tA) < 20 || tA(1) > tQ - 0.5 || tA(end) < tRun + 1.0
        usarAcc = false;
        avisos{end+1} = 'El acelerómetro no cubre el arranque; se usó solo GPS.';
    end
end
if usarAcc
    % Algunos dispositivos reportan en g en lugar de m/s^2
    if norm(median(A(tA <= tQ, :), 1)) < 3
        A = A * 9.80665;
        avisos{end+1} = 'El acelerómetro reportaba en g; se convirtió a m/s^2.';
    end
    if ~isempty(gyr)
        [Ae, gq] = enderezar(tA, A, gyr, tQ);
        if ~isempty(Ae), A = Ae; giroQ = gq; end
    end
    tq = (max(tA(1), tQ - 5) : dt : tA(end)).';
    Af = interp1(tA, A, tq, 'linear');
    Af = movmean(Af, max(1, round(cfg.suavizado_s*cfg.fs)), 1);

    win = tq >= tQ - 3.0 & tq <= tQ - 1.0;              % reposo antes del arranque
    if nnz(win) < 0.3*cfg.fs, win = tq <= tQ - 0.5; end
    tBusca = tQ - 1.0;                                  % desde cuándo se busca el arranque
    % GPS pegado: si en ese "reposo" el auto ya iba arrancando, el reposo es el
    % tramo más quieto de antes, y el arranque va después
    [sHoy, ~] = quieto(tq, Af, tQ - 3.0, tQ - 1.0, cfg);
    if isfinite(sHoy) && sHoy > 1.2
        sMin = Inf;
        for j = 0 : floor((cfg.busca_antes_s - 1.25)/0.25 + 1e-9)
            b = tQ - 1.25 - j*0.25;
            [s, w] = quieto(tq, Af, b - 1.25, b, cfg);
            if s < sMin, sMin = s; wMin = w; bMin = b; end
        end
        if sHoy > 2.5*sMin, win = wMin; tBusca = bMin; end
    end
    if nnz(win) < 10
        usarAcc = false;
        avisos{end+1} = 'No hubo reposo suficiente para calibrar la gravedad; se usó solo GPS.';
    end
end
if usarAcc
    gvec = median(Af(win, :), 1);
    Dyn  = Af - gvec;                                    % aceleración sin gravedad
    dmag = sqrt(sum(Dyn.^2, 2));
    ruido = std(dmag(win));
    if abs(norm(gvec) - 9.81) > 1.0
        avisos{end+1} = sprintf('Gravedad medida rara (%.2f m/s^2): ¿se movió el teléfono?', norm(gvec));
    end
    umbral = max(cfg.umbral_mov, 4*ruido);

    % Arranque: pico de aceleración entre el último reposo y la corrida,
    % y desde ahí hacia atrás hasta que la aceleración vuelve a ~0.
    zona = find(tq >= tBusca & tq <= tRun);
    [pk, iPk] = max(dmag(zona));
    if isempty(zona) || pk < umbral
        usarAcc = false;
        avisos{end+1} = 'No se distinguió el arranque en el acelerómetro; se usó solo GPS.';
    else
        kPk = zona(iPk);
        if cfg.primer_pico
            % el primer empujón fuerte: después del primer cambio puede haber
            % un pico más alto (vibración, golpe)
            k1 = find(tq(1:kPk) >= tBusca & dmag(1:kPk) >= 0.5*pk, 1, 'first');
            if ~isempty(k1), kPk = k1; end
        end
        k0 = find(dmag(1:kPk) < umbral/2, 1, 'last');
        if isempty(k0), k0 = kPk; end
        t0 = tq(k0);
        wF = tq >= t0 & tq <= t0 + cfg.ventana_fwd_s;
        u = mean(Dyn(wF, :), 1); u = u / norm(u);       % eje "hacia adelante"
        aL = Dyn * u.';                                  % aceleración longitudinal
        tIni = t0;
        if cfg.refinar_inicio
            [t0r, gr, ur, aLr] = refinar_inicio(tq, Af, gvec, kPk, cfg);
            if isfinite(t0r)
                t0 = t0r; gvec = gr; u = ur; aL = aLr;
                if cfg.curva_arranque
                    [s, h, tFinC, vibra] = curva_arranque(tA, A, gvec, u, t0, cfg);
                    if ~isempty(h)
                        k = tq <= tFinC;
                        aL(k) = curva_rampas(tq(k) - t0, s, numel(h), cfg.curva_paso_s) * h;
                        if vibra >= cfg.curva_ruido, t0 = t0 + s + curva_cola(h, cfg)*cfg.curva_paso_s; end
                    end
                end
                tIni = max(tq(1), t0 - cfg.pre_integracion_s);   % integrar desde el reposo
            else
                avisos{end+1} = 'No se pudo afinar el instante de arranque; se usó la detección básica.';
            end
        end
        if abs(t0 - t0g) > 1.5
            avisos{end+1} = sprintf('El arranque del acelerómetro y el del GPS difieren %.1f s.', t0 - t0g);
        end
    end
end

%% 5) Velocidad
if usarAcc
    sel = tq >= tIni;
    t = tq(sel); a = aL(sel);
    vAcc = cumtrapz(t, a);
    fn = [];
    if strcmp(cfg.fusion, 'nodos')
        pG = pos_pista(tG, vG, latG, lonG, iQ, t0, t(end), cfg);
        fn = fusion_nodos(t, vAcc, t0, tG, vG, pG, cfg);
    end
    modelo = strcmp(cfg.fusion, 'modelo') || (strcmp(cfg.fusion, 'nodos') && isempty(fn));
    tc = t(1); ec = 0;
    if isempty(fn)
        lag = cfg.latencia_gps_s;
        if isnan(lag), lag = estimar_latencia(tG, vG, t, vAcc, t0, t0 + 20, cfg.latencia_max_s, modelo); end
        tGl = tG - lag;                                     % GPS alineado en el tiempo
        selG = tGl > t0 + 1e-3 & tGl < t(end);
        tc = [t(1); tGl(selG)];
        ec = [0; vG(selG) - interp1(t, vAcc, tGl(selG))];  % error en cada punto GPS
    end
    if ~isempty(fn)
        c = fn.c; lag = fn.lag; descartadas = fn.descartadas;
        fusionUsada = 'nodos'; posUsadas = fn.np; desfasePos = fn.b; ajusteGps = fn.costo;
    elseif modelo && numel(tc) >= 4
        fusionUsada = 'modelo';
        % error = deriva lineal + error de escala (inclinación del auto, eje)
        vc = interp1(t, vAcc, tc);
        x1 = max(tc - t0, 0);
        p = mc2(x1, vc, ec);
        r0 = ec - p(1)*x1 - p(2)*vc;                    % descartar saltos del GPS
        lim = max(0.5, 4*1.4826*median(abs(r0)));
        okp = abs(r0) <= lim; okp(1) = true;
        if nnz(okp) >= 4 && nnz(okp) < numel(okp)
            descartadas = nnz(~okp);
            tc = tc(okp); x1 = x1(okp); vc = vc(okp); ec = ec(okp);
            p = mc2(x1, vc, ec);
        end
        resid = (ec - p(1)*x1 - p(2)*vc) * cfg.peso_residuo;   % (no 'res': así se llama el paquete de resultados)
        resid(1) = 0;
        rr = interp1(tc, resid, t, 'linear');
        rr(t > tc(end)) = resid(end);
        c = p(1)*max(t - t0, 0) + p(2)*vAcc + rr;
    else
        fusionUsada = 'puntos';
        c = interp1(tc, ec, t, 'linear');
        c(t > tc(end)) = ec(end);
    end
    v = max(vAcc + c, 0);
    metodo = 'GPS + acelerómetro';
else
    t0 = t0g;
    selG = tG > t0 + 1e-3;
    tc = [t0; tG(selG)]; vc = [0; vG(selG)];
    t = (t0 : dt : tc(end)).';
    v = max(interp1(tc, vc, t, 'pchip'), 0);
    a = gradient(v, dt);
    lag = 0;      % sin acelerómetro el retraso no se puede medir (y casi no afecta)
    metodo = 'Solo GPS';
end

%% 6) Distancia y rollout
d = cumtrapz(t, v);
ro = cfg.rollout_ft * 0.3048;
if ro > 0, tRo = cruce(t, d, ro); else, tRo = t0; end
if ~isfinite(tRo)
    R.mensaje = 'El vehículo no avanzó ni el rollout.'; return
end

%% 7) Hitos
H = cfg.hitos;
hitos = struct('nombre', H(:,1), 'dist_m', H(:,2), 't', NaN, 'v_kmh', NaN);
for k = 1:numel(hitos)
    tk = cruce(t, d, hitos(k).dist_m);
    if isfinite(tk)
        hitos(k).t = tk - tRo;
        hitos(k).v_kmh = interp1(t, v, tk) * 3.6;
    end
end
t_0_100   = cruce(t, v, 100/3.6) - t0;    % sin rollout (desde que se mueve)
t_0_60mph = cruce(t, v, 26.8224) - t0;

Df = cfg.distancia_final;
tF1 = cruce(t, d, Df - cfg.dist_trampa_m);
tFin = cruce(t, d, Df);
trampa = cfg.dist_trampa_m / (tFin - tF1) * 3.6;        % NaN si no llegó
completo = isfinite(tFin);
if ~completo, tFin = t(end); end

% Lo más que se inclinó el teléfono del arranque a la meta: cuánto se apartó la
% vertical (dar vuelta no cuenta, solo cabecear o ladearse)
giroMax = NaN;
if ~isempty(giroQ)
    giroMax = 0;
    w = gvec(:) / norm(gvec);
    enCorrida = tA >= t0 & tA <= tFin;
    Qc = giroQ(enCorrida, :);
    c = 1 - 2*(sum(Qc.^2, 2) - (Qc*w).^2);
    g = max(acos(max(-1, min(1, c))))*180/pi;
    if g > giroMax, giroMax = g; end
end

%% Estadísticas y calidad
seg = t <= tFin;
est.tiempo_total    = tFin - tRo;
est.distancia_total = d(end);
est.v_max_kmh       = max(v) * 3.6;
est.a_max_g         = max(a(seg)) / 9.80665;
est.a_prom_g        = mean(a(seg)) / 9.80665;

segG = tG >= t0 & tG <= tFin;
cal.metodo         = metodo;
cal.gps_hz         = 1 / median(diff(tG));
cal.acc_hz         = NaN;
if numel(tA) > 1, cal.acc_hz = 1 / median(diff(tA)); end
cal.n_gps_corrida  = nnz(segG);
cal.hacc_mediana_m = median(hG(segG), 'omitnan');
cal.ruido_reposo   = ruido;
cal.g_medida       = norm(gvec);
cal.eje_adelante   = u;
cal.t0_menos_t0gps = t0 - t0g;
cal.latencia_gps_s = lag;
cal.fusion         = fusionUsada;   % 'nodos', 'modelo' o 'puntos' ('' = solo GPS)
cal.pos_gps_usadas = posUsadas;
cal.desfase_pos_m  = desfasePos;
cal.gps_descartadas = descartadas;
cal.ajuste_gps     = ajusteGps;     % qué tan bien cuadra el resultado con el GPS (~1 o menos: bien)
cal.giro_max_deg   = giroMax;       % lo más que se inclinó el teléfono durante la corrida (NaN: sin giroscopio)
cal.t_inicio_integracion = tIni;
cal.mov_ignorados  = nIgn;        % movimientos previos descartados (burnout, alineación...)
cal.v_max_ignorado_kmh = vIgn * 3.6;
cal.dist_pos_m     = NaN;   % distancia en línea recta según la posición GPS
if any(isfinite(latG))
    la = interp1(tG, latG, [t0 tFin]); lo = interp1(tG, lonG, [t0 tFin]);
    cal.dist_pos_m = haversine(la(1), lo(1), la(2), lo(2));
end
cal.dist_integrada_m = interp1(t, d, tFin);

if cal.gps_hz < 2 && ~usarAcc
    avisos{end+1} = 'GPS a ~1 Hz sin acelerómetro: los tiempos son solo aproximados.';
end
if descartadas > 0
    avisos{end+1} = sprintf('Se descartaron %d lecturas GPS atípicas.', descartadas);
end
if cal.hacc_mediana_m > 10
    avisos{end+1} = sprintf('Precisión GPS baja (%.0f m).', cal.hacc_mediana_m);
end

% Campos compatibles con el paquete DRAGPACK de la v1
[res.t_60ft,  res.v_60ft]  = buscar_hito(hitos, 18.288);
res.t_0_100 = t_0_100;
[res.t_101m,  res.v_101m]  = buscar_hito(hitos, 100.584);
[res.t_201m,  res.v_201m]  = buscar_hito(hitos, 201.168);
[res.t_305m,  res.v_305m]  = buscar_hito(hitos, 304.8);
res.t_1_8mi = res.t_201m; res.v_1_8mi = res.v_201m;
[res.t_1_4mi, res.v_1_4mi] = buscar_hito(hitos, 402.336);
res.t_0_60mph = t_0_60mph;
res.trampa_kmh = trampa;
res.rollout_ft = cfg.rollout_ft;

R.ok = true;
R.mensaje = 'OK';
R.t = t; R.v = v; R.d = d; R.a = a;
R.t0 = t0; R.tRo = tRo; R.tFin = tFin;
R.hitos = hitos;
R.t_0_100 = t_0_100; R.t_0_60mph = t_0_60mph;
R.trampa_kmh = trampa; R.completo = completo;
R.est = est; R.calidad = cal; R.res = res;
R.gps = struct('t', tG - lag, 'v', vG);
R.avisos = avisos;
R.cfg = cfg;
end

%% ------------------------------------------------------------------------
function x = campo(s, nombre, n)
if isfield(s, nombre) && numel(s.(nombre)) == n
    x = double(s.(nombre)(:));
else
    x = nan(n, 1);
end
end

function tc = cruce(t, y, Y)
% Instante (interpolado) en que y alcanza Y por primera vez. NaN si nunca.
k = find(y >= Y, 1);
if isempty(k), tc = NaN; return, end
if k == 1, tc = t(1); return, end
tc = t(k-1) + (Y - y(k-1)) / (y(k) - y(k-1)) * (t(k) - t(k-1));
end

function [iRun, iQ] = buscar_arranque(tG, vG, cfg)
% Arranque real: saliendo de casi detenido (v <= v_baja), el auto llega a
% v_confirma en menos de t_confirma sin volver a detenerse en medio.
% Burnout, salida del burnout, alineación y stage no cumplen esto.
iRun = []; iQ = [];
cand = find(vG >= cfg.v_confirma & tG >= cfg.t_inicio_busqueda);
for kc = cand.'
    kb = find(vG(1:kc) <= cfg.v_baja, 1, 'last');
    if isempty(kb) || tG(kb) < cfg.t_inicio_busqueda, continue, end
    if tG(kc) - tG(kb) <= cfg.t_confirma
        iQ = kb;
        iRun = kb + find(vG(kb+1:kc) >= cfg.v_corrida, 1);
        return
    end
end
end

function [n, vmax] = movimientos_previos(tG, vG, iQ, cfg)
% Cuenta los movimientos de más de v_corrida que se ignoraron antes del arranque.
n = 0; vmax = 0;
v = vG(tG >= cfg.t_inicio_busqueda & tG <= tG(iQ));
if numel(v) < 2, return, end
mov = v > cfg.v_baja;
ini = find(mov & [true; ~mov(1:end-1)]);
fin = find(mov & [~mov(2:end); true]);
for j = 1:numel(ini)
    vm = max(v(ini(j):fin(j)));
    if vm >= cfg.v_corrida, n = n + 1; vmax = max(vmax, vm); end
end
end

function t0 = t0_por_gps(tG, vG, iQ, iRun)
% Extrapola hacia atrás las primeras velocidades para hallar cuándo era 0.
if isempty(iQ), i1 = iRun; else, i1 = iQ + 1; end
i1 = min(i1, numel(tG) - 1);
t1 = tG(i1); v1 = vG(i1);
acc = (vG(i1+1) - v1) / (tG(i1+1) - t1);
if acc > 0.5
    t0 = t1 - v1/acc;
else
    t0 = t1 - 0.5;
end
if ~isempty(iQ), t0 = max(t0, tG(iQ)); end
t0 = min(t0, t1);
end

function [s, w] = quieto(tq, Af, a, b, cfg)
% Qué tan quieto estuvo el teléfono entre a y b (m/s^2). Inf si no hay datos.
w = tq >= a & tq <= b;
if nnz(w) < 0.9*(b - a)*cfg.fs, s = Inf; return, end
D = Af(w, :) - median(Af(w, :), 1);
s = sqrt(sum(sum(D.^2)) / nnz(w));
end

function [Ae, Q] = enderezar(tA, A, gyr, tQ)
% Con el giroscopio, cada lectura del acelerómetro se pone en la postura que el
% teléfono tenía en el stage: si se inclina en su soporte (12 grados se vieron en
% la pista), la gravedad ya no se cuela como aceleración. Q: el giro acumulado de
% cada lectura (parte vectorial del cuaternión). Ae = [] si el giroscopio no alcanza.
Ae = []; Q = [];
tW = gyr.t(:); W = double(gyr.w);
okW = isfinite(tW) & all(isfinite(W), 2);
tW = tW(okW); W = W(okW, :) * pi/180;
n = numel(tA);
if numel(tW) < 50 || tW(1) > tQ - 1.5 || tW(end) < tA(n) - 0.5, return, end
q = tW >= tQ - 5 & tW <= tQ - 2.25;                 % lo que marca estando quieto (su error de cero)
if nnz(q) < 30, return, end
cero = sum(W(q, :), 1) / nnz(q);
if norm(cero) > 3*pi/180, return, end                % se estaba moviendo
Wi = interp1(tW, W - cero, min(max(tA, tW(1)), tW(end)));
Ae = A; Q = zeros(n, 3);
q0 = 1; q1 = 0; q2 = 0; q3 = 0;                      % giro acumulado (cuaternión)
for i = 1:n
    if i > 1 && tA(i) > tQ - 2.75
        w = (Wi(i, :) + Wi(i-1, :)) * min(tA(i) - tA(i-1), 0.25)/2;
        th = norm(w);
        if th > 1e-9, s = sin(th/2)/th; else, s = 0.5; end
        c = cos(th/2); x = w(1)*s; y = w(2)*s; z = w(3)*s;
        p0 = q0*c - q1*x - q2*y - q3*z;
        p1 = q0*x + q1*c + q2*z - q3*y;
        p2 = q0*y - q1*z + q2*c + q3*x;
        p3 = q0*z + q1*y - q2*x + q3*c;
        q0 = p0; q1 = p1; q2 = p2; q3 = p3;
    end
    x = A(i, 1); y = A(i, 2); z = A(i, 3);
    Ae(i, 1) = (1 - 2*(q2^2 + q3^2))*x + 2*(q1*q2 - q0*q3)*y + 2*(q1*q3 + q0*q2)*z;
    Ae(i, 2) = 2*(q1*q2 + q0*q3)*x + (1 - 2*(q1^2 + q3^2))*y + 2*(q2*q3 - q0*q1)*z;
    Ae(i, 3) = 2*(q1*q3 - q0*q2)*x + 2*(q2*q3 + q0*q1)*y + (1 - 2*(q1^2 + q2^2))*z;
    Q(i, 1) = q1; Q(i, 2) = q2; Q(i, 3) = q3;
end
end

function lag = estimar_latencia(tG, vG, t, vAcc, t0, tLim, lmax, modelo)
% Busca el retraso del GPS que mejor explica la diferencia acelerómetro-GPS
% con el modelo de error (deriva + escala). Un retraso mal puesto produce
% errores proporcionales a la aceleración, que el modelo no puede explicar.
lag = 0; mejor = Inf;
tEnd = min(t(end), tLim);
for L = 0:0.02:lmax+1e-9
    tg = tG - L;
    if modelo
        s = tg > t0 + 1e-3 & tg < tEnd;
        if nnz(s) < 4, continue, end
        va = interp1(t, vAcc, tg(s));
        x1 = tg(s) - t0; e = vG(s) - va;
        p = mc2(x1, va, e);
        r = mean((e - p(1)*x1 - p(2)*va).^2);
    else
        s = tg > t(1) + 1e-3 & tg < tEnd;
        if nnz(s) < 4, continue, end
        tc = [0; tg(s) - t(1)];
        ec = [0; vG(s) - interp1(t, vAcc, tg(s))];
        pp = polyfit(tc, ec, 1);
        r = sum((ec - polyval(pp, tc)).^2);
    end
    if r < mejor, mejor = r; lag = round(L*100)/100; end
end
end

function mg = m_por_grado(latDeg)
% Metros por grado de latitud y de longitud (elipsoide WGS84) a la latitud dada
f = latDeg * pi/180;
mg = [111132.954 - 559.822*cos(2*f) + 1.175*cos(4*f), ...
      111412.84*cos(f) - 93.5*cos(3*f) + 0.118*cos(5*f)];
end

function pG = pos_pista(tG, vG, latG, lonG, iQ, t0, tFinA, cfg)
% Posición GPS a lo largo de la pista: metros desde el reposo en stage, sobre
% la recta del recorrido. [] si no hay posición o el recorrido no es recto.
pG = [];
if ~any(isfinite(latG)), return; end
la0 = 0; lo0 = 0; m0 = 0;
i = iQ;
while i >= 1 && tG(i) >= t0 - 6 && vG(i) > cfg.v_quieto, i = i - 1; end   % lecturas que ya traen movimiento
while i >= 1 && tG(i) >= t0 - 6 && vG(i) <= cfg.v_quieto                  % reposo en stage (máx. 6 s)
    if tG(i) <= t0 && isfinite(latG(i)) && isfinite(lonG(i))
        la0 = la0 + latG(i); lo0 = lo0 + lonG(i); m0 = m0 + 1;
    end
    i = i - 1;
end
if m0 == 0 && isfinite(latG(iQ)) && isfinite(lonG(iQ))
    la0 = latG(iQ); lo0 = lonG(iQ); m0 = 1;
end
if m0 == 0, return; end
la0 = la0/m0; lo0 = lo0/m0;
mg = m_por_grado(la0);
ex = (lonG - lo0) * mg(2); ny = (latG - la0) * mg(1);
s = tG > t0 & tG < tFinA & isfinite(ex) & isfinite(ny);
sx = sum(ex(s)); sy = sum(ny(s)); nn = hypot(sx, sy);
if nn <= 20, return; end
latMax = max(abs(ny(s)*sx - ex(s)*sy)) / nn;
if latMax <= cfg.lateral_max_m
    pG = (ex*sx + ny*sy) / nn;
    % la posición debe contar la misma historia que la velocidad GPS (±20 %); si no, no se usa
    k = find(tG > t0 & tG < tFinA & isfinite(pG));
    if numel(k) < 2
        pG = [];
    else
        dV = sum((vG(k(2:end)) + vG(k(1:end-1)))/2 .* diff(tG(k)));
        if abs((pG(k(end)) - pG(k(1))) - dV) > 0.2*max(dV, 30), pG = []; end
    end
end
end

function h = nodo_hat(j, x, t0, Tn, J)
% Función "sombrero" del nodo j (1..J); después del último nodo queda en 1
a = t0 + (j-1)*Tn; b = a + Tn;
h = zeros(size(x));
s = x > a & x <= b; h(s) = (x(s) - a) / Tn;
if j == J
    h(x > b) = 1;
else
    s = x > b & x < b + Tn; h(s) = (b + Tn - x(s)) / Tn;
end
end

function h = nodo_ihat(j, x, t0, Tn, J)
% Integral de nodo_hat desde t0
a = t0 + (j-1)*Tn; b = a + Tn;
h = zeros(size(x));
s = x > a & x <= b; h(s) = (x(s) - a).^2 / (2*Tn);
if j == J
    s = x > b; h(s) = Tn/2 + (x(s) - b);
else
    s = x > b & x < b + Tn; h(s) = Tn/2 + (x(s) - b) - (x(s) - b).^2 / (2*Tn);
    h(x >= b + Tn) = Tn;
end
end

function m = nodos_ajustar(L, okV, okP, t, vAcc, dAcc, t0, tG, vG, pG, conPos, J, cfg)
% Mínimos cuadrados de la fusión por nodos para un retraso L de la velocidad GPS
m = [];
Tn = cfg.nodo_s; tEnd = t(end); nP = J + 1;       % incógnitas: nodos 1..J y b
xv = tG - L;
kv = find(xv > t0 + cfg.t_min_v & xv < tEnd & okV);
nv = numel(kv);
if nv < 3, return; end
Fv = zeros(nv, nP);
for j = 1:J, Fv(:, j) = nodo_hat(j, xv(kv), t0, Tn, J); end
yv = vG(kv) - interp1(t, vAcc, xv(kv));
kp = zeros(0, 1); Fp = zeros(0, nP); yp = zeros(0, 1);
if conPos
    xp = tG - cfg.latencia_pos_s;
    kp = find(isfinite(pG) & xp > t0 + cfg.t_min_p & xp < tEnd & okP);
    Fp = zeros(numel(kp), nP);
    for j = 1:J, Fp(:, j) = nodo_ihat(j, xp(kp), t0, Tn, J); end
    Fp(:, nP) = 1;
    yp = pG(kp) - interp1(t, dAcc, xp(kp));
end
Fb = zeros(1, nP); Fb(nP) = 1;                    % b cerca de 0
Fs = zeros(J, nP);                                % corrección sin quiebres
for j = 1:J
    if j > 1, Fs(j, j-1) = 1; end
    if j < J, Fs(j, j) = -2; Fs(j, j+1) = 1; else, Fs(j, j) = -1; end
end
A = [Fv/cfg.sigma_v; Fp/cfg.sigma_p; Fb/cfg.sigma_b; Fs*cfg.suave_nodos];
y = [yv/cfg.sigma_v; yp/cfg.sigma_p; 0; zeros(J, 1)];
N = A.' * A;
if rcond(N) < 1e-14, return; end
th = N \ (A.' * y);
rv = yv - Fv*th; rp = yp - Fp*th;
m.th = th; m.L = L;
m.nv = nv; m.np = numel(kp);
m.costo = (sum((rv/cfg.sigma_v).^2) + sum((rp/cfg.sigma_p).^2)) / (nv + numel(kp));
end

function m = nodos_buscar(okV, okP, t, vAcc, dAcc, t0, tG, vG, pG, conPos, J, cfg)
% Busca el retraso de la velocidad GPS que mejor ajusta (o usa el fijo)
if ~isnan(cfg.latencia_gps_s)
    m = nodos_ajustar(cfg.latencia_gps_s, okV, okP, t, vAcc, dAcc, t0, tG, vG, pG, conPos, J, cfg);
    return
end
m = [];
nL = floor((cfg.latencia_max_s + 1e-9)/0.02) + 1;
rs = cell(1, nL); k = 0;
for i = 1:nL
    rs{i} = nodos_ajustar(round((i-1)*2)/100, okV, okP, t, vAcc, dAcc, t0, tG, vG, pG, conPos, J, cfg);
    if ~isempty(rs{i}) && (k == 0 || rs{i}.costo < rs{k}.costo), k = i; end
end
if k == 0, return, end
m = rs{k};
% el mínimo entre un paso y otro (parábola): sin esto, un redondeo cambia de paso y
% el tiempo brinca hasta 8 ms
if k == 1 || k == nL || isempty(rs{k-1}) || isempty(rs{k+1}), return, end
ra = rs{k-1}; rc = rs{k+1};
if ra.nv ~= m.nv || rc.nv ~= m.nv, return, end
cur = ra.costo - 2*m.costo + rc.costo;
if cur > 0
    f = nodos_ajustar(m.L + 0.01*(ra.costo - rc.costo)/cur, okV, okP, t, vAcc, dAcc, t0, tG, vG, pG, conPos, J, cfg);
    if ~isempty(f) && f.costo <= m.costo, m = f; end
end
end

function [rv, rp] = nodos_residuos(m, t, vAcc, dAcc, t0, tG, vG, pG, conPos, J, cfg)
% Lo que le falta al ajuste m para llegar a cada lectura (NaN si esa no toca)
Tn = cfg.nodo_s; tEnd = t(end);
rv = nan(size(tG)); rp = nan(size(tG));
x = tG - m.L; s = x > t0 + cfg.t_min_v & x < tEnd;
rv(s) = vG(s) - interp1(t, vAcc, x(s));
for j = 1:J, rv(s) = rv(s) - m.th(j)*nodo_hat(j, x(s), t0, Tn, J); end
if conPos
    x = tG - cfg.latencia_pos_s; s = isfinite(pG) & x > t0 + cfg.t_min_p & x < tEnd;
    rp(s) = pG(s) - interp1(t, dAcc, x(s)) - m.th(J+1);
    for j = 1:J, rp(s) = rp(s) - m.th(j)*nodo_ihat(j, x(s), t0, Tn, J); end
end
end

function ok = nodos_cuadran(r, firme, limMin, limIni)
% Lecturas que cuadran con el ajuste: las del principio tienen más margen
r = abs(r); rf = r(firme & isfinite(r));
if numel(rf) < 5, lim = Inf; else, lim = max(limMin, 4*1.4826*median(rf)); end
ok = ~(r > lim);
ok(~firme) = ~(r(~firme) > max(lim, limIni));
end

function fn = fusion_nodos(t, vAcc, t0, tG, vG, pG, cfg)
% Fusión por nodos (v2.4; en dos pasadas desde la v2.5). La velocidad del acelerómetro se corrige con c(t):
% lineal a tramos, 0 en el arranque y un nodo cada cfg.nodo_s. Los nodos y el
% desfase b de la posición salen de mínimos cuadrados con
%   velocidad GPS:  vG_k = vAcc(t_k - L) + c(t_k - L)       (L = retraso, se busca)
%   posición GPS:   pG_k = b + integral de (vAcc + c) hasta t_k - latencia_pos_s
% más dos condiciones suaves (b cerca de 0, c sin quiebres). A diferencia de
% 'modelo' (deriva + escala), sigue un error que cambia a media corrida: p. ej.
% el teléfono que se inclina en su soporte al arrancar.
% Al arrancar, el GPS del teléfono a veces se queda pegado 1-3 s y luego brinca,
% distinto en cada corrida: primero se ajusta solo con las lecturas de después de
% cfg.gps_firme_s, y las del principio entran si cuadran con ese ajuste.
fn = [];
Tn = cfg.nodo_s; tEnd = t(end);
dAcc = cumtrapz(t, vAcc);
tUlt = min(tEnd, tG(end));
J = max(1, ceil((tUlt - t0)/Tn - 1e-9));
conPos = ~isempty(pG) && any(isfinite(pG));
tarde = tG >= t0 + cfg.gps_firme_s;
dos = nnz(tarde & tG < tEnd) >= 6;                   % sin lecturas suficientes después, todas de una vez
firme = tarde | ~dos;
m = nodos_buscar(firme, firme, t, vAcc, dAcc, t0, tG, vG, pG, conPos, J, cfg);
if isempty(m), return; end
% lecturas atípicas (GPS pegado, saltos): se quitan y se vuelve a ajustar
desc = 0;
for vuelta = 1:1+dos
    [rv, rp] = nodos_residuos(m, t, vAcc, dAcc, t0, tG, vG, pG, conPos, J, cfg);
    okV = nodos_cuadran(rv, firme, 0.5, cfg.lim_ini_v);
    okP = nodos_cuadran(rp, firme, 3.0, cfg.lim_ini_p);
    m2 = nodos_buscar(okV, okP, t, vAcc, dAcc, t0, tG, vG, pG, conPos, J, cfg);
    if isempty(m2), break, end
    m = m2; desc = nnz(~okV) + nnz(~okP);
end
c = zeros(size(t));
for j = 1:J, c = c + m.th(j) * nodo_hat(j, t, t0, Tn, J); end
fn = struct('c', c, 'lag', m.L, 'nodos', m.th(1:J), 'b', m.th(J+1), ...
            'costo', m.costo, 'descartadas', desc, 'nv', m.nv, 'np', m.np);
end

function p = mc2(x1, x2, e)
% Mínimos cuadrados sin término independiente: e ~ p(1)*x1 + p(2)*x2
a = sum(x1.^2); b = sum(x1.*x2); c = sum(x2.^2); d = sum(x1.*e); f = sum(x2.*e);
dt_ = a*c - b^2;
if abs(dt_) < 1e-12
    if a > 0, p = [d/a, 0]; else, p = [0, 0]; end
else
    p = [(d*c - b*f)/dt_, (a*f - b*d)/dt_];
end
end

function [tOn, g, u, aL] = refinar_inicio(tq, Af, g0, kPk, cfg)
% Afina el instante de arranque:
%  - eje "adelante" alrededor del pico de aceleración
%  - inicio = donde la recta del frente de subida (20%-80% del pico) cruza 0
%  - gravedad = mediana del reposo justo antes de ese inicio (auto en stage)
% Se repite para que gravedad e inicio se ajusten entre sí.
fs = cfg.fs; n = numel(tq);
g = g0; tOn = NaN; u = nan(1,3); aL = [];
for it = 1:3
    Dyn = Af - g;
    i1 = max(1, kPk - round(0.2*fs)); i2 = min(n, kPk + fs);
    s = sum(Dyn(i1:i2, :), 1);
    if ~(norm(s) > 0), tOn = NaN; return, end
    u = s / norm(s);
    aL = Dyn * u.';
    j1 = max(1, kPk - round(0.3*fs)); j2 = min(n, kPk + round(0.3*fs));
    [pk, ip] = max(aL(j1:j2)); kp = j1 + ip - 1;
    if ~(pk > cfg.umbral_mov), tOn = NaN; return, end
    k50 = find(aL(1:kp-1) < 0.5*pk, 1, 'last');
    if isempty(k50), tOn = NaN; return, end
    k50 = k50 + 1;
    k20 = k50;
    while k20 > 1 && aL(k20) >= 0.2*pk, k20 = k20 - 1; end
    k80 = k50;
    while k80 < kp && aL(k80) < 0.8*pk, k80 = k80 + 1; end
    x = tq(k20:k80) - tq(k50); y = aL(k20:k80);
    m = numel(x); sx = sum(x); sy = sum(y); sxx = sum(x.^2); sxy = sum(x.*y);
    den = m*sxx - sx^2;
    if den > 0, p1 = (m*sxy - sx*sy)/den; else, p1 = 0; end
    p0 = (sy - p1*sx)/m;
    if p1 > 0, tOn = tq(k50) - p0/p1; else, tOn = tq(k20); end
    tOn = min(max(tOn, tq(k20) - 0.2), tq(k50));
    if it == 3, break, end
    w = tq >= tOn - cfg.reposo_s & tq <= tOn - 0.1;
    if nnz(w) < 10, break, end
    g = median(Af(w, :), 1);
end
end

function [s, h, tFin, vibra] = curva_arranque(tA, A, g, u, t0, cfg)
% Curva del arranque (v2.6). En el primer pie el ruido del acelerómetro pesa más que
% nada y el GPS todavía no ayuda, así que el empujón se ajusta por mínimos cuadrados a
% las lecturas crudas con una curva a tramos rectos que arranca en t0 + s y nunca baja:
%    y(t) = h0 + h(1)*r1(t) + ... + h(J)*rJ(t),   rj = rampa de 0 a 1 en el tramo j,  h >= 0
% Para cada s lo demás es lineal; s se busca. Pesos de Huber: un golpe suelto cuenta
% menos. h = [] si no hay lecturas suficientes; vibra = lo que las lecturas se salen de la curva.
vibra = NaN; s = 0; h = []; tFin = t0 + cfg.curva_vent_s;
k = tA >= t0 - 0.6 & tA <= t0 + cfg.curva_vent_s + 0.05;
if nnz(k) < 30, return, end
x = tA(k) - t0;
y = (A(k, :) - g) * u.';
w = zeros(numel(x), 1) + 1;
[s, h, e] = curva_buscar(x, y, w, 0, 10, 0.02, cfg);
for it = 1:2
    lim = 1.5*max(0.3, 1.4826*median(abs(e)));
    w = min(1, lim ./ max(1e-9, abs(e)));
    if it == 1, n = 3; ps = 0.02; else, n = 6; ps = 0.01; end
    [s, h, e] = curva_buscar(x, y, w, s, n, ps, cfg);
end
% el mínimo entre los pasos de 0.01 s (parábola): sin esto, un redondeo de los datos lo brinca un paso entero
[~, ~, f0] = curva_ajustar(x, y, w, s, cfg);
[~, ~, f1] = curva_ajustar(x, y, w, s - 0.01, cfg);
[~, ~, f2] = curva_ajustar(x, y, w, s + 0.01, cfg);
if f1 - 2*f0 + f2 > 0
    s = s + max(-0.005, min(0.005, 0.005*(f1 - f2)/(f1 - 2*f0 + f2)));
    [h, e] = curva_ajustar(x, y, w, s, cfg);
end
vibra = 1.4826*median(abs(e));
end

function [s, h, e] = curva_buscar(x, y, w, c, n, ps, cfg)
% Prueba inicios alrededor de c y se queda con el que mejor explica las lecturas
mejor = Inf; s = c; h = []; e = [];
for i = -n:n
    [hi, ei, sse] = curva_ajustar(x, y, w, c + i*ps, cfg);
    if sse < mejor, mejor = sse; s = c + i*ps; h = hi; e = ei; end
end
end

function [h, e, sse] = curva_ajustar(x, y, w, s, cfg)
% Mínimos cuadrados con pesos para un inicio dado
J = round(cfg.curva_vent_s/cfg.curva_paso_s);
F = [zeros(numel(x), 1) + 1, curva_rampas(x, s, J, cfg.curva_paso_s)];
N = F.' * (w .* F);
b = F.' * (w .* y);
N(1,1) = N(1,1) + 20;                       % la gravedad ya se midió en reposo: h0 casi 0
for j = 2:J
    N(j,j) = N(j,j) + cfg.curva_suave;  N(j+1,j+1) = N(j+1,j+1) + cfg.curva_suave;
    N(j,j+1) = N(j,j+1) - cfg.curva_suave;  N(j+1,j) = N(j+1,j) - cfg.curva_suave;
end
usa = 1:J+1;
while true                                  % el tramo que quiera bajar se queda plano y se ajusta otra vez
    z = zeros(J+1, 1);
    z(usa) = N(usa, usa) \ b(usa);
    [q, p] = min(z(2:end));
    if q >= 0, break, end
    usa = usa(usa ~= p + 1);
end
h = z(2:end);
e = y - F*z;
sse = 20*z(1)^2 + cfg.curva_suave*sum(diff(h).^2) + sum(w .* e.^2);
end

function F = curva_rampas(x, s, J, paso)
F = min(1, max(0, (x - s - (0:J-1)*paso)/paso));
end

function j0 = curva_cola(h, cfg)
% Los primeros tramos casi planos no cuentan como movimiento
j0 = 0; q = 0; total = sum(h);
while j0 < numel(h) - 1
    q = q + h(j0 + 1);
    if q >= cfg.curva_cola*total, break, end
    j0 = j0 + 1;
end
end

function [th, vh] = buscar_hito(hitos, D)
k = find(abs([hitos.dist_m] - D) < 0.01, 1);
if isempty(k), th = NaN; vh = NaN; else, th = hitos(k).t; vh = hitos(k).v_kmh; end
end

function d = haversine(lat1, lon1, lat2, lon2)
R = 6371000;
p1 = deg2rad(lat1); p2 = deg2rad(lat2);
dp = deg2rad(lat2 - lat1); dl = deg2rad(lon2 - lon1);
a = sin(dp/2).^2 + cos(p1).*cos(p2).*sin(dl/2).^2;
d = 2*R*atan2(sqrt(a), sqrt(1 - a));
end

function drag_reporte(R, graficar)
%DRAG_REPORTE  Imprime los resultados de drag_procesar y (opcional) dibuja 6 gráficas.
if nargin < 2, graficar = true; end
if ~R.ok
    fprintf('\nNo se pudo calcular la corrida: %s\n', R.mensaje);
    return
end
cfg = R.cfg; c = R.calidad;

fprintf('\n============ RESULTADOS (%s) ============\n', cfg.version);
fprintf('Rollout: %.1f ft  |  Método: %s\n\n', cfg.rollout_ft, c.metodo);
fprintf('%-17s %9s %11s\n', 'Hito', 'Tiempo', 'Velocidad');
for k = 1:numel(R.hitos)
    h = R.hitos(k);
    if h.dist_m > cfg.distancia_final + 0.01, continue, end
    if isfinite(h.t)
        fprintf('%-17s %7.3f s %6.1f km/h\n', h.nombre, h.t, h.v_kmh);
    else
        fprintf('%-17s %9s\n', h.nombre, '--');
    end
end
fprintf('\n');
imprimir_t('0-100 km/h', R.t_0_100);
imprimir_t('0-60 mph', R.t_0_60mph);
if isfinite(R.trampa_kmh)
    fprintf('%-17s %7.1f km/h (últimos 66 ft)\n', 'Vel. de trampa', R.trampa_kmh);
end
fprintf('%-17s %7.1f km/h\n', 'Vel. máxima', R.est.v_max_kmh);
fprintf('%-17s %7.2f g\n',   'Acel. máx.', R.est.a_max_g);
fprintf('%-17s %7.2f g\n',   'Acel. promedio', R.est.a_prom_g);
if ~R.completo
    fprintf('\nCorrida incompleta: se recorrieron %.0f m de %.0f m.\n', ...
        R.est.distancia_total, cfg.distancia_final);
end

fprintf('\n--- Calidad de datos ---\n');
if cfg.rollout_ft > 0
    fprintf('Del primer movimiento al rollout (%.1f ft): %.3f s\n', cfg.rollout_ft, R.tRo - R.t0);
end
if c.mov_ignorados > 0
    fprintf('Movimientos ignorados antes del arranque: %d (máx %.0f km/h)\n', ...
        c.mov_ignorados, c.v_max_ignorado_kmh);
end
fprintf('GPS: %.1f Hz, %d puntos en la corrida, precisión %.1f m, retraso %.2f s\n', ...
    c.gps_hz, c.n_gps_corrida, c.hacc_mediana_m, c.latencia_gps_s);
if isfinite(c.acc_hz)
    fprintf('Acelerómetro: %.0f Hz, ruido en reposo %.2f m/s^2, gravedad %.2f m/s^2\n', ...
        c.acc_hz, c.ruido_reposo, c.g_medida);
end
if isfinite(c.dist_pos_m)
    fprintf('Distancia a la meta: integrada %.1f m vs posición GPS %.1f m\n', ...
        c.dist_integrada_m, c.dist_pos_m);
end
for k = 1:numel(R.avisos)
    fprintf('AVISO: %s\n', R.avisos{k});
end

if ~graficar, return, end

%% --- 6 gráficas ---
x  = R.t - R.tRo;                 % 0 = inicio del cronómetro (tras el rollout)
xg = R.gps.t - R.tRo;
okH = isfinite([R.hitos.t]);
lim = [min(x) max(x)];

figure('Name', 'Velocidad vs Tiempo');
plot(x, R.v*3.6, 'LineWidth', 1.6); hold on
plot(xg, R.gps.v*3.6, 'o', 'MarkerSize', 5); hold off
xlim(lim); grid on
xlabel('Tiempo [s]'); ylabel('Velocidad [km/h]'); title('Velocidad vs Tiempo');
legend('Calculada', 'GPS crudo', 'Location', 'southeast');

figure('Name', 'Distancia vs Tiempo');
plot(x, R.d, 'LineWidth', 1.6); hold on
plot([R.hitos(okH).t], [R.hitos(okH).dist_m], 'o', 'MarkerSize', 7, 'LineWidth', 1.4); hold off
grid on; xlabel('Tiempo [s]'); ylabel('Distancia [m]'); title('Distancia vs Tiempo (con hitos)');

figure('Name', 'Fuerza G vs Tiempo');
plot(x, R.a/9.80665, 'LineWidth', 1.4);
grid on; xlabel('Tiempo [s]'); ylabel('g longitudinal'); title('Fuerza G vs Tiempo');

figure('Name', 'Aceleración vs Distancia');
plot(R.d, R.a, 'LineWidth', 1.4);
grid on; xlabel('Distancia [m]'); ylabel('Aceleración [m/s^2]'); title('Aceleración vs Distancia');

figure('Name', 'Velocidad vs Distancia');
plot(R.d, R.v*3.6, 'LineWidth', 1.6);
grid on; xlabel('Distancia [m]'); ylabel('Velocidad [km/h]'); title('Velocidad vs Distancia');

i60 = R.d <= 18.288 * 1.2;
figure('Name', '60 ft');
plot(x(i60), R.d(i60), 'LineWidth', 1.6); hold on
plot(x(i60), 18.288*ones(nnz(i60), 1), '--'); hold off
grid on; xlabel('Tiempo [s]'); ylabel('Distancia [m]'); title('60 ft - Distancia vs Tiempo');
end

function imprimir_t(nombre, t)
if isfinite(t)
    fprintf('%-17s %7.3f s\n', nombre, t);
else
    fprintf('%-17s %9s\n', nombre, '--');
end
end
