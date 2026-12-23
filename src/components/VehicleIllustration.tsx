import React from 'react';
import { VehicleType } from '../types';
import semiTruckImg from '../assets/images/white_semi_truck_side_1798032186762.jpg';
import tractorCabImg from '../assets/images/realistic_tractor_cab_1798032813093.jpg';
import boxTruckImg from '../assets/images/realistic_box_truck_1798032813579.jpg';
import cargoVanImg from '../assets/images/realistic_cargo_van_1798032813726.jpg';
import sedanCarImg from '../assets/images/realistic_sedan_car_1798032814252.jpg';

interface VehicleIllustrationProps {
  type?: VehicleType;
  className?: string;
}

function resolveVehicleAsset(type?: VehicleType): { src: string; alt: string; flip?: boolean } {
  switch (type) {
    case 'Carreta Semirreboque':
      return { src: semiTruckImg, alt: 'Carreta Semirreboque' };
    case 'Caminhão Truck':
    case 'Caminhão Toco/3/4':
      return { src: boxTruckImg, alt: type, flip: true };
    case 'Van / Utilitário':
      return { src: cargoVanImg, alt: 'Van / Utilitário' };
    case 'Veículo de Passeio':
      return { src: sedanCarImg, alt: 'Veículo de Passeio' };
    case 'Caminhão Trator (Cavalo)':
    default:
      return { src: tractorCabImg, alt: 'Caminhão Trator (Cavalo)' };
  }
}

export const VehicleIllustration: React.FC<VehicleIllustrationProps> = ({
  type,
  className = 'w-20 h-11'
}) => {
  const { src, alt, flip } = resolveVehicleAsset(type);

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      className={`object-contain mix-blend-truck select-none pointer-events-none ${
        flip ? '-scale-x-100' : ''
      } ${className}`}
    />
  );
};
