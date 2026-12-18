import type {
  ApprovedDevice,
  DistrictAssignment,
  UserAccount,
  ZoneRecord,
} from '../types';
import { getOrCreateDeviceId, detectDeviceLabel, todayISO } from '../utils/zoneLogic';

const today = todayISO();

export const SEED_USERS: UserAccount[] = [
  { id: 'USR-001', name: 'Osama', username: 'Osama', password: 'Osama@123', role: 'super_admin', phone: '', active: true },
  { id: 'USR-002', name: 'Admin 1', username: 'admin1', password: 'Admin1@123', role: 'admin', phone: '', active: true },
  { id: 'USR-003', name: 'Admin 2', username: 'admin2', password: 'Admin2@123', role: 'admin', phone: '', active: true },
  { id: 'USR-004', name: 'Admin 3', username: 'admin3', password: 'Admin3@123', role: 'admin', phone: '', active: true },
  { id: 'USR-005', name: 'Zareena', username: 'zareena', password: 'Zareena@123', role: 'telecaller', phone: '', active: true },
  { id: 'USR-006', name: 'Tooba', username: 'tooba', password: 'Tooba@123', role: 'telecaller', phone: '', active: true },
  { id: 'USR-007', name: 'Musfera', username: 'musfera', password: 'Musfera@123', role: 'telecaller', phone: '', active: true },
  { id: 'USR-008', name: 'Iram', username: 'iram', password: 'Iram@123', role: 'telecaller', phone: '', active: true },
  { id: 'USR-009', name: 'Swaleha', username: 'swaleha', password: 'Swaleha@123', role: 'telecaller', phone: '', active: true },
  { id: 'USR-010', name: 'Aarfa', username: 'aarfa', password: 'Aarfa@123', role: 'telecaller', phone: '', active: true },
  { id: 'USR-011', name: 'Faiza', username: 'faiza', password: 'Faiza@123', role: 'telecaller', phone: '', active: true },
  { id: 'USR-012', name: 'Fauziya', username: 'fauziya', password: 'Fauziya@123', role: 'telecaller', phone: '', active: true },
  { id: 'USR-013', name: 'Aaisha', username: 'aaisha', password: 'Aaisha@123', role: 'telecaller', phone: '', active: true },
  { id: 'USR-014', name: 'Saniya', username: 'saniya', password: 'Saniya@123', role: 'telecaller', phone: '', active: true },
  { id: 'USR-015', name: 'Misbah', username: 'misbah', password: 'Misbah@123', role: 'telecaller', phone: '', active: true },
  { id: 'USR-016', name: 'Aaisha 2', username: 'aaisha2', password: 'Aaisha2@123', role: 'telecaller', phone: '', active: true },
  { id: 'USR-017', name: 'Fatma', username: 'fatma', password: 'Fatma@123', role: 'telecaller', phone: '', active: true },
  { id: 'USR-018', name: 'Aabit', username: 'aabit', password: 'Aabit@123', role: 'telecaller', phone: '', active: true },
  { id: 'USR-019', name: 'Saim', username: 'saim', password: 'Saim@123', role: 'telecaller', phone: '', active: true },
  { id: 'USR-020', name: 'Aadil', username: 'aadil', password: 'Aadil@123', role: 'telecaller', phone: '', active: true },
];

export function getSeedDevices(): ApprovedDevice[] {
  const currentDevice = getOrCreateDeviceId();
  return [
    {
      deviceId: currentDevice,
      userId: 'USR-001',
      userName: 'Osama',
      role: 'super_admin',
      deviceLabel: detectDeviceLabel(),
      status: 'approved',
      requestedAt: today,
      approvedAt: today,
    },
  ];
}

export const SEED_ASSIGNMENTS: DistrictAssignment[] = [];

export const SEED_ZONES: ZoneRecord[] = [];
