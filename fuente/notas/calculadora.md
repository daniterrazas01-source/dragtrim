# Calculadora "Rooster Racing"

Pestaña **Calcular** (desde la 0.5): la hoja de Excel de Daniel
(`archivo/originales/ROOSTER_RACING.xlsx`) para **aproximar** tiempos con peso y caballos (no para
comprobar boletas). Fórmulas de Hale: ET 1/4 = 5.825·(lb/whp)^⅓, MPH = 234·(whp/lb)^⅓;
whp = hp·0.86·(1 − 0.03·DA/1000) (+ shot de nitro ya en la llanta); turbo: (hp + hp·boost/presión)·…;
1/8 = 1/4 ÷ 1.565 (tiempo) y ÷ 1.27 (velocidad); 60 ft = 0.145·ET; DA de la hoja =
((T − (15 − 0.002·alt))·120 + alt)·1.075. Condiciones del aire: "En la pista (teléfono)" =
ubicación (redondeada ~1 km) + clima de Open-Meteo (presión, temperatura, humedad → DA real, sin
el ×1.075; sin internet: altitud del GPS + temperatura escrita) o "Altura que yo elija" (pistas de
la hoja: El Charco 5600, Villa 5100, Chihuahua 4900, Caldera 4100, Monterrey 1440 ft; u otra altura;
o la DA escrita). Correcciones contra el Excel (Daniel debe confirmarlas): 0-60 siempre en mph (la
hoja mezclaba km/h con el factor de mph), turbo con presión de la tabla a la DA (la hoja: 11.34 fijo),
sin caballos desde el 60 ft (la hoja usaba 0.141 al revés), el inverso resta nitro/boost.
`Rooster.hoja()` reproduce la hoja celda por celda (probado contra LibreOffice).
Valores de inicio (0.5.2, guiño personal de Daniel): **1320 lb y 308 hp** (la hoja traía 3100/420;
quien tenía guardados exactamente 3100/420 pasa a los nuevos). Condiciones de inicio: Villa 5100 ft, 20 °C.
