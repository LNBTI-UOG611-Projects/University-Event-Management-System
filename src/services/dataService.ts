import { subscribe, emitChange, invalidateCache, uploadAsset } from './core';
import { eventsService } from './eventsService';
import { governanceService } from './governanceService';
import { clubsService } from './clubsService';
import { financeService } from './financeService';
import { adminService } from './adminService';

export type { DataTopic } from './core';

export const dataService = {
  subscribe,
  emitChange,
  invalidateCache,
  uploadAsset,
  ...eventsService,
  ...governanceService,
  ...clubsService,
  ...financeService,
  ...adminService,
};

export default dataService;
