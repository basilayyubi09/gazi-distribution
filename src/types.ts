export type UserRole = 'super_admin' | 'admin' | 'telecaller';

export type ZoneStatus = 'green' | 'orange' | 'red' | 'expired' | 'available' | 'plain';

export type MapLevel = 'india' | 'state' | 'district' | 'zone' | 'city' | 'pincode';

export type MapTheme = 'plain' | 'satellite' | 'terrain';

export interface UserAccount {
  id: string;
  name: string;
  username: string;
  password?: string;
  role: UserRole;
  phone: string;
  active: boolean;
}

export interface ApprovedDevice {
  deviceId: string;
  userId: string;
  userName: string;
  role: UserRole;
  deviceLabel: string;
  status: 'approved' | 'pending' | 'revoked';
  requestedAt: string;
  approvedAt?: string;
}

export interface PincodeGeo {
  code: string;
  lat: number;
  lng: number;
  villages: string[];
  villageCount?: number;
}

export interface CityGeo {
  id: string;
  name: string;
  areaKm2: number;
  population: number;
  census2011Population?: number;
  sdtcode11?: string;
  subdtLgd?: number;
  lat: number;
  lng: number;
  pincodes: PincodeGeo[];
}

export interface DistributorInfo {
  id: string;
  firmName: string;
  ownerName: string;
  phone?: string;
  panNumber?: string;
  city: string;
  gstNumber?: string;
}

export type OrderDispatchStatus = 'confirmed' | 'dispatched' | 'delivered' | 'cancelled';

export interface OrderRecord {
  id: string;
  zoneId: string;
  zoneName?: string;
  districtId?: string;
  districtName?: string;
  stateId?: string;
  stateName?: string;
  distributorName: string;
  ownerName?: string;
  panNumber?: string;
  gstNumber?: string;
  packets: number;
  validityDays: number;
  startDate: string; // YYYY-MM-DD
  endDate: string;   // YYYY-MM-DD
  managedBy: string;
  createdAt: string;
  orderType?: 'new' | 'renewal';
  status?: OrderDispatchStatus;
  dispatchRef?: string;
  notes?: string;
}

export interface DistributorHistoryEntry {
  id: string;
  zoneId: string;
  distributorName: string;
  phone?: string;
  panNumber?: string;
  startDate: string;
  endDate: string;
  totalPackets: number;
  outcome: 'active' | 'renewed' | 'lapsed' | 'removed';
  note: string;
}

export interface ZoneRecord {
  id: string; // Unique Zone Number e.g. KA-MYS-Z01
  stateId: string;
  stateName: string;
  districtId: string;
  districtName: string;
  name: string;
  areaKm2: number;
  population: number;
  targetPackets: number;
  defaultValidityDays: number;
  alertDaysThreshold: number; // default 15
  managedBy: string; // Telecaller name
  cityIds: string[];
  cities: CityGeo[];
  polygon?: [number, number][]; // [lng, lat][] for 3D extrusion
  center: [number, number];     // [lng, lat]
  distributor: DistributorInfo | null;
  activeOrder: OrderRecord | null;
  history: DistributorHistoryEntry[];
}

export interface DistrictRecord {
  id: string;
  stateId: string;
  stateName: string;
  name: string;
  areaKm2: number;
  population: number;
  census2011Population?: number;
  citiesCount: number;
  pincodesCount: number;
  villagesCount: number;
  center: [number, number]; // [lng, lat]
  bbox?: [number, number, number, number];
  managedBy: string; // Telecaller assigned to this district
  cities: CityGeo[];
  /** Pincodes and neighbourhoods of the big Talukas, by Taluka id. Zones are joined from these, never cut */
  areas?: Record<string, CityGeo[]>;
  /** Which Talukas and areas touch each other: every pair once, ids without the district's own id in front */
  near?: Record<string, string[]>;
  /** Districts whose zones hold some or all of this district's Talukas */
  sharedWith?: string[];
}

export interface StateRecord {
  id: string;
  name: string;
  type: 'State' | 'UT';
  areaKm2: number;
  population: number;
  census2011Population?: number;
  districtsCount: number;
  center: [number, number]; // [lng, lat]
  zoom: number;
}

export interface ZoneComputed {
  zone: ZoneRecord;
  status: ZoneStatus;
  daysLeft: number;
  totalDays: number;
  elapsedPct: number;
  remainingPct: number;
  populationSharePct: number;
}

export interface DistrictAssignment {
  districtId: string;
  districtName: string;
  stateId: string;
  telecallerId: string;
  telecallerName: string;
  assignedAt: string;
}

export interface SearchHit {
  type: 'state' | 'district' | 'zone' | 'city' | 'pincode';
  title: string;
  subtitle: string;
  stateId: string;
  districtId?: string;
  zoneId?: string;
  cityId?: string;
  pincode?: string;
  status?: ZoneStatus;
  center: [number, number];
}
