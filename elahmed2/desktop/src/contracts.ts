export type Piasters = number

export type PurchaseRequest = {
  kind: 'purchase'
  op_id: string
  supplier: string
  sku: string
  imeis: string[]
  unit_cost: Piasters
}

export type SaleRequest = {
  kind: 'sale'
  op_id: string
  imei: string
  customer: string | null
  price: Piasters
  paid_now: Piasters
}

export type CollectRequest = {
  kind: 'collect'
  op_id: string
  sale_id: string
  amount: Piasters
}

export type Request = PurchaseRequest | SaleRequest | CollectRequest

export type Receipt = {
  op_id: string
  kind: Request['kind']
}

export type Snapshot = {
  cash: Piasters
  receivable: Piasters
  payable: Piasters
  available: number
  sold: number
  purchases: number
  sales: number
  payments: number
  cogs: Piasters
}

export type CustomerBalance = Piasters

export type View = 'overview' | 'purchase' | 'sale' | 'collect' | 'customers'

export type StorageStatus = {
  mode: 'test' | 'development' | 'production' | string
  ready: boolean
  code?: string
  message?: string
  initialized?: boolean
  busy?: boolean
}

export type BackupInfo = {
  id: string
  [key: string]: unknown
}
