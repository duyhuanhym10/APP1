
export interface HistoryItem {
  id: string;
  imageUrl?: string;
  status: 'success' | 'error';
  error?: string;
  originalData?: {
    data: string;
    type: string;
    id: string;
  };
}

export interface OriginalImage {
  id: string;
  data: string;
  type: string;
  url: string;
}

export interface DecorItem {
  id: string;
  data: string; // base64
  type: string; // mimeType
  url: string;  // blob URL for display
}

declare global {
  interface Window {
    aistudio: {
      hasSelectedApiKey: () => Promise<boolean>;
      openSelectKey: () => Promise<void>;
    };
  }
}