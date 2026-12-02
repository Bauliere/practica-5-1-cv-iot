export const vehicleId = 1;
export const apiBase = 'https://vehiculo-iot.34-225-114-88.sslip.io';
export const wsUrl = apiBase.replace('https:', 'wss:') + '/ws/vehiculos/' + vehicleId;
export const tuning = Object.freeze({
  stableMs: 250,
  lossMs: 200,
  pinchClose: 0.3,
  pinchOpen: 0.54,
  tiltStart: 24,
  tiltRelease: 15,
  frameHoldMs: 220,
  palmHoldMs: 360,
  trailHoldMs: 2000,
  trailHoldGapMs: 280,
  trailMs: 9000,
  stampMs: 95,
  effectLossMs: 320
});
