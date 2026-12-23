export type SpotStatus = 'free' | 'occupied' | 'reserved';

export type VehicleType = 
  | 'Caminhão Trator (Cavalo)'
  | 'Carreta Semirreboque'
  | 'Caminhão Toco/3/4'
  | 'Caminhão Truck'
  | 'Van / Utilitário'
  | 'Veículo de Passeio'
  | 'Outro';

export interface PdfAttachment {
  id: string;
  name: string;
  size: number;
  uploadedAt: string; // ISO string
  vehicleId?: string;
  spotNumber?: number;
  plate?: string;
  category?: 'yard_report' | 'vehicle_entry' | 'vehicle_exit' | 'general';
}

export interface VehicleRecord {
  id: string;
  spotNumber: number; // 1 to 1000
  plate: string; // e.g. ABC1D23 or ABC-1234
  model: string; // e.g. Volvo FH 540
  vehicleType?: VehicleType;
  driverName?: string;
  driverDocument?: string;
  companyName?: string; // e.g. Cliente / Transportadora parceira
  destination?: string;
  cargoDescription?: string;
  entryTime: string; // ISO string
  exitTime?: string; // ISO string if exited
  status: 'active' | 'exited';
  notes?: string;
  dailyRate?: number; // valor da diária em R$ (ex: 50.00)
  totalAmount?: number; // valor total calculado/cobrado em R$
  attachments?: PdfAttachment[];
}

export interface VehiclePricingSummary {
  dailyRate: number;
  durationText: string;
  billedDays: number;
  totalAccrued: number;
  weeklyRate: number;
  monthlyRate: number;
}

export interface YardSpot {
  spotNumber: number; // 1 to 1000
  status: SpotStatus;
  currentVehicle?: VehicleRecord;
  reservedFor?: string;
}

export interface YardStatsData {
  totalSpots: number; // 1000
  occupiedSpots: number;
  freeSpots: number;
  reservedSpots: number;
  occupancyRate: number; // percentage
  todayEntries: number;
  todayExits: number;
}

export interface PDFExportOptions {
  companyName: string;
  reportTitle: string;
  reportScope: 'current_yard' | 'history' | 'all';
  startDate?: string;
  endDate?: string;
  includeSignature: boolean;
  includeFinancials?: boolean;
  notes?: string;
}
