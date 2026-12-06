export { findDuplicateNames } from './duplicates';
export { summariseInventory, summariseYears } from './inventory';
export { folderYearHint, isLibraryRootName, locateInLibrary, type LibraryLocation } from './library-path';
export type { ScanFailureCode, ScanOutcome, ScanWorkerRequest, ScanWorkerResponse } from './protocol';
export { startScanInWorker, type RunningScan } from './scan-client';
export { scanTakeoutFolder, type ScanOptions } from './scanner';
