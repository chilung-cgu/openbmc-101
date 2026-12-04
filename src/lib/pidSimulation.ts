export interface PidTickPoint {
  tick: number;
  tempC: number;
  targetTempC: number;
  pwmPercent: number;
}

export interface PidStepInput {
  kp: number;
  ki: number;
  kd: number;
  targetTempC: number;
  loadWatts: number;
  manualMode: boolean;
  manualPwm: number;
  sensorOk: boolean;
  warningHighC: number;
  criticalHighC: number;
  dt?: number;
}

export interface PidSimState {
  tick: number;
  tempC: number;
  prevError: number;
  integral: number;
  pwmPercent: number;
  rpm: number;
  thresholdState: 'Normal' | 'WarningHigh' | 'CriticalHigh' | 'Failsafe';
  history: PidTickPoint[];
}

const AMBIENT_TEMP_C = 26;
const THERMAL_MASS_J_PER_C = 16;
const MAX_HISTORY_TICKS = 60;

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

export function pwmToRpm(pwmPercent: number): number {
  return Math.round(1800 + (clamp(pwmPercent, 0, 100) / 100) * 10200);
}

export function evaluateThresholdState(
  tempC: number,
  warningHighC: number,
  criticalHighC: number,
  sensorOk: boolean,
): PidSimState['thresholdState'] {
  if (!sensorOk) return 'Failsafe';
  if (tempC >= criticalHighC) return 'CriticalHigh';
  if (tempC >= warningHighC) return 'WarningHigh';
  return 'Normal';
}

export function stepThermalPid(prev: PidSimState, input: PidStepInput): PidSimState {
  const dt = input.dt ?? 1;
  const error = prev.tempC - input.targetTempC;
  const pTerm = input.kp * error;
  const nextIntegral = clamp(prev.integral + input.ki * error * dt, -30, 50);
  const dTerm = input.kd * ((error - prev.prevError) / dt);

  let pwmPercent: number;
  if (input.manualMode) {
    pwmPercent = Math.round(clamp(input.manualPwm, 0, 100));
  } else if (!input.sensorOk) {
    pwmPercent = 100;
  } else {
    pwmPercent = Math.round(clamp(30 + pTerm + nextIntegral + dTerm, 20, 100));
  }

  // Thermal plant: cooling conductance scales with fan PWM / RPM
  const coolingConductance = 0.6 + (pwmPercent / 100) * 5.4;
  const heatDissipated = coolingConductance * (prev.tempC - AMBIENT_TEMP_C);
  const deltaTemp = ((input.loadWatts - heatDissipated) / THERMAL_MASS_J_PER_C) * dt;
  const nextTempC = Number(clamp(prev.tempC + deltaTemp, 20, 110).toFixed(2));
  const nextTick = prev.tick + 1;

  const thresholdState = evaluateThresholdState(
    nextTempC,
    input.warningHighC,
    input.criticalHighC,
    input.sensorOk,
  );

  const nextPoint: PidTickPoint = {
    tick: nextTick,
    tempC: nextTempC,
    targetTempC: input.targetTempC,
    pwmPercent,
  };

  return {
    tick: nextTick,
    tempC: nextTempC,
    prevError: error,
    integral: input.manualMode || !input.sensorOk ? prev.integral : nextIntegral,
    pwmPercent,
    rpm: pwmToRpm(pwmPercent),
    thresholdState,
    history: [...prev.history.slice(-(MAX_HISTORY_TICKS - 1)), nextPoint],
  };
}

export function generateInitialPidHistory(
  initialTempC: number,
  input: PidStepInput,
  length = 24,
): PidSimState {
  const initialError = initialTempC - input.targetTempC;
  const initialPwm = input.manualMode
    ? Math.round(clamp(input.manualPwm, 0, 100))
    : !input.sensorOk
      ? 100
      : Math.round(clamp(30 + input.kp * initialError, 20, 100));

  let current: PidSimState = {
    tick: 0,
    tempC: initialTempC,
    prevError: initialError,
    integral: 0,
    pwmPercent: initialPwm,
    rpm: pwmToRpm(initialPwm),
    thresholdState: evaluateThresholdState(
      initialTempC,
      input.warningHighC,
      input.criticalHighC,
      input.sensorOk,
    ),
    history: [
      {
        tick: 0,
        tempC: initialTempC,
        targetTempC: input.targetTempC,
        pwmPercent: initialPwm,
      },
    ],
  };

  for (let i = 0; i < length; i++) {
    current = stepThermalPid(current, input);
  }
  return current;
}

export function simulatePidTrajectory(
  initial: PidSimState,
  input: PidStepInput,
  steps: number,
): PidSimState {
  let current = initial;
  for (let i = 0; i < steps; i++) {
    current = stepThermalPid(current, input);
  }
  return current;
}
