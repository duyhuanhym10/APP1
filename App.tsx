import React, { useState, useCallback, useMemo, useRef, useEffect } from 'react';
import { HistoryItem, OriginalImage, DecorItem } from './types';
import { CATEGORIZED_STYLES } from './constants';
import { generateImageWithNewBackground, updateAiApiKey, validateApiKey } from './services/geminiService';
import Spinner from './components/Spinner';
import ImageModal from './components/ImageModal';
import DownloadIcon from './components/icons/DownloadIcon';
import ReuseIcon from './components/icons/ReuseIcon';
import ZoomIcon from './components/icons/ZoomIcon';
import CloseIcon from './components/icons/CloseIcon';
import SparklesIcon from './components/icons/SparklesIcon';
import BookmarkIcon from './components/icons/BookmarkIcon';

const DAILY_LIMIT = 4000;
const STORAGE_KEY_USAGE = 'app_daily_usage_v1';

const EyeDropperIcon: React.FC<{ className?: string, style?: React.CSSProperties }> = ({ className = "w-6 h-6", style }) => (
    <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className={className} style={style}>
      <path strokeLinecap="round" strokeLinejoin="round" d="M9.53 16.122a3 3 0 0 0-2.121 2.121l-.688.192c-.328.092-.688.092-1.017 0l-.688-.192a3 3 0 0 0-2.121-2.121l-.192-.688c-.092-.328-.092-.688 0-1.017l.192-.688a3 3 0 0 0 2.121-2.121l.688-.192c.328.092.688.092 1.017 0l.688.192a3 3 0 0 0 2.121 2.121l.192.688c.092.328.092.688 0 1.017l-.192.688Zm1.188-8.828-4.5-4.5a1.5 1.5 0 0 1 2.121-2.121l4.5 4.5-2.121 2.121Zm-2.121 2.121 4.5 4.5 2.121-2.121-4.5-4.5-2.121 2.121Z" />
    </svg>
);

const fileToDataUri = (file: File): Promise<{ data: string, type: string }> => {
  if (file.type === 'image/avif') {
    return new Promise((resolve, reject) => {
      const canvas = document.createElement('canvas');
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        return reject(new Error("Không thể tạo canvas để chuyển đổi ảnh."));
      }
      const img = new Image();
      img.onload = () => {
        canvas.width = img.naturalWidth;
        canvas.height = img.naturalHeight;
        ctx.drawImage(img, 0, 0);
        const dataUrl = canvas.toDataURL('image/jpeg', 0.9);
        const base64String = dataUrl.split(',')[1];
        resolve({ data: base64String, type: 'image/jpeg' });
        URL.revokeObjectURL(img.src);
      };
      img.onerror = () => {
        URL.revokeObjectURL(img.src);
        reject(new Error(`Không thể tải ảnh AVIF để chuyển đổi: ${file.name}`));
      };
      img.src = URL.createObjectURL(file);
    });
  }

  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (event) => {
      if (event.target?.result) {
        const base64String = (event.target.result as string).split(',')[1];
        resolve({ data: base64String, type: file.type });
      } else {
        reject(new Error(`Không thể đọc tệp hình ảnh: ${file.name}`));
      }
    };
    reader.onerror = () => {
        reject(new Error(`Đã xảy ra lỗi khi đọc tệp: ${file.name}`));
    };
    reader.readAsDataURL(file);
  });
};

const stringToSeed = (str: string): number => {
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    const char = str.charCodeAt(i);
    hash = (hash << 5) - hash + char;
    hash |= 0;
  }
  return Math.abs(hash);
};

const base64ToBlob = (base64: string, type: string): Blob => {
   const byteCharacters = atob(base64);
   const byteNumbers = new Array(byteCharacters.length);
   for (let i = 0; i < byteCharacters.length; i++) {
       byteNumbers[i] = byteCharacters.charCodeAt(i);
   }
   const byteArray = new Uint8Array(byteNumbers);
   return new Blob([byteArray], { type });
};

const UTILITY_STYLES = CATEGORIZED_STYLES.find(c => c.category === "Tiện ích")?.styles || [];
const CUSTOM_COLOR_STYLE_ID = "CUSTOM_SOLID_COLOR";
const CUSTOM_STYLE_ID = "CUSTOM_STYLE";
const STYLE_IMAGE_ID = "STYLE_IMAGE";


const HistoryCard: React.FC<{
  item: HistoryItem;
  onUse: (imageUrl: string) => void;
  onDownload: (imageUrl: string) => void;
  onZoom: (imageUrl: string) => void;
  onRetry?: (item: HistoryItem) => void;
}> = ({ item, onUse, onDownload, onZoom, onRetry }) => {
  if (item.status === 'error') {
    return (
      <div className="relative group/card aspect-square bg-gray-800 rounded-lg overflow-hidden border border-red-900/50 flex flex-col items-center justify-center p-4 animate-fade-in">
        <div className="w-12 h-12 bg-red-900/20 rounded-full flex items-center justify-center mb-2">
          <CloseIcon className="w-6 h-6 text-red-500" />
        </div>
        <p className="text-[10px] text-red-400 text-center font-medium line-clamp-3 mb-3">
          {item.error || 'Lỗi không xác định'}
        </p>
        <button 
          onClick={() => onRetry?.(item)}
          className="px-3 py-1.5 bg-red-600 hover:bg-red-500 text-white text-[10px] font-bold rounded-md transition-colors flex items-center gap-1"
        >
          <ReuseIcon className="w-3 h-3" />
          Thử lại
        </button>
      </div>
    );
  }

  return (
    <div className="relative group/card aspect-square bg-gray-800 rounded-lg overflow-hidden animate-fade-in border border-gray-700">
      <img src={item.imageUrl} alt="Generated image" className="w-full h-full object-contain" />
      <div className="absolute inset-0 bg-black bg-opacity-0 group-hover/card:bg-opacity-60 transition-all duration-300 flex items-center justify-center space-x-3">
        
        <div className="relative group/button">
          <button 
            onClick={() => item.imageUrl && onUse(item.imageUrl)} 
            className="p-2 bg-white/20 rounded-full text-white opacity-0 group-hover/card:opacity-100 transition-opacity hover:bg-white/40"
          >
            <ReuseIcon className="w-5 h-5" />
          </button>
          <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-2 px-2 py-1 bg-gray-900 text-white text-xs rounded-md opacity-0 group-hover/button:opacity-100 transition-opacity pointer-events-none whitespace-nowrap z-20">
            Dùng lại
          </div>
        </div>

        <div className="relative group/button">
          <button 
            onClick={() => item.imageUrl && onDownload(item.imageUrl)} 
            className="p-2 bg-white/20 rounded-full text-white opacity-0 group-hover/card:opacity-100 transition-opacity hover:bg-white/40"
          >
            <DownloadIcon className="w-5 h-5" />
          </button>
          <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-2 px-2 py-1 bg-gray-900 text-white text-xs rounded-md opacity-0 group-hover/button:opacity-100 transition-opacity pointer-events-none whitespace-nowrap z-20">
            Tải xuống
          </div>
        </div>
        
        <div className="relative group/button">
          <button 
            onClick={() => item.imageUrl && onZoom(item.imageUrl)} 
            className="p-2 bg-white/20 rounded-full text-white opacity-0 group-hover/card:opacity-100 transition-opacity hover:bg-white/40"
          >
            <ZoomIcon className="w-5 h-5" />
          </button>
          <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-2 px-2 py-1 bg-gray-900 text-white text-xs rounded-md opacity-0 group-hover/button:opacity-100 transition-opacity pointer-events-none whitespace-nowrap z-20">
            Phóng to
          </div>
        </div>
      </div>
    </div>
  );
};

const App: React.FC = () => {
  const [originalImages, setOriginalImages] = useState<OriginalImage[]>([]);
  const [generatedImages, setGeneratedImages] = useState<HistoryItem[]>([]);
  const [history, setHistory] = useState<HistoryItem[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [loadingProgress, setLoadingProgress] = useState<string>('');
  const [error, setError] = useState<string | null>(null);
  const [selectedStyle, setSelectedStyle] = useState<string>(CATEGORIZED_STYLES[0]?.styles[0] || '');
  const [customStyle, setCustomStyle] = useState<string>('');
  const [customDecoration, setCustomDecoration] = useState<string>('');
  const [isModalOpen, setIsModalOpen] = useState<boolean>(false);
  const [modalImageUrl, setModalImageUrl] = useState<string | null>(null);
  const [activeCategory, setActiveCategory] = useState<string>(CATEGORIZED_STYLES[0]?.category || '');
  const [isDraggingProducts, setIsDraggingProducts] = useState<boolean>(false);
  const [shouldCleanImages, setShouldCleanImages] = useState<boolean>(false);
  const [workflow, setWorkflow] = useState<'background' | 'decor'>('background');
  
  const [dailyUsage, setDailyUsage] = useState<number>(0);
  const [pickedColor, setPickedColor] = useState<string | null>(null);
  const [isColorPicking, setIsColorPicking] = useState<boolean>(false);
  const [colorPickerPreview, setColorPickerPreview] = useState<{ color: string; x: number; y: number } | null>(null);
  const firstImageRef = useRef<HTMLImageElement>(null);
  const customStyleTextareaRef = useRef<HTMLTextAreaElement>(null);

  const [decorTab, setDecorTab] = useState<'library' | 'upload'>('library');
  const [temporaryDecorImages, setTemporaryDecorImages] = useState<OriginalImage[]>([]);
  const [isDraggingTempDecor, setIsDraggingTempDecor] = useState<boolean>(false);
  const [previewImage, setPreviewImage] = useState<{ url: string; x: number; y: number } | null>(null);
  const [userDecorCatalogue, setUserDecorCatalogue] = useState<DecorItem[]>([]);
  const [selectedCatalogueDecorIds, setSelectedCatalogueDecorIds] = useState<string[]>([]);
  const [isDraggingCatalogue, setIsDraggingCatalogue] = useState<boolean>(false);
  const catalogueUploadRef = useRef<HTMLInputElement>(null);

  const [styleImage, setStyleImage] = useState<OriginalImage | null>(null);
  const [isDraggingStyle, setIsDraggingStyle] = useState<boolean>(false);

  // API Key States
  const [inputApiKey, setInputApiKey] = useState<string>('');
  const [apiKeyStatus, setApiKeyStatus] = useState<'default' | 'verifying' | 'valid' | 'invalid'>('default');
  const [apiKeyError, setApiKeyError] = useState<string | null>(null);
  const [showApiSettings, setShowApiSettings] = useState<boolean>(false);

  const isStyleImageMode = useMemo(() => selectedStyle === STYLE_IMAGE_ID, [selectedStyle]);

  const handleVerifyApiKey = useCallback(async () => {
    if (!inputApiKey.trim()) {
      setApiKeyStatus('default');
      setApiKeyError(null);
      updateAiApiKey(process.env.GEMINI_API_KEY || '');
      return;
    }

    setApiKeyStatus('verifying');
    setApiKeyError(null);
    const result = await validateApiKey(inputApiKey);
    if (result.valid) {
      setApiKeyStatus('valid');
      updateAiApiKey(inputApiKey);
      localStorage.setItem('user_gemini_api_key', inputApiKey);
    } else {
      setApiKeyStatus('invalid');
      setApiKeyError(result.error || "API Key không hợp lệ.");
    }
  }, [inputApiKey]);

  useEffect(() => {
    const savedKey = localStorage.getItem('user_gemini_api_key');
    if (savedKey) {
      setInputApiKey(savedKey);
      setApiKeyStatus('valid');
      updateAiApiKey(savedKey);
    }
  }, []);

  const finalStyle = useMemo(() => {
    if (isStyleImageMode) return 'Phong cách từ ảnh tham chiếu';
    if (selectedStyle === CUSTOM_COLOR_STYLE_ID && pickedColor) return CUSTOM_COLOR_STYLE_ID;
    if (selectedStyle === CUSTOM_STYLE_ID) return customStyle.trim();
    return selectedStyle;
  }, [isStyleImageMode, customStyle, selectedStyle, pickedColor]);

  const isUtilityMode = useMemo(() => UTILITY_STYLES.includes(finalStyle) && workflow === 'background', [finalStyle, workflow]);

  useEffect(() => {
    const loadUsage = () => {
      const today = new Date().toDateString();
      const storedData = localStorage.getItem(STORAGE_KEY_USAGE);
      if (storedData) {
        try {
          const parsed = JSON.parse(storedData);
          if (parsed.date === today) {
            setDailyUsage(parsed.count || 0);
          } else {
            setDailyUsage(0);
            localStorage.setItem(STORAGE_KEY_USAGE, JSON.stringify({ date: today, count: 0 }));
          }
        } catch (e) {
          setDailyUsage(0);
          localStorage.setItem(STORAGE_KEY_USAGE, JSON.stringify({ date: today, count: 0 }));
        }
      } else {
        localStorage.setItem(STORAGE_KEY_USAGE, JSON.stringify({ date: today, count: 0 }));
      }
    };
    loadUsage();
  }, []);

  const incrementDailyUsage = useCallback((amount: number) => {
    setDailyUsage(prev => {
      const newCount = prev + amount;
      const today = new Date().toDateString();
      localStorage.setItem(STORAGE_KEY_USAGE, JSON.stringify({ date: today, count: newCount }));
      return newCount;
    });
  }, []);
  
  const handleStartColorPick = useCallback(() => {
    if (originalImages.length === 0) {
      setError("Vui lòng tải ảnh sản phẩm lên trước khi lấy màu.");
      return;
    }
    setError(null);
    setIsColorPicking(true);
  }, [originalImages]);

  const handleColorPickEvent = useCallback((e: React.MouseEvent<HTMLDivElement>) => {
    if (!isColorPicking || !firstImageRef.current) return;
    const img = firstImageRef.current;
    const rect = img.getBoundingClientRect();
    const canvas = document.createElement('canvas');
    canvas.width = img.naturalWidth;
    canvas.height = img.naturalHeight;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return;
    ctx.drawImage(img, 0, 0, img.naturalWidth, img.naturalHeight);
    const scaleX = img.naturalWidth / img.clientWidth;
    const scaleY = img.naturalHeight / img.clientHeight;
    const canvasX = (e.clientX - rect.left) * scaleX;
    const canvasY = (e.clientY - rect.top) * scaleY;
    const pixel = ctx.getImageData(canvasX, canvasY, 1, 1).data;
    const color = `#${((1 << 24) + (pixel[0] << 16) + (pixel[1] << 8) + pixel[2]).toString(16).slice(1)}`;

    if (e.type === 'mousemove') {
      setColorPickerPreview({ color, x: e.clientX, y: e.clientY });
    } else if (e.type === 'click') {
      setPickedColor(color);
      setSelectedStyle(CUSTOM_COLOR_STYLE_ID);
      setActiveCategory("ghép nền công ty");
      setCustomStyle('');
      setStyleImage(null);
      setIsColorPicking(false);
      setColorPickerPreview(null);
    }
  }, [isColorPicking]);

  const handleCancelColorPick = useCallback((e: KeyboardEvent) => {
    if (e.key === 'Escape') {
      setIsColorPicking(false);
      setColorPickerPreview(null);
    }
  }, []);

  useEffect(() => {
    if (isColorPicking) {
      document.body.style.cursor = 'crosshair';
      document.addEventListener('keydown', handleCancelColorPick);
      return () => {
        document.body.style.cursor = 'default';
        document.removeEventListener('keydown', handleCancelColorPick);
      };
    }
  }, [isColorPicking, handleCancelColorPick]);

  const processProductImageFiles = useCallback(async (files: FileList) => {
    const imageFiles = Array.from(files).filter(file => file.type.startsWith('image/'));
    if (imageFiles.length > 0) {
      try {
        const newImages = await Promise.all(
          imageFiles.map(async (file) => {
            const { data, type } = await fileToDataUri(file);
            const url = URL.createObjectURL(file);
            return { data, type, url, id: `${file.name}-${Date.now()}` };
          })
        );
        setOriginalImages(prev => [...prev, ...newImages]);
        setError(null);
      } catch (err: any) {
        setError(err.message || 'Lỗi xử lý tệp hình ảnh.');
      }
    }
  }, []);
  
  const handleRemoveOriginalImage = useCallback((idToRemove: string) => {
    setOriginalImages(prev => {
        const imageToRemove = prev.find(img => img.id === idToRemove);
        if (imageToRemove) URL.revokeObjectURL(imageToRemove.url);
        return prev.filter(img => img.id !== idToRemove);
    });
  }, []);

  const handleClearOriginalImages = useCallback(() => {
    setOriginalImages(prev => {
      prev.forEach(img => URL.revokeObjectURL(img.url));
      return [];
    });
    setGeneratedImages([]);
  }, []);

  const handleImageUpload = useCallback(async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (files) {
      await processProductImageFiles(files);
      e.target.value = '';
    }
  }, [processProductImageFiles]);
  
  const handleProductImageDrop = useCallback(async (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDraggingProducts(false);
    const files = e.dataTransfer.files;
    if (files) await processProductImageFiles(files);
  }, [processProductImageFiles]);

  const processStyleImageFile = useCallback(async (file: File) => {
    try {
      const { data, type } = await fileToDataUri(file);
      const url = URL.createObjectURL(file);
      const newStyleImage = { data, type, url, id: `style-${file.name}-${Date.now()}` };
      setStyleImage(prev => {
        if (prev) URL.revokeObjectURL(prev.url);
        return newStyleImage;
      });
      setSelectedStyle(STYLE_IMAGE_ID);
      setCustomStyle('');
      setPickedColor(null);
    } catch (err: any) {
      setError(err.message || 'Lỗi xử lý tệp hình ảnh phong cách.');
    }
  }, []);

  const handleStyleImageUpload = useCallback(async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      await processStyleImageFile(file);
      e.target.value = '';
    }
  }, [processStyleImageFile]);

  const handleStyleImageDrop = useCallback(async (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDraggingStyle(false);
    const file = e.dataTransfer.files?.[0];
    if (file) await processStyleImageFile(file);
  }, [processStyleImageFile]);

  const handleRemoveStyleImage = useCallback(() => {
    setStyleImage(prev => {
      if (prev) URL.revokeObjectURL(prev.url);
      return null;
    });
    if (isStyleImageMode) {
      setSelectedStyle(CATEGORIZED_STYLES[0]?.styles[0] || '');
    }
  }, [isStyleImageMode]);

  const addImagesToTemporary = useCallback(async (files: FileList) => {
    const imageFiles = Array.from(files).filter(file => file.type.startsWith('image/'));
    if (imageFiles.length > 0) {
      try {
        const newImages = await Promise.all(
            imageFiles.map(async (file) => {
                const { data, type } = await fileToDataUri(file);
                const url = URL.createObjectURL(file);
                return { data, type, url, id: `${file.name}-${Date.now()}` };
            })
        );
        setTemporaryDecorImages(prev => [...prev, ...newImages]);
      } catch (err: any) {
        setError(err.message || 'Lỗi xử lý tệp decor.');
      }
    }
  }, []);

  const handleTemporaryDecorUpload = useCallback(async (e: React.ChangeEvent<HTMLInputElement>) => {
      const files = e.target.files;
      if (files) {
          await addImagesToTemporary(files);
          e.target.value = '';
      }
  }, [addImagesToTemporary]);

  const handleTemporaryDecorDrop = useCallback(async (e: React.DragEvent<HTMLDivElement>) => {
      e.preventDefault();
      setIsDraggingTempDecor(false);
      const files = e.dataTransfer.files;
      if (files) await addImagesToTemporary(files);
  }, [addImagesToTemporary]);

  const handleRemoveTemporaryDecor = useCallback((idToRemove: string) => {
      setTemporaryDecorImages(prev => {
          const itemToRemove = prev.find(img => img.id === idToRemove);
          if (itemToRemove) URL.revokeObjectURL(itemToRemove.url);
          return prev.filter(img => img.id !== idToRemove);
      });
  }, []);
  
  const addImagesToCatalogue = useCallback(async (files: FileList) => {
    const imageFiles = Array.from(files).filter(file => file.type.startsWith('image/'));
    if (imageFiles.length > 0) {
      try {
        const newItems = await Promise.all(imageFiles.map(async (file) => {
            const { data, type } = await fileToDataUri(file);
            const url = URL.createObjectURL(file);
            const id = `${file.name}-${Date.now()}`;
            return { id, data, type, url };
        }));
        setUserDecorCatalogue(prev => [...prev, ...newItems]);
      } catch (err: any) {
        setError(err.message || 'Lỗi xử lý tệp catalogue.');
      }
    }
  }, []);

  const handleCatalogueDecorUpload = useCallback(async (e: React.ChangeEvent<HTMLInputElement>) => {
      const files = e.target.files;
      if (files) {
          await addImagesToCatalogue(files);
          e.target.value = '';
      }
  }, [addImagesToCatalogue]);

  const handleCatalogueDecorDrop = useCallback(async (e: React.DragEvent<HTMLDivElement>) => {
      e.preventDefault();
      setIsDraggingCatalogue(false);
      const files = e.dataTransfer.files;
      if (files) await addImagesToCatalogue(files);
  }, [addImagesToCatalogue]);

  const handleRemoveCatalogueDecor = useCallback((idToRemove: string) => {
      setUserDecorCatalogue(prev => {
          const itemToRemove = prev.find(item => item.id === idToRemove);
          if (itemToRemove) URL.revokeObjectURL(itemToRemove.url);
          return prev.filter(item => item.id !== idToRemove);
      });
      setSelectedCatalogueDecorIds(prev => prev.filter(id => id !== idToRemove));
  }, []);

  const handleToggleCatalogueDecorSelection = useCallback((id: string) => {
      setSelectedCatalogueDecorIds(prev =>
          prev.includes(id) ? prev.filter(i => i !== id) : [...prev, id]
      );
  }, []);
  
  const handleSaveCatalogue = useCallback(() => {
      if (userDecorCatalogue.length === 0) return;
      const savableCatalogue = userDecorCatalogue.map(({ id, data, type }) => ({ id, data, type }));
      const jsonString = JSON.stringify(savableCatalogue, null, 2);
      const blob = new Blob([jsonString], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = 'decor-catalogue.json';
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
  }, [userDecorCatalogue]);
  
  const handleLoadCatalogue = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = (event) => {
        try {
          const jsonString = event.target?.result as string;
          const loadedData = JSON.parse(jsonString);
          if (Array.isArray(loadedData) && loadedData.every(item => 'data' in item && 'type' in item)) {
             const newCatalogue = loadedData.map((item: any) => {
                const blob = base64ToBlob(item.data, item.type);
                const url = URL.createObjectURL(blob);
                return { ...item, url, id: item.id || `${Date.now()}-${Math.random()}` };
             });
             setUserDecorCatalogue(prev => {
               prev.forEach(item => URL.revokeObjectURL(item.url));
               return newCatalogue;
             });
             setSelectedCatalogueDecorIds([]);
          } else throw new Error("Tệp catalogue không hợp lệ.");
        } catch (err) {
          setError("Không thể đọc tệp catalogue. Vui lòng đảm bảo tệp có định dạng JSON chính xác.");
        }
      };
      reader.readAsText(file);
      e.target.value = '';
  }, []);

  const handleGenerate = useCallback(async () => {
    if (originalImages.length === 0) return;
    if (workflow === 'background' && !finalStyle) return;

    if (dailyUsage + originalImages.length > DAILY_LIMIT) {
        const remaining = Math.max(0, DAILY_LIMIT - dailyUsage);
        setError(`Vượt quá giới hạn! Bạn còn lại ${remaining} lượt, nhưng đang tạo ${originalImages.length} ảnh. Vui lòng giảm số lượng ảnh hoặc chờ sang ngày mai.`);
        return;
    }

    setIsLoading(true);
    setError(null);
    setLoadingProgress('');
    
    const BATCH_SIZE = 5; 
    
    try {
      const finalDecorations = isUtilityMode ? [] : [];
      if (!isUtilityMode && customDecoration.trim()) finalDecorations.push(customDecoration.trim());
      
      const selectedCatalogueItems = userDecorCatalogue.filter(item => selectedCatalogueDecorIds.includes(item.id));
      const allCustomDecorImages = [...temporaryDecorImages, ...selectedCatalogueItems];
      const finalCustomDecorImages = isUtilityMode ? [] : allCustomDecorImages.map(img => ({ data: img.data, mimeType: img.type }));
      const finalReferenceObjects: any[] = [];
      const referenceDescription = "";
      const finalStyleImage = isStyleImageMode && styleImage ? { data: styleImage.data, mimeType: styleImage.type } : undefined;

      const seed = stringToSeed(finalStyle + finalDecorations.join() + allCustomDecorImages.map(i => i.id).join());
      
      for (let i = 0; i < originalImages.length; i += BATCH_SIZE) {
          const batch = originalImages.slice(i, i + BATCH_SIZE);
          setLoadingProgress(`Đang xử lý nhóm ảnh ${Math.floor(i/BATCH_SIZE) + 1} / ${Math.ceil(originalImages.length/BATCH_SIZE)}...`);
          
          const batchPromises = batch.map(originalImage => 
            generateImageWithNewBackground(originalImage.data, originalImage.type, finalStyle, seed, finalDecorations, finalCustomDecorImages, finalReferenceObjects, referenceDescription, shouldCleanImages, workflow, pickedColor, finalStyleImage)
            .then(base64 => ({ status: 'fulfilled', value: base64, id: originalImage.id }))
            .catch(err => ({ status: 'rejected', reason: err, id: originalImage.id }))
          );
          
          const batchResults: any[] = await Promise.all(batchPromises);
          const newGeneratedImages: HistoryItem[] = [];
          let successCount = 0;

          for (const result of batchResults) {
              const original = batch.find(b => b.id === result.id);
              if (result.status === 'fulfilled') {
                  newGeneratedImages.push({
                      id: `${Date.now()}-${Math.random()}`,
                      imageUrl: `data:image/png;base64,${result.value}`,
                      status: 'success'
                  });
                  successCount++;
              } else {
                  newGeneratedImages.push({
                      id: `${Date.now()}-${Math.random()}`,
                      status: 'error',
                      error: result.reason?.message || 'Lỗi tạo ảnh',
                      originalData: original ? { data: original.data, type: original.type, id: original.id } : undefined
                  });
              }
          }
          
          if (newGeneratedImages.length > 0) {
              setGeneratedImages(prev => [...newGeneratedImages, ...prev]);
              setHistory(prev => [...newGeneratedImages, ...prev]);
          }
          if (successCount > 0) incrementDailyUsage(successCount);
      }
      setLoadingProgress('');
    } catch (err: any) {
      setError(err.message || 'Đã xảy ra lỗi không xác định.');
    } finally {
      setIsLoading(false);
    }
  }, [originalImages, finalStyle, isUtilityMode, customDecoration, temporaryDecorImages, userDecorCatalogue, selectedCatalogueDecorIds, shouldCleanImages, workflow, pickedColor, isStyleImageMode, styleImage, dailyUsage, incrementDailyUsage]);

  const handleRetry = useCallback(async (item: HistoryItem) => {
    if (!item.originalData) return;
    
    setIsLoading(true);
    setError(null);
    setLoadingProgress('Đang thử lại...');

    try {
      const finalDecorations = isUtilityMode ? [] : [];
      if (!isUtilityMode && customDecoration.trim()) finalDecorations.push(customDecoration.trim());
      
      const selectedCatalogueItems = userDecorCatalogue.filter(item => selectedCatalogueDecorIds.includes(item.id));
      const allCustomDecorImages = [...temporaryDecorImages, ...selectedCatalogueItems];
      const finalCustomDecorImages = isUtilityMode ? [] : allCustomDecorImages.map(img => ({ data: img.data, mimeType: img.type }));
      const finalReferenceObjects: any[] = [];
      const referenceDescription = "";
      const finalStyleImage = isStyleImageMode && styleImage ? { data: styleImage.data, mimeType: styleImage.type } : undefined;

      const seed = stringToSeed(finalStyle + finalDecorations.join() + allCustomDecorImages.map(i => i.id).join() + Date.now());
      
      const base64 = await generateImageWithNewBackground(
        item.originalData.data, 
        item.originalData.type, 
        finalStyle, 
        seed, 
        finalDecorations, 
        finalCustomDecorImages, 
        finalReferenceObjects, 
        referenceDescription, 
        shouldCleanImages, 
        workflow, 
        pickedColor, 
        finalStyleImage
      );

      const newItem: HistoryItem = {
        id: `${Date.now()}-${Math.random()}`,
        imageUrl: `data:image/png;base64,${base64}`,
        status: 'success'
      };

      setGeneratedImages(prev => prev.map(p => p.id === item.id ? newItem : p));
      setHistory(prev => prev.map(p => p.id === item.id ? newItem : p));
      incrementDailyUsage(1);
      setLoadingProgress('');

    } catch (err: any) {
      const errorItem: HistoryItem = {
        ...item,
        error: err.message || 'Lỗi thử lại'
      };
      setGeneratedImages(prev => prev.map(p => p.id === item.id ? errorItem : p));
      setHistory(prev => prev.map(p => p.id === item.id ? errorItem : p));
      setError(err.message || 'Thử lại thất bại.');
    } finally {
      setIsLoading(false);
    }
  }, [finalStyle, isUtilityMode, customDecoration, temporaryDecorImages, userDecorCatalogue, selectedCatalogueDecorIds, shouldCleanImages, workflow, pickedColor, isStyleImageMode, styleImage, incrementDailyUsage]);

  const handleRetryAllFailed = useCallback(() => {
    const failedItems = generatedImages.filter(item => item.status === 'error');
    failedItems.forEach((item, index) => {
      setTimeout(() => handleRetry(item), index * 500);
    });
  }, [generatedImages, handleRetry]);

  const handleDownload = useCallback((imageUrl: string, filename?: string) => {
    const link = document.createElement('a');
    link.href = imageUrl;
    link.download = filename || `product-image-${Date.now()}.png`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  }, []);

  const handleDownloadAll = useCallback(() => {
    generatedImages.forEach((image, index) => {
      setTimeout(() => handleDownload(image.imageUrl, `product-image-${index + 1}-${Date.now()}.png`), index * 250);
    });
  }, [generatedImages, handleDownload]);

  const handleUseAgain = useCallback(async (imageUrl: string) => {
      try {
        const response = await fetch(imageUrl);
        const blob = await response.blob();
        const file = new File([blob], "reused_image.png", { type: blob.type });
        const { data, type } = await fileToDataUri(file);
        const url = URL.createObjectURL(file);
        setOriginalImages(prev => {
          prev.forEach(img => URL.revokeObjectURL(img.url));
          return [{ data, type, url, id: `reused-${Date.now()}` }];
        });
        setGeneratedImages([{id: `reused-gen-${Date.now()}`, imageUrl: imageUrl, status: 'success'}]);
        window.scrollTo({ top: 0, behavior: 'smooth' });
      } catch (err: any) {
        setError(err.message || 'Lỗi khi sử dụng lại ảnh.');
      }
  }, []);

  const handleZoom = useCallback((imageUrl: string) => {
    setModalImageUrl(imageUrl);
    setIsModalOpen(true);
  }, []);
  
  const currentCategory = useMemo(() => CATEGORIZED_STYLES.find(c => c.category === activeCategory), [activeCategory]);
  
  const hasDecorations = useMemo(() => (customDecoration.trim() !== '' || temporaryDecorImages.length > 0 || selectedCatalogueDecorIds.length > 0), [customDecoration, temporaryDecorImages, selectedCatalogueDecorIds]);

  const usagePercentage = Math.min(100, (dailyUsage / DAILY_LIMIT) * 100);
  const remainingQuota = Math.max(0, DAILY_LIMIT - dailyUsage);

  return (
    <div className="min-h-screen bg-gray-900 text-gray-200 font-sans">
      {isModalOpen && modalImageUrl && <ImageModal imageUrl={modalImageUrl} onClose={() => setIsModalOpen(false)} />}
      
      {previewImage && (
        <div style={{ top: `${previewImage.y + 15}px`, left: `${previewImage.x + 15}px` }} className="fixed z-50 p-2 bg-gray-800 border border-gray-600 rounded-lg shadow-xl pointer-events-none">
          <img src={previewImage.url} alt="Xem trước decor" className="w-48 h-48 object-cover rounded-md" crossOrigin="anonymous" />
        </div>
      )}

      {isColorPicking && colorPickerPreview && (
        <div style={{ left: `${colorPickerPreview.x}px`, top: `${colorPickerPreview.y}px`, backgroundColor: colorPickerPreview.color }} className="fixed w-10 h-10 rounded-full border-4 border-white shadow-lg pointer-events-none -translate-x-1/2 -translate-y-1/2 z-[9999] ring-2 ring-black" />
      )}
      <header className="py-4 bg-gray-900/80 backdrop-blur-sm sticky top-0 z-10 border-b border-gray-700">
        <div className="container mx-auto px-4 flex flex-col md:flex-row items-center justify-between gap-4">
          <div className="flex-1">
            <h1 className="text-2xl md:text-3xl font-bold text-transparent bg-clip-text bg-gradient-to-r from-purple-400 via-indigo-500 to-teal-400">
              Trình Thay Đổi Nền Sản Phẩm AI PRO
            </h1>
            <div className="flex items-center gap-2 mt-1">
              <span className="px-2 py-0.5 bg-purple-900/50 text-purple-300 text-[10px] uppercase font-bold rounded-full border border-purple-500/30">Gemini 3.1 Flash-Lite (Thinking)</span>
              <span className="px-2 py-0.5 bg-teal-900/50 text-teal-300 text-[10px] uppercase font-bold rounded-full border border-teal-500/30">Imagen 4 Fast (Gen)</span>
            </div>
          </div>
          
          <div className="flex items-center gap-3">
            <div className="relative">
              <button 
                onClick={() => setShowApiSettings(!showApiSettings)}
                className={`flex items-center gap-2 px-3 py-1.5 rounded-md border transition-all ${
                  apiKeyStatus === 'valid' ? 'border-green-500 bg-green-900/20 text-green-400' : 
                  apiKeyStatus === 'invalid' ? 'border-red-500 bg-red-900/20 text-red-400' :
                  'border-gray-600 bg-gray-800 text-gray-300 hover:bg-gray-700'
                }`}
              >
                <div className={`w-2 h-2 rounded-full ${
                  apiKeyStatus === 'valid' ? 'bg-green-500 animate-pulse' : 
                  apiKeyStatus === 'invalid' ? 'bg-red-500' : 
                  apiKeyStatus === 'verifying' ? 'bg-yellow-500 animate-bounce' : 'bg-gray-500'
                }`} />
                <span className="text-xs font-semibold">
                  {apiKeyStatus === 'valid' ? 'API Đã Kết Nối' : 'Cấu hình API Key'}
                </span>
              </button>

              {showApiSettings && (
                <div className="absolute right-0 mt-2 w-72 p-4 bg-gray-800 border border-gray-700 rounded-lg shadow-2xl z-50 animate-fade-in">
                  <h3 className="text-sm font-bold text-white mb-2">Cấu hình API Key</h3>
                  <input 
                    type="password" 
                    value={inputApiKey}
                    onChange={(e) => setInputApiKey(e.target.value)}
                    placeholder="Dán API Key của bạn tại đây..." 
                    className="w-full px-3 py-2 bg-gray-900 border border-gray-600 rounded-md text-sm text-white focus:ring-1 focus:ring-purple-500 mb-3"
                  />
                  <div className="flex gap-2">
                    <button 
                      onClick={handleVerifyApiKey}
                      disabled={apiKeyStatus === 'verifying'}
                      className="flex-1 px-3 py-1.5 bg-purple-600 hover:bg-purple-500 text-white text-xs font-bold rounded-md disabled:opacity-50 transition-colors"
                    >
                      {apiKeyStatus === 'verifying' ? 'Đang kiểm tra...' : 'Gắn API Key'}
                    </button>
                    <button 
                      onClick={() => {
                        setInputApiKey('');
                        setApiKeyStatus('default');
                        setApiKeyError(null);
                        updateAiApiKey(process.env.GEMINI_API_KEY || '');
                        localStorage.removeItem('user_gemini_api_key');
                      }}
                      className="px-3 py-1.5 bg-gray-700 hover:bg-gray-600 text-white text-xs font-bold rounded-md transition-colors"
                    >
                      Reset
                    </button>
                  </div>
                  {apiKeyStatus === 'valid' && <p className="text-[10px] text-green-400 mt-2 font-medium">✓ API Key hợp lệ và đã được gắn thành công!</p>}
                  {apiKeyStatus === 'invalid' && <p className="text-[10px] text-red-400 mt-2 font-medium leading-relaxed">✗ {apiKeyError || "API Key không hợp lệ. Vui lòng kiểm tra lại."}</p>}
                  <p className="text-[10px] text-gray-500 mt-3 italic">API Key này chỉ lưu tại trình duyệt của bạn.</p>
                </div>
              )}
            </div>
          </div>
        </div>
      </header>
      
      <main className="container mx-auto p-4 md:p-8">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
          <div className="flex flex-col space-y-8">
            <div className="bg-gray-800 rounded-lg p-4 flex gap-2">
                <button onClick={() => setWorkflow('background')} className={`w-1/2 p-3 rounded-md font-semibold text-center transition-colors ${workflow === 'background' ? 'bg-purple-600 text-white' : 'bg-gray-700 hover:bg-gray-600 text-gray-300'}`}>Thay Đổi Nền</button>
                 <button onClick={() => setWorkflow('decor')} className={`w-1/2 p-3 rounded-md font-semibold text-center transition-colors ${workflow === 'decor' ? 'bg-purple-600 text-white' : 'bg-gray-700 hover:bg-gray-600 text-gray-300'}`}>Thêm Decor vào Ảnh</button>
            </div>
            <div>
              <div className="flex justify-between items-center mb-3">
                <h2 className="text-xl font-semibold text-purple-300">1. Tải lên Ảnh Sản Phẩm</h2>
                {originalImages.length > 0 && <button onClick={handleClearOriginalImages} className="px-3 py-1 text-sm font-medium text-gray-300 bg-gray-700 rounded-md hover:bg-red-600 hover:text-white transition-colors">Xóa tất cả</button>}
              </div>
              <div
                className={`min-h-[300px] bg-gray-800 border-2 border-dashed rounded-lg flex flex-col items-center justify-center p-4 transition-colors ${isDraggingProducts ? 'border-purple-400 bg-gray-700' : 'border-gray-600'}`}
                onDragOver={(e) => { e.preventDefault(); setIsDraggingProducts(true); }}
                onDragLeave={(e) => { e.preventDefault(); setIsDraggingProducts(false); }}
                onDrop={handleProductImageDrop}
                onMouseMove={handleColorPickEvent}
                onClick={handleColorPickEvent}
              >
                {originalImages.length > 0 ? (
                  <div className="w-full grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 gap-4">
                    {originalImages.map((image, index) => (
                       <div key={image.id} className="relative aspect-square bg-gray-700/50 rounded-md">
                         <img ref={index === 0 ? firstImageRef : null} src={image.url} alt="Sản phẩm gốc" className={`w-full h-full object-contain ${isColorPicking ? 'pointer-events-none' : ''}`} crossOrigin="anonymous" />
                         <button onClick={() => handleRemoveOriginalImage(image.id)} className="absolute -top-2 -right-2 bg-gray-900 text-white rounded-full p-0.5 hover:bg-red-500 transition-colors"><CloseIcon className="w-4 h-4" /></button>
                       </div>
                    ))}
                    <label htmlFor="image-upload" className="cursor-pointer text-center text-gray-400 hover:text-white transition-colors aspect-square flex flex-col items-center justify-center bg-gray-700/50 rounded-md hover:bg-gray-700"><p className="text-2xl">+</p><p className="text-xs font-medium">Thêm ảnh</p></label>
                  </div>
                ) : (
                  <label htmlFor="image-upload" className="cursor-pointer text-center text-gray-400 hover:text-white transition-colors w-full py-10"><p className="text-lg font-medium">Nhấp hoặc kéo thả các tệp</p><p className="text-sm">PNG, JPG, WEBP</p></label>
                )}
                <input id="image-upload" type="file" accept="image/*" className="hidden" onChange={handleImageUpload} multiple />
              </div>
              <div className="mt-4">
                <label className="flex items-center space-x-3 p-3 bg-gray-800 rounded-lg cursor-pointer hover:bg-gray-700 transition-colors">
                  <input type="checkbox" checked={shouldCleanImages} onChange={(e) => setShouldCleanImages(e.target.checked)} className="form-checkbox h-5 w-5 bg-gray-700 border-gray-500 rounded text-purple-500 focus:ring-purple-600" />
                  <div className="flex items-center gap-2"><SparklesIcon className="w-5 h-5 text-teal-400" /><span className="font-semibold text-white">Dọn dẹp ảnh cùng lúc</span></div>
                  <span className="text-sm text-gray-400 ml-auto hidden sm:block">(Tự động xóa logo, sđt, chữ...)</span>
                </label>
              </div>
            </div>
            
            {workflow === 'background' && (
              <div>
                  <h2 className="text-xl font-semibold mb-3 text-purple-300">2. Chọn Phong Cách</h2>
                  <div className="transition-opacity duration-300">
                    <div className="flex flex-wrap gap-2 mb-4">
                      {CATEGORIZED_STYLES.map(cat => (
                        <button key={cat.category} onClick={() => setActiveCategory(cat.category)} className={`px-4 py-2 text-sm font-medium rounded-md transition-colors duration-200 ${activeCategory === cat.category ? 'bg-purple-600 text-white' : 'bg-gray-700 hover:bg-gray-600 text-gray-300'}`}>{cat.category}</button>
                      ))}
                    </div>
                    {currentCategory && (
                      <>
                        <p className="text-sm text-gray-400 mb-4">{currentCategory.description}</p>
                        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                          {currentCategory.styles.map(style => (
                            <button key={style} onClick={() => {setSelectedStyle(style); setCustomStyle(''); setPickedColor(null); setStyleImage(null);}} className={`p-3 text-sm text-left rounded-md transition-all duration-200 ${selectedStyle === style ? 'bg-purple-600 text-white ring-2 ring-purple-400' : 'bg-gray-800 hover:bg-gray-700'}`}>{style}</button>
                          ))}
                          {activeCategory !== "Tiện ích" && <button type="button" onClick={() => {setSelectedStyle(CUSTOM_STYLE_ID); setCustomStyle(''); setPickedColor(null); setStyleImage(null); setTimeout(() => customStyleTextareaRef.current?.focus(), 0);}} className={`p-3 text-sm text-left rounded-md transition-all duration-200 border-2 border-dashed flex items-center justify-center ${selectedStyle === CUSTOM_STYLE_ID ? 'bg-purple-800 text-white border-purple-400' : 'border-gray-600 text-gray-400 hover:border-purple-400 hover:text-white'}`}>Mô tả của bạn...</button>}
                          {activeCategory === "ghép nền công ty" && (
                              <button type="button" onClick={() => { if (pickedColor) { setSelectedStyle(CUSTOM_COLOR_STYLE_ID); setStyleImage(null); } else handleStartColorPick(); }} className={`flex items-center gap-3 p-3 text-left rounded-md w-full transition-all duration-200 ${selectedStyle === CUSTOM_COLOR_STYLE_ID ? 'bg-purple-600 text-white ring-2 ring-purple-400' : 'bg-gray-800 hover:bg-gray-700'}`}>
                                <div className="w-8 h-8 flex items-center justify-center rounded-md" style={{ backgroundColor: pickedColor || '#4b5563' }}><EyeDropperIcon className="w-5 h-5" style={{ color: 'white', mixBlendMode: 'difference' }} /></div>
                                <div className="flex-1"><span className="font-semibold">Màu tùy chỉnh</span><div className="text-xs font-mono opacity-80">{pickedColor || 'Lấy từ ảnh...'}</div></div>
                              </button>
                            )}
                        </div>
                        {(selectedStyle === CUSTOM_STYLE_ID || activeCategory === "Tiện ích") && (
                          <div className="mt-4">
                              <h3 className="text-lg font-semibold mb-3 text-purple-200">Mô Tả Phong Cảnh Của Bạn</h3>
                              <textarea ref={customStyleTextareaRef} value={customStyle} onChange={(e) => setCustomStyle(e.target.value)} onFocus={() => { setSelectedStyle(CUSTOM_STYLE_ID); setPickedColor(null); setStyleImage(null); }} placeholder="Ví dụ: một phòng khách hiện đại với cửa sổ lớn nhìn ra biển" className="w-full p-3 bg-gray-800 border border-gray-600 rounded-md focus:ring-2 focus:ring-purple-500 focus:border-purple-500 transition-colors" rows={3}></textarea>
                          </div>
                        )}
                         <div className="mt-4 pt-4 border-t border-gray-700">
                          <div onDragOver={(e) => { e.preventDefault(); setIsDraggingStyle(true); }} onDragLeave={(e) => { e.preventDefault(); setIsDraggingStyle(false); }} onDrop={handleStyleImageDrop} className={`relative p-4 rounded-lg transition-colors border-2 border-dashed ${isDraggingStyle ? 'border-purple-400 bg-gray-700' : 'border-gray-600'}`}>
                            {styleImage ? (
                              <div className="flex flex-col items-center text-center">
                                  <div className={`relative w-32 h-32 mb-2 rounded-md p-1 ${isStyleImageMode ? 'ring-2 ring-purple-400' : ''}`}><img src={styleImage.url} alt="Style reference" className="w-full h-full object-cover rounded" /><button onClick={handleRemoveStyleImage} className="absolute -top-2 -right-2 bg-gray-900 text-white rounded-full p-0.5 hover:bg-red-500 transition-colors"><CloseIcon className="w-4 h-4" /></button></div>
                                  <button onClick={() => setSelectedStyle(STYLE_IMAGE_ID)} className="text-sm font-medium text-purple-300 hover:underline">Sử dụng ảnh này làm phong cách</button>
                              </div>
                            ) : (
                              <label htmlFor="style-image-upload" className="cursor-pointer text-center text-gray-400 hover:text-white transition-colors w-full block py-4"><p className="font-semibold">Hoặc Tải Lên Ảnh Tham Chiếu Phong Cách</p><p className="text-xs mt-1">Kéo thả hoặc nhấp để chọn ảnh</p></label>
                            )}
                            <input id="style-image-upload" type="file" accept="image/*" className="hidden" onChange={handleStyleImageUpload} />
                          </div>
                        </div>
                      </>
                    )}
                  </div>
              </div>
            )}

            <div className={`transition-opacity duration-300 ${isUtilityMode ? 'opacity-40 pointer-events-none' : ''}`}>
              <h2 className="text-xl font-semibold mb-3 text-purple-300">{workflow === 'background' ? '3.' : '2.'} Thêm Decor Trang Trí</h2>
               <fieldset disabled={isUtilityMode}>
                  <div className="space-y-6">
                      <div>
                          <h3 className="text-lg font-semibold mb-2 text-purple-200">Tự Mô Tả Decor</h3>
                          <textarea value={customDecoration} onChange={(e) => setCustomDecoration(e.target.value)} placeholder="Ví dụ: cánh hoa hồng rải rác xung quanh sản phẩm" className="w-full p-3 bg-gray-800 border border-gray-600 rounded-md focus:ring-2 focus:ring-purple-500 focus:border-purple-500 transition-colors" rows={2}></textarea>
                      </div>
                      <div>
                          <h3 className="text-lg font-semibold mb-2 text-purple-200">Tải lên Decor (Sử dụng ngay)</h3>
                          <div className={`min-h-[150px] bg-gray-800 border-2 border-dashed rounded-lg flex items-center justify-center p-4 transition-colors ${isDraggingTempDecor ? 'border-purple-400 bg-gray-700' : 'border-gray-600'}`} onDragOver={(e) => { e.preventDefault(); setIsDraggingTempDecor(true); }} onDragLeave={(e) => { e.preventDefault(); setIsDraggingTempDecor(false); }} onDrop={handleTemporaryDecorDrop}>
                              {temporaryDecorImages.length > 0 ? (
                                  <div className="w-full grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 gap-4">
                                      {temporaryDecorImages.map((image) => (
                                          <div key={image.id} className="relative group/decor aspect-square bg-gray-700/50 rounded-md p-1"><img src={image.url} alt="Temporary decor" className="w-full h-full object-contain" /><div className="absolute inset-0 bg-black bg-opacity-0 group-hover/decor:bg-opacity-60 transition-all duration-300 flex items-center justify-center space-x-2"><button onClick={() => handleRemoveTemporaryDecor(image.id)} className="p-1.5 bg-white/20 rounded-full text-white opacity-0 group-hover/decor:opacity-100 transition-opacity hover:bg-white/40"><CloseIcon className="w-4 h-4" /></button></div></div>
                                      ))}
                                      <label htmlFor="temp-decor-upload" className="cursor-pointer text-center text-gray-400 hover:text-white transition-colors aspect-square flex flex-col items-center justify-center bg-gray-700/50 rounded-md hover:bg-gray-700"><p className="text-2xl">+</p><p className="text-xs font-medium">Thêm</p></label>
                                  </div>
                              ) : (
                                  <label htmlFor="temp-decor-upload" className="cursor-pointer text-center text-gray-400 hover:text-white transition-colors w-full py-10"><p>Nhấp hoặc kéo thả ảnh để dùng ngay</p></label>
                              )}
                              <input id="temp-decor-upload" type="file" accept="image/*" className="hidden" onChange={handleTemporaryDecorUpload} multiple />
                          </div>
                      </div>
                      <div className="pt-6 border-t border-gray-700">
                          <div className="flex flex-wrap gap-4 items-center mb-3">
                              <h3 className="text-lg font-semibold text-purple-200">Catalogue Decor</h3>
                              <div className="flex-grow"></div>
                              <input type="file" accept=".json" className="hidden" ref={catalogueUploadRef} onChange={handleLoadCatalogue} />
                              <button onClick={() => catalogueUploadRef.current?.click()} className="px-3 py-1.5 text-sm font-medium text-gray-300 bg-gray-700 rounded-md hover:bg-gray-600 transition-colors">Tải Catalogue</button>
                              <button onClick={handleSaveCatalogue} disabled={userDecorCatalogue.length === 0} className="px-3 py-1.5 text-sm font-medium text-white bg-purple-600 rounded-md hover:bg-purple-700 disabled:bg-gray-600 disabled:cursor-not-allowed transition-colors">Lưu File</button>
                          </div>
                          <div className={`min-h-[150px] bg-gray-800 border-2 border-dashed rounded-lg p-4 transition-colors ${isDraggingCatalogue ? 'border-purple-400 bg-gray-700' : 'border-gray-600'}`} onDragOver={(e) => { e.preventDefault(); setIsDraggingCatalogue(true); }} onDragLeave={(e) => { e.preventDefault(); setIsDraggingCatalogue(false); }} onDrop={handleCatalogueDecorDrop}>
                              {userDecorCatalogue.length > 0 ? (
                                  <div className="w-full grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 gap-4">
                                      {userDecorCatalogue.map((image) => (
                                          <div key={image.id} className="relative group/decor aspect-square bg-gray-700/50 rounded-md p-1 cursor-pointer" onClick={() => handleToggleCatalogueDecorSelection(image.id)}>
                                              <img src={image.url} alt="Catalogue decor" className="w-full h-full object-contain" />
                                               <div className={`absolute inset-0 rounded-md transition-all duration-300 ${selectedCatalogueDecorIds.includes(image.id) ? 'ring-2 ring-purple-500 ring-inset bg-black/30' : 'bg-black/0 group-hover/decor:bg-black/60'}`}></div>
                                              <div className="absolute top-1 right-1 opacity-0 group-hover/decor:opacity-100 transition-opacity"><button onClick={(e) => { e.stopPropagation(); handleRemoveCatalogueDecor(image.id); }} className="p-1 bg-red-600/80 rounded-full text-white hover:bg-red-500"><CloseIcon className="w-3 h-3" /></button></div>
                                          </div>
                                      ))}
                                      <label htmlFor="catalogue-decor-upload-grid" className="cursor-pointer text-center text-gray-400 hover:text-white transition-colors aspect-square flex flex-col items-center justify-center bg-gray-700/50 rounded-md hover:bg-gray-700"><p className="text-2xl">+</p><p className="text-xs font-medium">Thêm</p></label>
                                  </div>
                              ) : (
                                  <label htmlFor="catalogue-decor-upload-grid" className="cursor-pointer text-center text-gray-400 hover:text-white transition-colors w-full py-10"><p>Kéo thả ảnh để lưu vào catalogue</p></label>
                              )}
                              <input id="catalogue-decor-upload-grid" type="file" accept="image/*" className="hidden" onChange={handleCatalogueDecorUpload} multiple />
                          </div>
                      </div>
                  </div>
               </fieldset>
            </div>

            <div className="bg-gray-800 rounded-lg p-5 border border-purple-500/30 shadow-lg shadow-purple-900/10">
                <div className="flex justify-between items-center mb-3">
                    <div className="flex items-center gap-2">
                        <BookmarkIcon className="w-5 h-5 text-purple-400" />
                        <span className="text-sm font-semibold text-gray-200">Số ảnh còn lại hôm nay</span>
                    </div>
                    <span className="text-sm font-bold text-transparent bg-clip-text bg-gradient-to-r from-purple-400 to-indigo-400">{remainingQuota} / {DAILY_LIMIT} lượt</span>
                </div>
                <div className="w-full bg-gray-700 rounded-full h-3 overflow-hidden">
                    <div 
                        className={`h-full transition-all duration-700 ease-out ${remainingQuota < 100 ? 'bg-red-500' : 'bg-gradient-to-r from-purple-500 via-indigo-500 to-blue-500'}`} 
                        style={{ width: `${100 - usagePercentage}%` }}
                    ></div>
                </div>
                <p className="text-gray-400 text-xs mt-3 text-center italic">Hệ thống cho phép tạo tối đa 4000 ảnh mỗi ngày để đảm bảo tốc độ xử lý tốt nhất.</p>
                {remainingQuota <= 0 && (
                    <div className="bg-red-900/20 border border-red-500/50 p-3 rounded-md mt-4">
                        <p className="text-red-400 text-sm font-bold text-center">Bạn đã sử dụng hết lượt tạo ảnh trong ngày. Vui lòng quay lại vào ngày mai!</p>
                    </div>
                )}
            </div>

            <button
              onClick={handleGenerate}
              disabled={originalImages.length === 0 || isLoading || (workflow === 'background' && !finalStyle) || (workflow === 'decor' && !hasDecorations) || remainingQuota <= 0}
              className="w-full py-5 text-xl font-black text-white bg-gradient-to-br from-purple-600 via-indigo-600 to-blue-600 rounded-xl hover:from-purple-700 hover:to-blue-700 shadow-xl shadow-purple-900/20 transition-all duration-300 disabled:opacity-50 disabled:cursor-not-allowed transform hover:-translate-y-1 active:scale-95 disabled:transform-none"
            >
              {isLoading ? 'ĐANG XỬ LÝ...' : workflow === 'background' ? (originalImages.length > 1 ? `TẠO BỘ ẢNH (${originalImages.length})` : 'TẠO ẢNH NGAY') : 'CẬP NHẬT ẢNH'}
            </button>
          </div>

          <div className="flex flex-col">
            <div className="flex justify-between items-center mb-3">
              <h2 className="text-xl font-semibold text-purple-300">Bộ Sưu Tập Kết Quả</h2>
              <div className="flex gap-2">
                {generatedImages.some(item => item.status === 'error') && !isLoading && (
                  <button 
                    onClick={handleRetryAllFailed} 
                    className="flex items-center gap-2 px-4 py-2 text-sm font-bold text-white bg-red-600 rounded-lg hover:bg-red-500 transition-all shadow-lg shadow-red-900/20"
                  >
                    <ReuseIcon className="w-5 h-5" />
                    Thử lại các ảnh lỗi
                  </button>
                )}
                {generatedImages.filter(item => item.status === 'success').length > 1 && !isLoading && (
                  <button onClick={handleDownloadAll} className="flex items-center gap-2 px-4 py-2 text-sm font-bold text-white bg-green-600 rounded-lg hover:bg-green-500 transition-all shadow-lg shadow-green-900/20"><DownloadIcon className="w-5 h-5" />Tải bộ ảnh</button>
                )}
              </div>
            </div>
            <div className="min-h-[400px] bg-gray-800 border-2 border-gray-700 rounded-xl flex items-center justify-center p-6 shadow-inner">
              {isLoading && generatedImages.length === 0 && (
                  <div className="flex flex-col items-center"><Spinner /><p className="mt-6 text-purple-300 text-lg font-medium animate-pulse">{loadingProgress || "Hệ thống đang sẵn sàng..."}</p></div>
              )}
              {error && generatedImages.length === 0 && <div className="bg-red-900/20 border border-red-500 p-4 rounded-lg text-red-400 text-center font-medium max-w-md">{error}</div>}
              {generatedImages.length > 0 && (
                 <div className="w-full">
                     {isLoading && (<div className="mb-6 flex items-center justify-center space-x-3 bg-purple-900/20 border border-purple-500/30 p-3 rounded-xl animate-pulse"><div className="w-5 h-5 border-3 border-purple-400 border-t-transparent rounded-full animate-spin"></div><span className="text-base font-bold text-purple-200">{loadingProgress}</span></div>)}
                     <div className="grid grid-cols-2 md:grid-cols-2 lg:grid-cols-3 gap-6">
                        {generatedImages.map(image => (<HistoryCard key={image.id} item={image} onUse={handleUseAgain} onDownload={(url) => handleDownload(url)} onZoom={handleZoom} onRetry={handleRetry} />))}
                     </div>
                 </div>
              )}
               {generatedImages.length === 0 && !isLoading && !error && <div className="text-center space-y-3"><div className="w-20 h-20 bg-gray-700/50 rounded-full flex items-center justify-center mx-auto mb-4 text-gray-500"><SparklesIcon className="w-10 h-10" /></div><p className="text-gray-500 text-lg font-medium">Ảnh của bạn sẽ xuất hiện tại đây sau khi tạo</p></div>}
            </div>
          </div>
        </div>
        
        {history.length > 0 && (
          <div className="mt-20">
            <div className="flex items-center justify-center gap-3 mb-8"><div className="h-px bg-gray-700 flex-grow max-w-xs"></div><h2 className="text-3xl font-black text-white">LỊCH SỬ TẠO ẢNH</h2><div className="h-px bg-gray-700 flex-grow max-w-xs"></div></div>
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-6">
              {history.map(item => (<HistoryCard key={item.id} item={item} onUse={handleUseAgain} onDownload={(url) => handleDownload(url)} onZoom={handleZoom} onRetry={handleRetry} />))}
            </div>
          </div>
        )}
      </main>
    </div>
  );
};

export default App;
