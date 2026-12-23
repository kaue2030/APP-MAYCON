import { VehiclePricingSummary, YardSpot, VehicleRecord } from '../types';

export const MIN_DAILY_RATE = 2.00; // Valor mínimo de 2 reais
export const DEFAULT_DAILY_RATE = MIN_DAILY_RATE; // Padrão inicial no valor mínimo (R$ 2,00 por dia)
export const YARD_TIME_ZONE = 'America/Sao_Paulo'; // Horário oficial de Betim, MG - Brasil (UTC-3)
export const YARD_UTC_OFFSET = '-03:00';

/**
 * Converts wall-clock date/time components in Betim/Brasília (UTC-3) to an exact UTC ISO string,
 * independent of the browser or server operating system timezone.
 */
export function toBrazilIso(
  year: number,
  month: number,
  day: number,
  hour: number = 0,
  minute: number = 0,
  second: number = 0
): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  const isoWithOffset = `${year}-${pad(month)}-${pad(day)}T${pad(hour)}:${pad(minute)}:${pad(second)}${YARD_UTC_OFFSET}`;
  const d = new Date(isoWithOffset);
  return Number.isNaN(d.getTime()) ? new Date().toISOString() : d.toISOString();
}

/**
 * Extracts wall-clock date/time parts in Betim/Brasília (America/Sao_Paulo).
 */
function getBrazilParts(date: Date | string = new Date()): {
  year: string;
  month: string;
  day: string;
  hour: string;
  minute: string;
  second: string;
} | null {
  const d = typeof date === 'string' ? new Date(date) : date;
  if (Number.isNaN(d.getTime())) return null;
  const formatter = new Intl.DateTimeFormat('en-GB', {
    timeZone: YARD_TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false
  });
  const map: Record<string, string> = {};
  for (const part of formatter.formatToParts(d)) {
    if (part.type !== 'literal') {
      map[part.type] = part.value;
    }
  }
  const hour = map.hour === '24' ? '00' : map.hour;
  return {
    year: map.year,
    month: map.month,
    day: map.day,
    hour,
    minute: map.minute,
    second: map.second
  };
}

/**
 * Returns the YYYY-MM-DD calendar date key in Betim/Brasília timezone.
 */
export function getBrazilDateKey(date: Date | string = new Date()): string {
  const parts = getBrazilParts(date);
  if (!parts) return '';
  return `${parts.year}-${parts.month}-${parts.day}`;
}

export function formatCurrency(value?: number): string {
  if (value === undefined || isNaN(value)) {
    return 'R$ 0,00';
  }
  return value.toLocaleString('pt-BR', {
    style: 'currency',
    currency: 'BRL',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  });
}

/**
 * Validates a daily rate against the minimum requirement of R$ 2,00.
 */
export function validateDailyRate(rate: number): { isValid: boolean; error?: string } {
  if (typeof rate !== 'number' || isNaN(rate) || rate < MIN_DAILY_RATE) {
    return {
      isValid: false,
      error: `Insira um valor válido. O valor mínimo da diária é de ${formatCurrency(MIN_DAILY_RATE)}.`
    };
  }
  return { isValid: true };
}

/**
 * Calculates time spent and pricing breakdown (Dia, Semana, Mês e Total Acumulado)
 */
export function calculatePricing(
  entryIso: string,
  exitIso?: string,
  dailyRate: number = DEFAULT_DAILY_RATE
): VehiclePricingSummary {
  // Enforce minimum rate of R$ 2,00
  const rate =
    typeof dailyRate === 'number' && !isNaN(dailyRate) && dailyRate >= MIN_DAILY_RATE
      ? dailyRate
      : DEFAULT_DAILY_RATE;

  let diffMs = 0;
  try {
    const start = new Date(entryIso).getTime();
    const end = exitIso ? new Date(exitIso).getTime() : Date.now();
    if (!isNaN(start) && !isNaN(end)) {
      diffMs = Math.max(0, end - start);
    }
  } catch {
    diffMs = 0;
  }

  const minutes = Math.floor(diffMs / (1000 * 60));
  const hours = Math.floor(minutes / 60);
  const days = Math.floor(hours / 24);

  let durationText = '';
  if (days > 0) {
    const remainingHours = hours % 24;
    durationText = `${days}d ${remainingHours}h`;
  } else if (hours > 0) {
    const remainingMinutes = minutes % 60;
    durationText = `${hours}h ${remainingMinutes}min`;
  } else {
    durationText = `${minutes} min`;
  }

  // Diária mínima de 1 dia para qualquer tempo de permanência
  // Cada fração de 24h conta como 1 diária (Math.ceil)
  const billedDays = Math.max(1, Math.ceil(Math.max(1, diffMs) / (1000 * 60 * 60 * 24)));

  const totalAccrued = billedDays * rate;
  const weeklyRate = rate * 7;
  const monthlyRate = rate * 30;

  return {
    dailyRate: rate,
    durationText,
    billedDays,
    totalAccrued,
    weeklyRate,
    monthlyRate
  };
}

export interface YardBillingItem {
  spot: YardSpot;
  vehicle: VehicleRecord;
  pricing: VehiclePricingSummary;
}

export interface YardBillingTotals {
  vehicleCount: number;
  totalBilledDays: number;
  totalAccrued: number;
  totalDaily: number;
  totalWeekly: number;
  totalMonthly: number;
  items: YardBillingItem[];
}

/**
 * Automatically calculates daily rates and total amounts due for all vehicles currently in the yard.
 */
export function calculateYardTotals(
  spots: YardSpot[],
  referenceIso?: string
): YardBillingTotals {
  const items: YardBillingItem[] = [];
  let totalBilledDays = 0;
  let totalAccrued = 0;
  let totalDaily = 0;
  let totalWeekly = 0;
  let totalMonthly = 0;

  spots.forEach(spot => {
    if (spot.status === 'occupied' && spot.currentVehicle) {
      const vehicle = spot.currentVehicle;
      const pricing = calculatePricing(
        vehicle.entryTime,
        referenceIso,
        vehicle.dailyRate ?? DEFAULT_DAILY_RATE
      );
      items.push({ spot, vehicle, pricing });
      totalBilledDays += pricing.billedDays;
      totalAccrued += pricing.totalAccrued;
      totalDaily += pricing.dailyRate;
      totalWeekly += pricing.weeklyRate;
      totalMonthly += pricing.monthlyRate;
    }
  });

  items.sort((a, b) => a.spot.spotNumber - b.spot.spotNumber);

  return {
    vehicleCount: items.length,
    totalBilledDays,
    totalAccrued,
    totalDaily,
    totalWeekly,
    totalMonthly,
    items
  };
}

/**
 * Formats a Date or ISO string to YYYY-MM-DDTHH:mm in Betim/Brasília (America/Sao_Paulo) timezone,
 * expected by HTML5 datetime-local inputs.
 */
export function toLocalDatetimeInputValue(date: Date | string = new Date()): string {
  try {
    const parts = getBrazilParts(date);
    if (!parts) return '';
    return `${parts.year}-${parts.month}-${parts.day}T${parts.hour}:${parts.minute}`;
  } catch {
    return '';
  }
}

/**
 * Converts a datetime-local value (YYYY-MM-DDTHH:mm) interpreted in Betim/Brasília (UTC-3)
 * to a standard UTC ISO string, regardless of device timezone.
 */
export function fromLocalDatetimeInputValue(val: string, fallbackIso?: string): string {
  if (!val) return fallbackIso || new Date().toISOString();
  try {
    const match = val.match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?/);
    if (match) {
      return toBrazilIso(
        Number(match[1]),
        Number(match[2]),
        Number(match[3]),
        Number(match[4]),
        Number(match[5]),
        match[6] ? Number(match[6]) : 0
      );
    }
    const d = new Date(val);
    if (isNaN(d.getTime())) return fallbackIso || new Date().toISOString();
    return d.toISOString();
  } catch {
    return fallbackIso || new Date().toISOString();
  }
}
