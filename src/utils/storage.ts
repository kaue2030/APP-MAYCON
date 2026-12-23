import { YardSpot, VehicleRecord } from '../types';
import { DEFAULT_DAILY_RATE, MIN_DAILY_RATE, YARD_TIME_ZONE, toBrazilIso } from './pricing';

const STORAGE_SPOTS_KEY = 'ABM_TRANSPORTADORA_PATIO_SPOTS_V4';
const STORAGE_HISTORY_KEY = 'ABM_TRANSPORTADORA_PATIO_HISTORY_V3';
const STORAGE_LAST_SAVED_KEY = 'ABM_TRANSPORTADORA_LAST_SAVED_V1';
const STORAGE_CAPACITY_KEY = 'ABM_TRANSPORTADORA_CAPACITY_V1';

export const DEFAULT_YARD_CAPACITY = 1000;
export const MIN_YARD_CAPACITY = 10;
export const MAX_YARD_CAPACITY = 5000;

export function clampYardCapacity(value: number): number {
  if (!Number.isFinite(value)) return DEFAULT_YARD_CAPACITY;
  return Math.max(MIN_YARD_CAPACITY, Math.min(MAX_YARD_CAPACITY, Math.round(value)));
}

export function loadYardCapacity(): number {
  try {
    const raw = localStorage.getItem(STORAGE_CAPACITY_KEY);
    if (!raw) return DEFAULT_YARD_CAPACITY;
    const parsed = parseInt(raw, 10);
    if (Number.isNaN(parsed)) return DEFAULT_YARD_CAPACITY;
    return clampYardCapacity(parsed);
  } catch {
    return DEFAULT_YARD_CAPACITY;
  }
}

export function saveYardCapacity(capacity: number): number {
  const safe = clampYardCapacity(capacity);
  try {
    localStorage.setItem(STORAGE_CAPACITY_KEY, String(safe));
    localStorage.setItem(STORAGE_LAST_SAVED_KEY, new Date().toISOString());
  } catch (error) {
    console.error('Error saving yard capacity:', error);
  }
  return safe;
}

export function getHighestOccupiedSpot(spots: YardSpot[]): number {
  let max = 0;
  for (const spot of spots) {
    if (spot.status === 'occupied' && spot.spotNumber > max) {
      max = spot.spotNumber;
    }
  }
  return max;
}

export function resizeYardSpots(spots: YardSpot[], targetCapacity: number): {
  spots: YardSpot[];
  capacity: number;
  relocatedCount?: number;
  error?: string;
} {
  const safeCapacity = clampYardCapacity(targetCapacity);
  const occupiedSpots = spots.filter(s => s.status === 'occupied' && s.currentVehicle);

  if (safeCapacity < occupiedSpots.length) {
    return {
      spots,
      capacity: spots.length,
      error: `Há ${occupiedSpots.length} veículos estacionados no pátio. A capacidade mínima precisa ser pelo menos ${occupiedSpots.length} vagas para não perder nenhum veículo.`
    };
  }

  const nextSpots: YardSpot[] = Array.from({ length: safeCapacity }, (_, index) => {
    const spotNumber = index + 1;
    const existing = spots.find(s => s.spotNumber === spotNumber);
    return existing ? { ...existing } : { spotNumber, status: 'free' as const };
  });

  const overflowVehicles = occupiedSpots
    .filter(s => s.spotNumber > safeCapacity)
    .sort((a, b) => a.spotNumber - b.spotNumber);

  let relocatedCount = 0;
  for (const overflow of overflowVehicles) {
    if (!overflow.currentVehicle) continue;
    const freeSlotIndex = nextSpots.findIndex(s => s.status === 'free');
    if (freeSlotIndex === -1) break;
    const newSpotNumber = nextSpots[freeSlotIndex].spotNumber;
    nextSpots[freeSlotIndex] = {
      spotNumber: newSpotNumber,
      status: 'occupied',
      currentVehicle: {
        ...overflow.currentVehicle,
        spotNumber: newSpotNumber
      }
    };
    relocatedCount += 1;
  }

  saveYardCapacity(safeCapacity);
  saveYardSpots(nextSpots);
  return { spots: nextSpots, capacity: safeCapacity, relocatedCount };
}

// Always interpret PDF dates/times in Betim, MG - Brasil (America/Sao_Paulo, UTC-3)
const localIso = (year: number, month: number, day: number, hour: number, minute: number): string =>
  toBrazilIso(year, month, day, hour, minute, 0);

// Exact 34 vehicles imported from RELATORIO_PATIO_2026-12-23_1147.pdf
const SAMPLE_VEHICLES: Partial<VehicleRecord>[] = [
  {
    spotNumber: 1,
    plate: 'UAI2A48',
    model: 'IVECO',
    vehicleType: 'Caminhão Toco/3/4',
    driverName: '',
    companyName: 'COPASA',
    destination: '',
    cargoDescription: '',
    entryTime: localIso(2026, 12, 2, 9, 0),
    status: 'active',
    dailyRate: 10,
    notes: 'ODÔMETRO KM 26.994 km'
  },
  {
    spotNumber: 2,
    plate: 'UAI2G24',
    model: 'IVECO',
    vehicleType: 'Caminhão Toco/3/4',
    driverName: '',
    companyName: 'COPASA',
    destination: '',
    cargoDescription: '',
    entryTime: localIso(2026, 12, 2, 9, 0),
    status: 'active',
    dailyRate: 10,
    notes: 'ODÔMETRO KM 15.887 km'
  },
  {
    spotNumber: 3,
    plate: 'QXO3I75',
    model: 'IVECO',
    vehicleType: 'Caminhão Toco/3/4',
    driverName: '',
    companyName: 'COPASA',
    destination: '',
    cargoDescription: '',
    entryTime: localIso(2026, 12, 2, 9, 0),
    status: 'active',
    dailyRate: 10,
    notes: 'KM ODÔMETRO 13.177 km'
  },
  {
    spotNumber: 4,
    plate: 'SJH1A44',
    model: 'IVECO',
    vehicleType: 'Caminhão Toco/3/4',
    driverName: '',
    companyName: 'COPASA',
    destination: '',
    cargoDescription: '',
    entryTime: localIso(2026, 12, 2, 9, 0),
    status: 'active',
    dailyRate: 10,
    notes: 'ODÔMETRO KM 24.403 km'
  },
  {
    spotNumber: 5,
    plate: 'UAI2G18',
    model: 'IVECO',
    vehicleType: 'Caminhão Toco/3/4',
    driverName: '',
    companyName: 'COPASA',
    destination: '',
    cargoDescription: '',
    entryTime: localIso(2026, 12, 2, 9, 0),
    status: 'active',
    dailyRate: 10,
    notes: 'ODÔMETRO KM 25.779 km'
  },
  {
    spotNumber: 6,
    plate: 'UAI2A39',
    model: 'IVECO',
    vehicleType: 'Caminhão Toco/3/4',
    driverName: '',
    companyName: 'COPASA',
    destination: '',
    cargoDescription: '',
    entryTime: localIso(2026, 12, 2, 9, 0),
    status: 'active',
    dailyRate: 10,
    notes: 'KM ODÔMETRO 10.014 km'
  },
  {
    spotNumber: 7,
    plate: 'UAI2A26',
    model: 'IVECO',
    vehicleType: 'Caminhão Toco/3/4',
    driverName: '',
    companyName: 'COPASA',
    destination: '',
    cargoDescription: '',
    entryTime: localIso(2026, 12, 3, 10, 16),
    status: 'active',
    dailyRate: 10,
    notes: 'KM ODÔMETRO 62.753 km'
  },
  {
    spotNumber: 8,
    plate: 'UAI2G10',
    model: 'IVECO',
    vehicleType: 'Caminhão Toco/3/4',
    driverName: '',
    companyName: 'COPASA',
    destination: '',
    cargoDescription: '',
    entryTime: localIso(2026, 12, 3, 10, 16),
    status: 'active',
    dailyRate: 10,
    notes: 'ODÔMETRO KM 22.784 km'
  },
  {
    spotNumber: 9,
    plate: 'UAI2G26',
    model: 'IVECO',
    vehicleType: 'Caminhão Toco/3/4',
    driverName: '',
    companyName: 'COPASA',
    destination: '',
    cargoDescription: '',
    entryTime: localIso(2026, 12, 4, 11, 30),
    status: 'active',
    dailyRate: 10,
    notes: 'ODÔMETRO KM 14.286 km'
  },
  {
    spotNumber: 10,
    plate: 'UAI2G19',
    model: 'IVECO',
    vehicleType: 'Caminhão Toco/3/4',
    driverName: '',
    companyName: 'COPASA',
    destination: '',
    cargoDescription: '',
    entryTime: localIso(2026, 12, 9, 15, 15),
    status: 'active',
    dailyRate: 10,
    notes: 'ODÔMETRO KM 29,176 km'
  },
  {
    spotNumber: 11,
    plate: 'UAI2G09',
    model: 'IVECO',
    vehicleType: 'Caminhão Toco/3/4',
    driverName: '',
    companyName: 'COPASA',
    destination: '',
    cargoDescription: '',
    entryTime: localIso(2026, 12, 9, 15, 15),
    status: 'active',
    dailyRate: 10,
    notes: 'ODÔMETRO KM 36592 KM'
  },
  {
    spotNumber: 12,
    plate: 'UAI1I37',
    model: 'IVECO',
    vehicleType: 'Caminhão Toco/3/4',
    driverName: '',
    companyName: 'COPASA',
    destination: '',
    cargoDescription: '',
    entryTime: localIso(2026, 12, 10, 10, 54),
    status: 'active',
    dailyRate: 10,
    notes: 'Km Odômetro 16872 KM'
  },
  {
    spotNumber: 13,
    plate: 'UAI2A54',
    model: 'IVECO',
    vehicleType: 'Caminhão Toco/3/4',
    driverName: '',
    companyName: 'COPASA',
    destination: '',
    cargoDescription: '',
    entryTime: localIso(2026, 12, 10, 13, 26),
    status: 'active',
    dailyRate: 10,
    notes: 'Km Odômetro 22283 Km'
  },
  {
    spotNumber: 14,
    plate: 'SJH1A31',
    model: 'IVECO',
    vehicleType: 'Caminhão Toco/3/4',
    driverName: '',
    companyName: 'COPASA',
    destination: '',
    cargoDescription: '',
    entryTime: localIso(2026, 12, 14, 14, 36),
    status: 'active',
    dailyRate: 10,
    notes: 'KM ODÔMETRO 34842 KM'
  },
  {
    spotNumber: 15,
    plate: 'QXO3I90',
    model: 'IVECO',
    vehicleType: 'Caminhão Toco/3/4',
    driverName: '',
    companyName: 'COPASA',
    destination: '',
    cargoDescription: '',
    entryTime: localIso(2026, 12, 15, 11, 21),
    status: 'active',
    dailyRate: 10,
    notes: 'KM ODÔMETRO KM 43,745 km'
  },
  {
    spotNumber: 16,
    plate: 'RUL1F49',
    model: 'DUSTER INTP',
    vehicleType: 'Veículo de Passeio',
    driverName: '',
    companyName: 'CS BRASIL',
    destination: '',
    cargoDescription: '',
    entryTime: localIso(2026, 12, 22, 10, 32),
    status: 'active',
    dailyRate: 2,
    notes: 'KM ODOMETRO 95902Km'
  },
  {
    spotNumber: 17,
    plate: 'SYC4H84',
    model: 'DUSTER INTP',
    vehicleType: 'Veículo de Passeio',
    driverName: '',
    companyName: 'CS BRASIL',
    destination: '',
    cargoDescription: '',
    entryTime: localIso(2026, 12, 22, 10, 32),
    status: 'active',
    dailyRate: 2,
    notes: 'KM ODOMETRO 49857Km'
  },
  {
    spotNumber: 18,
    plate: 'SYC4H95',
    model: 'DUSTER INTP',
    vehicleType: 'Veículo de Passeio',
    driverName: '',
    companyName: 'CS BRASIL',
    destination: '',
    cargoDescription: '',
    entryTime: localIso(2026, 12, 22, 10, 32),
    status: 'active',
    dailyRate: 2,
    notes: 'KM ODOMETRO 73511Km'
  },
  {
    spotNumber: 19,
    plate: 'SYC4I75',
    model: 'DUSTER INTP',
    vehicleType: 'Veículo de Passeio',
    driverName: '',
    companyName: 'CS BRASIL',
    destination: '',
    cargoDescription: '',
    entryTime: localIso(2026, 12, 22, 10, 32),
    status: 'active',
    dailyRate: 2,
    notes: 'KM ODOMETRO 80948Km'
  },
  {
    spotNumber: 20,
    plate: 'SYC5A11',
    model: 'DUSTER INTP',
    vehicleType: 'Veículo de Passeio',
    driverName: '',
    companyName: 'CS BRASIL',
    destination: '',
    cargoDescription: '',
    entryTime: localIso(2026, 12, 22, 10, 32),
    status: 'active',
    dailyRate: 2,
    notes: 'KM ODOMETRO 64741Km'
  },
  {
    spotNumber: 21,
    plate: 'SYC5A61',
    model: 'DUSTER INTP',
    vehicleType: 'Veículo de Passeio',
    driverName: '',
    companyName: 'CS BRASIL',
    destination: '',
    cargoDescription: '',
    entryTime: localIso(2026, 12, 22, 10, 32),
    status: 'active',
    dailyRate: 2,
    notes: 'KM ODOMETRO 79897Km'
  },
  {
    spotNumber: 22,
    plate: 'SYC5A74',
    model: 'DUSTER INTP',
    vehicleType: 'Veículo de Passeio',
    driverName: '',
    companyName: 'CS BRASIL',
    destination: '',
    cargoDescription: '',
    entryTime: localIso(2026, 12, 22, 10, 32),
    status: 'active',
    dailyRate: 2,
    notes: 'KM ODOMETRO 92062Km'
  },
  {
    spotNumber: 23,
    plate: 'SYC5A81',
    model: 'DUSTER INTP',
    vehicleType: 'Veículo de Passeio',
    driverName: '',
    companyName: 'CS BRASIL',
    destination: '',
    cargoDescription: '',
    entryTime: localIso(2026, 12, 22, 10, 32),
    status: 'active',
    dailyRate: 2,
    notes: 'KM ODOMETRO 74579Km'
  },
  {
    spotNumber: 24,
    plate: 'SYC5A86',
    model: 'DUSTER INTP',
    vehicleType: 'Veículo de Passeio',
    driverName: '',
    companyName: 'CS BRASIL',
    destination: '',
    cargoDescription: '',
    entryTime: localIso(2026, 12, 22, 10, 32),
    status: 'active',
    dailyRate: 2,
    notes: 'KM ODOMETRO 89916Km'
  },
  {
    spotNumber: 25,
    plate: 'SYC5E47',
    model: 'DUSTER INTP',
    vehicleType: 'Veículo de Passeio',
    driverName: '',
    companyName: 'CS BRASIL',
    destination: '',
    cargoDescription: '',
    entryTime: localIso(2026, 12, 22, 10, 32),
    status: 'active',
    dailyRate: 2,
    notes: 'KM ODOMETRO 52025Km'
  },
  {
    spotNumber: 26,
    plate: 'SYC5E92',
    model: 'DUSTER INTP',
    vehicleType: 'Veículo de Passeio',
    driverName: '',
    companyName: 'CS BRASIL',
    destination: '',
    cargoDescription: '',
    entryTime: localIso(2026, 12, 22, 10, 32),
    status: 'active',
    dailyRate: 2,
    notes: 'KM ODOMETRO 65188Km'
  },
  {
    spotNumber: 27,
    plate: 'SYC4H29',
    model: 'DUSTER INTP',
    vehicleType: 'Veículo de Passeio',
    driverName: '',
    companyName: 'CS BRASIL',
    destination: '',
    cargoDescription: '',
    entryTime: localIso(2026, 12, 23, 10, 6),
    status: 'active',
    dailyRate: 2,
    notes: 'KM ODOMETRO 50626Km'
  },
  {
    spotNumber: 28,
    plate: 'SYC4J05',
    model: 'DUSTER INTP',
    vehicleType: 'Veículo de Passeio',
    driverName: '',
    companyName: 'CS BRASIL',
    destination: '',
    cargoDescription: '',
    entryTime: localIso(2026, 12, 23, 10, 6),
    status: 'active',
    dailyRate: 2,
    notes: 'KM ODOMETRO 106339Km'
  },
  {
    spotNumber: 29,
    plate: 'SYC4J55',
    model: 'DUSTER INTP',
    vehicleType: 'Veículo de Passeio',
    driverName: '',
    companyName: 'CS BRASIL',
    destination: '',
    cargoDescription: '',
    entryTime: localIso(2026, 12, 23, 10, 6),
    status: 'active',
    dailyRate: 2,
    notes: 'KM ODOMETRO 93651Km'
  },
  {
    spotNumber: 30,
    plate: 'SYC4J71',
    model: 'DUSTER INTP',
    vehicleType: 'Veículo de Passeio',
    driverName: '',
    companyName: 'CS BRASIL',
    destination: '',
    cargoDescription: '',
    entryTime: localIso(2026, 12, 23, 10, 6),
    status: 'active',
    dailyRate: 2,
    notes: 'KM ODOMETRO 0Km'
  },
  {
    spotNumber: 31,
    plate: 'SYC5D03',
    model: 'DUSTER INTP',
    vehicleType: 'Veículo de Passeio',
    driverName: '',
    companyName: 'CS BRASIL',
    destination: '',
    cargoDescription: '',
    entryTime: localIso(2026, 12, 23, 10, 6),
    status: 'active',
    dailyRate: 2,
    notes: 'KM ODOMETRO 66916Km'
  },
  {
    spotNumber: 32,
    plate: 'SYC5D68',
    model: 'DUSTER INTP',
    vehicleType: 'Veículo de Passeio',
    driverName: '',
    companyName: 'CS BRASIL',
    destination: '',
    cargoDescription: '',
    entryTime: localIso(2026, 12, 23, 10, 6),
    status: 'active',
    dailyRate: 2,
    notes: 'KM ODOMETRO 94050Km'
  },
  {
    spotNumber: 33,
    plate: 'SYC5E55',
    model: 'DUSTER INTP',
    vehicleType: 'Veículo de Passeio',
    driverName: '',
    companyName: 'CS BRASIL',
    destination: '',
    cargoDescription: '',
    entryTime: localIso(2026, 12, 23, 10, 6),
    status: 'active',
    dailyRate: 2,
    notes: 'KM ODOMETRO 102809Km'
  },
  {
    spotNumber: 34,
    plate: 'SYC5E81',
    model: 'DUSTER INTP',
    vehicleType: 'Veículo de Passeio',
    driverName: '',
    companyName: 'CS BRASIL',
    destination: '',
    cargoDescription: '',
    entryTime: localIso(2026, 12, 23, 10, 6),
    status: 'active',
    dailyRate: 2,
    notes: 'KM ODOMETRO 106496Km'
  }
];

// Historical dated snapshot imported from RELATORIO_PATIO_2026-12-22_1004.pdf (22/12/2026, 10:04 Betim time)
const HIST_2026_12_22_REF = toBrazilIso(2026, 12, 22, 10, 4, 20);
const SAMPLE_HISTORY: VehicleRecord[] = [
  { id: 'hist-20261222-1', spotNumber: 1, plate: 'UAI2A48', model: 'IVECO', vehicleType: 'Caminhão Toco/3/4', driverName: '', companyName: 'COPASA', destination: '', cargoDescription: '', entryTime: localIso(2026, 12, 2, 9, 0), exitTime: HIST_2026_12_22_REF, status: 'exited', dailyRate: 10, totalAmount: 210, notes: 'ODÔMETRO KM 26.994 km | Histórico 22/12/2026 10:04' },
  { id: 'hist-20261222-2', spotNumber: 2, plate: 'UAI2G24', model: 'IVECO', vehicleType: 'Caminhão Toco/3/4', driverName: '', companyName: 'COPASA', destination: '', cargoDescription: '', entryTime: localIso(2026, 12, 2, 9, 0), exitTime: HIST_2026_12_22_REF, status: 'exited', dailyRate: 10, totalAmount: 210, notes: 'ODÔMETRO KM 15.887 km | Histórico 22/12/2026 10:04' },
  { id: 'hist-20261222-3', spotNumber: 3, plate: 'QXO3I75', model: 'IVECO', vehicleType: 'Caminhão Toco/3/4', driverName: '', companyName: 'COPASA', destination: '', cargoDescription: '', entryTime: localIso(2026, 12, 2, 9, 0), exitTime: HIST_2026_12_22_REF, status: 'exited', dailyRate: 10, totalAmount: 210, notes: 'KM ODÔMETRO 13.177 km | Histórico 22/12/2026 10:04' },
  { id: 'hist-20261222-4', spotNumber: 4, plate: 'SJH1A44', model: 'IVECO', vehicleType: 'Caminhão Toco/3/4', driverName: '', companyName: 'COPASA', destination: '', cargoDescription: '', entryTime: localIso(2026, 12, 2, 9, 0), exitTime: HIST_2026_12_22_REF, status: 'exited', dailyRate: 10, totalAmount: 210, notes: 'ODÔMETRO KM 24.403 km | Histórico 22/12/2026 10:04' },
  { id: 'hist-20261222-5', spotNumber: 5, plate: 'UAI2G18', model: 'IVECO', vehicleType: 'Caminhão Toco/3/4', driverName: '', companyName: 'COPASA', destination: '', cargoDescription: '', entryTime: localIso(2026, 12, 2, 9, 0), exitTime: HIST_2026_12_22_REF, status: 'exited', dailyRate: 10, totalAmount: 210, notes: 'ODÔMETRO KM 25.779 km | Histórico 22/12/2026 10:04' },
  { id: 'hist-20261222-6', spotNumber: 6, plate: 'UAI2A39', model: 'IVECO', vehicleType: 'Caminhão Toco/3/4', driverName: '', companyName: 'COPASA', destination: '', cargoDescription: '', entryTime: localIso(2026, 12, 2, 9, 0), exitTime: HIST_2026_12_22_REF, status: 'exited', dailyRate: 10, totalAmount: 210, notes: 'KM ODÔMETRO 10.014 km | Histórico 22/12/2026 10:04' },
  { id: 'hist-20261222-7', spotNumber: 7, plate: 'UAI2A26', model: 'IVECO', vehicleType: 'Caminhão Toco/3/4', driverName: '', companyName: 'COPASA', destination: '', cargoDescription: '', entryTime: localIso(2026, 12, 3, 10, 16), exitTime: HIST_2026_12_22_REF, status: 'exited', dailyRate: 10, totalAmount: 190, notes: 'KM ODÔMETRO 62.753 km | Histórico 22/12/2026 10:04' },
  { id: 'hist-20261222-8', spotNumber: 8, plate: 'UAI2G10', model: 'IVECO', vehicleType: 'Caminhão Toco/3/4', driverName: '', companyName: 'COPASA', destination: '', cargoDescription: '', entryTime: localIso(2026, 12, 3, 10, 16), exitTime: HIST_2026_12_22_REF, status: 'exited', dailyRate: 10, totalAmount: 190, notes: 'ODÔMETRO KM 22.784 km | Histórico 22/12/2026 10:04' },
  { id: 'hist-20261222-9', spotNumber: 9, plate: 'UAI2G26', model: 'IVECO', vehicleType: 'Caminhão Toco/3/4', driverName: '', companyName: 'COPASA', destination: '', cargoDescription: '', entryTime: localIso(2026, 12, 4, 11, 30), exitTime: HIST_2026_12_22_REF, status: 'exited', dailyRate: 10, totalAmount: 180, notes: 'ODÔMETRO KM 14.286 km | Histórico 22/12/2026 10:04' },
  { id: 'hist-20261222-10', spotNumber: 10, plate: 'UAI2G19', model: 'IVECO', vehicleType: 'Caminhão Toco/3/4', driverName: '', companyName: 'COPASA', destination: '', cargoDescription: '', entryTime: localIso(2026, 12, 9, 15, 15), exitTime: HIST_2026_12_22_REF, status: 'exited', dailyRate: 10, totalAmount: 130, notes: 'ODÔMETRO KM 29,176 km | Histórico 22/12/2026 10:04' },
  { id: 'hist-20261222-11', spotNumber: 11, plate: 'UAI2G09', model: 'IVECO', vehicleType: 'Caminhão Toco/3/4', driverName: '', companyName: 'COPASA', destination: '', cargoDescription: '', entryTime: localIso(2026, 12, 9, 15, 15), exitTime: HIST_2026_12_22_REF, status: 'exited', dailyRate: 10, totalAmount: 130, notes: 'ODÔMETRO KM 36592 KM | Histórico 22/12/2026 10:04' },
  { id: 'hist-20261222-12', spotNumber: 12, plate: 'UAI1I37', model: 'IVECO', vehicleType: 'Caminhão Toco/3/4', driverName: '', companyName: 'COPASA', destination: '', cargoDescription: '', entryTime: localIso(2026, 12, 10, 10, 54), exitTime: HIST_2026_12_22_REF, status: 'exited', dailyRate: 10, totalAmount: 120, notes: 'Km Odômetro 16872 KM | Histórico 22/12/2026 10:04' },
  { id: 'hist-20261222-13', spotNumber: 13, plate: 'UAI2A54', model: 'IVECO', vehicleType: 'Caminhão Toco/3/4', driverName: '', companyName: 'COPASA', destination: '', cargoDescription: '', entryTime: localIso(2026, 12, 10, 13, 26), exitTime: HIST_2026_12_22_REF, status: 'exited', dailyRate: 10, totalAmount: 120, notes: 'Km Odômetro 22283 Km | Histórico 22/12/2026 10:04' },
  { id: 'hist-20261222-14', spotNumber: 14, plate: 'SJH1A31', model: 'IVECO', vehicleType: 'Caminhão Toco/3/4', driverName: '', companyName: 'COPASA', destination: '', cargoDescription: '', entryTime: localIso(2026, 12, 14, 14, 36), exitTime: HIST_2026_12_22_REF, status: 'exited', dailyRate: 10, totalAmount: 80, notes: 'KM ODÔMETRO 34842 KM | Histórico 22/12/2026 10:04' },
  { id: 'hist-20261222-15', spotNumber: 15, plate: 'QXO3I90', model: 'IVECO', vehicleType: 'Caminhão Toco/3/4', driverName: '', companyName: 'COPASA', destination: '', cargoDescription: '', entryTime: localIso(2026, 12, 15, 11, 21), exitTime: HIST_2026_12_22_REF, status: 'exited', dailyRate: 10, totalAmount: 70, notes: 'KM ODÔMETRO KM 43,745 km | Histórico 22/12/2026 10:04' }
];

export function generateInitialSpots(capacity: number = DEFAULT_YARD_CAPACITY): YardSpot[] {
  const safeCapacity = clampYardCapacity(capacity);
  const spots: YardSpot[] = [];

  for (let i = 1; i <= safeCapacity; i++) {
    const sample = SAMPLE_VEHICLES.find(v => v.spotNumber === i);
    if (sample) {
      const record: VehicleRecord = {
        id: `veh-initial-${i}-${Date.now()}`,
        spotNumber: i,
        plate: sample.plate || 'AAA-0000',
        model: sample.model || 'Caminhão Padrão',
        vehicleType: sample.vehicleType || 'Caminhão Trator (Cavalo)',
        driverName: sample.driverName ?? '',
        companyName: sample.companyName ?? '',
        destination: sample.destination ?? '',
        cargoDescription: sample.cargoDescription ?? '',
        entryTime: sample.entryTime || new Date().toISOString(),
        status: 'active',
        dailyRate: sample.dailyRate ?? DEFAULT_DAILY_RATE,
        notes: sample.notes ?? ''
      };

      spots.push({
        spotNumber: i,
        status: 'occupied',
        currentVehicle: record
      });
    } else {
      spots.push({
        spotNumber: i,
        status: 'free'
      });
    }
  }

  return spots;
}

export function loadYardSpots(configuredCapacity?: number): YardSpot[] {
  const capacity = clampYardCapacity(configuredCapacity ?? loadYardCapacity());
  try {
    const data = localStorage.getItem(STORAGE_SPOTS_KEY);
    if (!data) {
      const initial = generateInitialSpots(capacity);
      saveYardSpots(initial);
      return initial;
    }
    const parsed = JSON.parse(data);
    if (!Array.isArray(parsed)) {
      const initial = generateInitialSpots(capacity);
      saveYardSpots(initial);
      return initial;
    }

    // Ensure active vehicles have valid dailyRate >= MIN_DAILY_RATE
    parsed.forEach((spot: YardSpot) => {
      if (
        spot?.currentVehicle &&
        (typeof spot.currentVehicle.dailyRate !== 'number' ||
          isNaN(spot.currentVehicle.dailyRate) ||
          spot.currentVehicle.dailyRate < MIN_DAILY_RATE)
      ) {
        spot.currentVehicle.dailyRate = DEFAULT_DAILY_RATE;
      }
    });

    // Respect stored capacity if explicitly configured, otherwise keep existing array length up to MAX
    const targetLength = configuredCapacity !== undefined ? capacity : Math.max(capacity, getHighestOccupiedSpot(parsed as YardSpot[]));
    const byNumber = new Map<number, YardSpot>();
    (parsed as YardSpot[]).forEach(s => {
      if (s && Number.isInteger(s.spotNumber) && s.spotNumber >= 1 && s.spotNumber <= MAX_YARD_CAPACITY) {
        byNumber.set(s.spotNumber, s);
      }
    });

    if (parsed.length !== targetLength) {
      const normalizedSpots: YardSpot[] = Array.from({ length: targetLength }, (_, idx) => {
        const num = idx + 1;
        return byNumber.get(num) || { spotNumber: num, status: 'free' };
      });
      if (targetLength !== capacity) {
        saveYardCapacity(targetLength);
      }
      saveYardSpots(normalizedSpots);
      return normalizedSpots;
    }
    return parsed as YardSpot[];
  } catch (error) {
    console.error('Error loading spots from localStorage:', error);
    return generateInitialSpots(capacity);
  }
}

export function saveYardSpots(spots: YardSpot[]): void {
  try {
    localStorage.setItem(STORAGE_SPOTS_KEY, JSON.stringify(spots));
    localStorage.setItem(STORAGE_LAST_SAVED_KEY, new Date().toISOString());
  } catch (error) {
    console.error('Error saving spots to localStorage:', error);
  }
}

export function loadYardHistory(): VehicleRecord[] {
  try {
    const data = localStorage.getItem(STORAGE_HISTORY_KEY);
    if (!data) {
      saveYardHistory(SAMPLE_HISTORY);
      return SAMPLE_HISTORY;
    }
    const historyParsed = JSON.parse(data);
    if (Array.isArray(historyParsed)) {
      historyParsed.forEach((rec: VehicleRecord) => {
        if (typeof rec.dailyRate !== 'number' || isNaN(rec.dailyRate) || rec.dailyRate < MIN_DAILY_RATE) {
          rec.dailyRate = DEFAULT_DAILY_RATE;
        }
        if (typeof rec.totalAmount !== 'number' || isNaN(rec.totalAmount) || rec.totalAmount < 0) {
          rec.totalAmount = DEFAULT_DAILY_RATE;
        }
      });
      return historyParsed;
    }
    return SAMPLE_HISTORY;
  } catch (error) {
    console.error('Error loading history from localStorage:', error);
    return SAMPLE_HISTORY;
  }
}

export function saveYardHistory(history: VehicleRecord[]): void {
  try {
    localStorage.setItem(STORAGE_HISTORY_KEY, JSON.stringify(history));
    localStorage.setItem(STORAGE_LAST_SAVED_KEY, new Date().toISOString());
  } catch (error) {
    console.error('Error saving history to localStorage:', error);
  }
}

export function getFormattedLastSaved(): string {
  try {
    const dateStr = localStorage.getItem(STORAGE_LAST_SAVED_KEY);
    if (!dateStr) return 'Agora';
    const date = new Date(dateStr);
    return date.toLocaleTimeString('pt-BR', {
      timeZone: YARD_TIME_ZONE,
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit'
    });
  } catch {
    return 'Agora';
  }
}

export function resetToSampleData(capacity?: number): { spots: YardSpot[]; history: VehicleRecord[] } {
  const safeCapacity = clampYardCapacity(capacity ?? loadYardCapacity());
  const spots = generateInitialSpots(safeCapacity);
  saveYardSpots(spots);
  saveYardHistory(SAMPLE_HISTORY);
  return { spots, history: SAMPLE_HISTORY };
}

export function clearAllYardData(capacity?: number): { spots: YardSpot[]; history: VehicleRecord[] } {
  const safeCapacity = clampYardCapacity(capacity ?? loadYardCapacity());
  const emptySpots: YardSpot[] = Array.from({ length: safeCapacity }, (_, index) => ({
    spotNumber: index + 1,
    status: 'free'
  }));
  saveYardSpots(emptySpots);
  saveYardHistory([]);
  return { spots: emptySpots, history: [] };
}
