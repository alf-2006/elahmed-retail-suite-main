import { invoke } from '@tauri-apps/api/core'
import type { BackupInfo, CustomerBalance, Receipt, Request, Snapshot, StorageStatus } from './contracts'

const BRIDGE_UNAVAILABLE = 'تعذّر الاتصال بتطبيق الأحمد 2.0. افتح التطبيق من سطح المكتب ثم أعد المحاولة.'

type TauriWindow = Window & { __TAURI_INTERNALS__?: unknown }

function isBridgeUnavailable(error: unknown): boolean {
  const message = error instanceof Error ? error.message.toLowerCase() : String(error).toLowerCase()
  return message.includes('__tauri')
    || message.includes('ipc')
    || message.includes('webview')
    || message.includes('not available')
    || message.includes('not a function')
}

function invokeBridge<T>(command: string, args?: Record<string, unknown>): Promise<T> {
  const tauriWindow = typeof window === 'undefined' ? null : window as TauriWindow
  if (typeof invoke !== 'function' || !tauriWindow?.__TAURI_INTERNALS__) {
    return Promise.reject(new Error(BRIDGE_UNAVAILABLE))
  }
  return invoke<T>(command, args).catch((error: unknown) => {
    if (isBridgeUnavailable(error)) throw new Error(BRIDGE_UNAVAILABLE, { cause: error })
    throw error
  })
}

export function execute(request: Request): Promise<Receipt> {
  return invokeBridge<Receipt>('execute', { req: request })
}

export function loadSnapshot(): Promise<Snapshot> {
  return invokeBridge<Snapshot>('snapshot')
}

export function loadCustomerBalance(customer: string): Promise<CustomerBalance> {
  return invokeBridge<CustomerBalance>('customer_balance', { customer })
}

export function loadStorageStatus(): Promise<StorageStatus> {
  return invokeBridge<StorageStatus>('storage_status')
}

export function retryStorage(): Promise<StorageStatus> {
  return invokeBridge<StorageStatus>('storage_retry')
}

export function createBackup(): Promise<BackupInfo> {
  return invokeBridge<BackupInfo>('create_backup')
}

export function listBackups(): Promise<BackupInfo[]> {
  return invokeBridge<BackupInfo[]>('list_backups')
}

export function restoreBackup(id: string): Promise<StorageStatus> {
  return invokeBridge<StorageStatus>('restore_backup', { id })
}
