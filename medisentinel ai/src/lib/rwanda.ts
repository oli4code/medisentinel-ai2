export const RWANDA_CENTER: [number, number] = [-1.9403, 29.8739];
export const RWANDA_BOUNDS: [[number, number], [number, number]] = [
  [-2.86, 28.84],
  [-1.04, 30.92],
];

export const RWANDA_PROVINCES = [
  'Kigali City',
  'Northern Province',
  'Southern Province',
  'Eastern Province',
  'Western Province',
] as const;

export const PROVINCE_DISTRICTS: Record<string, string[]> = {
  'Kigali City': ['Gasabo', 'Kicukiro', 'Nyarugenge'],
  'Northern Province': ['Burera', 'Gakenke', 'Gicumbi', 'Musanze', 'Rulindo'],
  'Southern Province': ['Gisagara', 'Huye', 'Kamonyi', 'Muhanga', 'Nyamagabe', 'Nyanza', 'Nyaruguru', 'Ruhango'],
  'Eastern Province': ['Bugesera', 'Gatsibo', 'Kayonza', 'Kirehe', 'Ngoma', 'Nyagatare', 'Rwamagana'],
  'Western Province': ['Karongi', 'Ngororero', 'Nyabihu', 'Nyamasheke', 'Rubavu', 'Rusizi', 'Rutsiro'],
};

export const ALL_DISTRICTS = Object.values(PROVINCE_DISTRICTS).flat().sort();

export const MEDICINE_CATEGORIES = [
  'Antibiotics',
  'Antimalarials',
  'Analgesics & Antipyretics',
  'Maternal Health',
  'Endocrine & Diabetes',
  'Cardiovascular',
  'Fluid & Electrolytes',
  'HIV / Opportunistic Infections',
  'Vaccines & Biologics',
  'Emergency Care',
] as const;

export function getProvinceForDistrict(district: string): string {
  for (const [province, districts] of Object.entries(PROVINCE_DISTRICTS)) {
    if (districts.includes(district)) return province;
  }
  return 'Kigali City';
}
