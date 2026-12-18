export type TxKind = 'expense' | 'income';

export interface Tx {
  id: number;
  amount: number;
  kind: TxKind;
  categoryId: number | null;
  merchant: string;
  note: string;
  date: string;
  source: string;
  rawJson: string;
  createdAt: number;
  updatedAt: number;
  categoryName: string;
  categoryIcon: string;
  categoryColor: string;
  status: 'approved' | 'pending';
  confidence: number;
}

export interface Category {
  id: number;
  name: string;
  icon: string;
  color: string;
}

export interface Draft {
  kind: TxKind;
  amount: number;
  merchant: string;
  category: string;
  date: string;
  note: string;
  confidence?: number;
}

export interface ModelInfo {
  id: string;
  name: string;
  description: string;
  fileName: string;
  url: string;
  sizeBytes: number;
  sha256: string;
  downloaded: boolean;
  fileSize: number;
  loaded?: boolean;
}

export type TxInput = {
  amount: number;
  kind: TxKind;
  categoryName: string;
  categoryId?: number | null;
  merchant: string;
  note: string;
  date: string;
  source?: string;
  rawJson?: string;
};
