export interface MakeCatalogEntry {
  make: string;
  manId: number;
  models: string[];
}

export const MYAUTO_MAKES_CATALOG: MakeCatalogEntry[] = [
  {
    make: 'Toyota',
    manId: 41,
    models: [
      'Camry',
      'Corolla',
      'Prius',
      'Prius Prime',
      'Prius C',
      'RAV4',
      'C-HR',
      'Highlander',
      'Avalon',
      'Venza',
      'Land Cruiser',
      'Land Cruiser Prado',
      '4Runner',
      'Yaris',
      'Sienna',
      'Tacoma',
      'Aqua',
    ],
  },
  {
    make: 'Honda',
    manId: 16,
    models: ['Accord', 'Civic', 'CR-V', 'Insight', 'Fit', 'HR-V', 'Pilot', 'Odyssey', 'Clarity'],
  },
  {
    make: 'Mercedes-Benz',
    manId: 25,
    models: [
      'C-Class',
      'E-Class',
      'S-Class',
      'CLA',
      'CLS',
      'GLA',
      'GLC',
      'GLE',
      'GLS',
      'ML-Class',
      'A-Class',
      'B-Class',
      'G-Class',
      'Sprinter',
    ],
  },
  {
    make: 'BMW',
    manId: 3,
    models: [
      '3 Series',
      '5 Series',
      '7 Series',
      '4 Series',
      '2 Series',
      'X1',
      'X3',
      'X4',
      'X5',
      'X6',
      'i3',
      'i4',
      'iX',
    ],
  },
  {
    make: 'Lexus',
    manId: 23,
    models: ['CT 200h', 'ES', 'IS', 'GS', 'LS', 'NX', 'RX', 'UX', 'GX', 'LX'],
  },
  {
    make: 'Hyundai',
    manId: 17,
    models: [
      'Elantra',
      'Sonata',
      'Ioniq',
      'Ioniq 5',
      'Tucson',
      'Santa Fe',
      'Kona',
      'Accent',
      'Veloster',
      'Palisade',
    ],
  },
  {
    make: 'Kia',
    manId: 21,
    models: ['Optima', 'K5', 'Forte', 'Niro', 'Sportage', 'Sorento', 'Soul', 'Seltos', 'EV6', 'Rio'],
  },
  {
    make: 'Ford',
    manId: 12,
    models: ['Fusion', 'Focus', 'Escape', 'Explorer', 'Mustang', 'Edge', 'Fiesta', 'F-150', 'C-Max', 'Bronco'],
  },
  {
    make: 'Volkswagen',
    manId: 42,
    models: ['Jetta', 'Passat', 'Golf', 'Tiguan', 'Touareg', 'CC', 'Atlas', 'ID.4', 'Polo', 'Arteon'],
  },
  {
    make: 'Audi',
    manId: 2,
    models: ['A3', 'A4', 'A5', 'A6', 'A7', 'A8', 'Q3', 'Q5', 'Q7', 'Q8', 'e-tron'],
  },
  {
    make: 'Subaru',
    manId: 39,
    models: ['Crosstrek', 'Forester', 'Outback', 'Impreza', 'Legacy', 'WRX', 'XV'],
  },
  {
    make: 'Mazda',
    manId: 24,
    models: ['Mazda3', 'Mazda6', 'CX-3', 'CX-30', 'CX-5', 'CX-9', 'CX-50'],
  },
  {
    make: 'Nissan',
    manId: 29,
    models: ['Altima', 'Sentra', 'Rogue', 'Leaf', 'Juke', 'Qashqai', 'Murano', 'Pathfinder', 'Maxima', 'Note'],
  },
  {
    make: 'Chevrolet',
    manId: 5,
    models: ['Malibu', 'Cruze', 'Volt', 'Bolt EV', 'Equinox', 'Trax', 'Camaro', 'Tahoe', 'Spark'],
  },
  {
    make: 'Mitsubishi',
    manId: 27,
    models: ['Outlander', 'Outlander PHEV', 'ASX', 'Lancer', 'Eclipse Cross', 'Pajero'],
  },
  {
    make: 'Porsche',
    manId: 33,
    models: ['Cayenne', 'Macan', 'Panamera', 'Taycan', '911'],
  },
  {
    make: 'Jeep',
    manId: 20,
    models: ['Wrangler', 'Grand Cherokee', 'Cherokee', 'Compass', 'Renegade'],
  },
  {
    make: 'Volvo',
    manId: 43,
    models: ['XC40', 'XC60', 'XC90', 'S60', 'S90', 'V60'],
  },
  {
    make: 'Land Rover',
    manId: 22,
    models: ['Range Rover', 'Range Rover Sport', 'Range Rover Evoque', 'Range Rover Velar', 'Discovery'],
  },
  {
    make: 'Tesla',
    manId: 109,
    models: ['Model 3', 'Model Y', 'Model S', 'Model X'],
  },
  {
    make: 'BYD',
    manId: 121,
    models: ['Qin Plus', 'Song Plus', 'Han', 'Yuan Plus', 'Dolphin', 'Seal'],
  },
  {
    make: 'Opel',
    manId: 30,
    models: ['Astra', 'Corsa', 'Insignia', 'Mokka', 'Zafira'],
  },
  {
    make: 'Skoda',
    manId: 37,
    models: ['Octavia', 'Superb', 'Kodiaq', 'Karoq', 'Fabia'],
  },
  {
    make: 'Suzuki',
    manId: 40,
    models: ['Vitara', 'Swift', 'SX4', 'Jimny'],
  },
  {
    make: 'Mini',
    manId: 26,
    models: ['Cooper', 'Countryman', 'Clubman'],
  },
  {
    make: 'Infiniti',
    manId: 18,
    models: ['Q50', 'Q60', 'QX50', 'QX60', 'QX80', 'FX35'],
  },
];

export const FUEL_TYPE_OPTIONS: { id: string; label: string }[] = [
  { id: 'ყველა', label: 'ყველა საწვავი' },
  { id: 'Hybrid', label: 'ჰიბრიდი' },
  { id: 'Plug-in Hybrid', label: 'დატენვადი ჰიბრიდი' },
  { id: 'Petrol', label: 'ბენზინი' },
  { id: 'Diesel', label: 'დიზელი' },
  { id: 'Electric', label: 'ელექტრო' },
  { id: 'CNG/LPG', label: 'გაზი / ბენზინი' },
];

export const TRANSMISSION_OPTIONS: { id: string; label: string }[] = [
  { id: 'all', label: 'ყველა კოლოფი' },
  { id: 'ავტომატიკა', label: 'ავტომატიკა' },
  { id: 'ვარიატორი (CVT)', label: 'ვარიატორი (CVT)' },
  { id: 'ტიპტრონიკი', label: 'ტიპტრონიკი' },
  { id: 'მექანიკა', label: 'მექანიკა' },
];
