import React, { useState, useRef, useEffect, Suspense, useCallback } from 'react';
import { Canvas } from '@react-three/fiber';
import { OrbitControls, Stage, PerspectiveCamera, Environment } from '@react-three/drei';
import { 
  Palette, 
  Layers, 
  Upload, 
  MousePointerClick, 
  Save, 
  Trash2, 
  Info,
  Droplets, 
  Download,
  RotateCcw,
  Loader2,
  X,
  Brush,
  Sticker, 
  Sparkles,
  Scissors,
  Move,
  Eye,
  RotateCw,
  Plus,
  Image as ImageIcon,
  Pipette,
  Zap,
  Rainbow,
  Grid,
  Repeat,
  Compass,
  BoxSelect,
  Hand,
  Undo,
  FlipHorizontal,
  ScanFace,
  Monitor,
  Gamepad2,
  SplitSquareHorizontal,
  Sun,
  Moon,
  Camera,
  History,
  List,
  EyeOff
} from 'lucide-react';
import CarModel, { CarType, MeshMapping, ZoneType, GradientConfig } from './components/Car3DModel';

const PAINT_PALETTE = [
  { name: 'Pure White', hex: '#ffffff' },
  { name: 'Nardo Grey', hex: '#787a7d' },
  { name: 'Coal Black', hex: '#0a0a0a' },
  { name: 'Racing Red', hex: '#dc2626' },
  { name: 'Sunset Orange', hex: '#ea580c' },
  { name: 'Speed Yellow', hex: '#facc15' },
  { name: 'Lime Green', hex: '#65a30d' },
  { name: 'Emerald', hex: '#059669' },
  { name: 'Midnight Blue', hex: '#1e3a8a' },
  { name: 'Electric Blue', hex: '#2563eb' },
  { name: 'Royal Purple', hex: '#7c3aed' },
  { name: 'Hot Pink', hex: '#db2777' },
];

const FINISH_TYPES = [
  { id: 'solid', label: 'Solid', desc: 'Sơn tiêu chuẩn' },
  { id: 'metallic', label: 'Metallic', desc: 'Có hạt kim loại' },
  { id: 'matte', label: 'Matte', desc: 'Nhám hoàn toàn' },
  { id: 'satin', label: 'Satin', desc: 'Bóng mờ sang trọng' },
  { id: 'candy', label: 'Candy', desc: 'Bóng sâu & rực rỡ' },
  { id: 'carbon', label: 'Carbon', desc: 'Sợi carbon' },
];

const ENV_PRESETS = [
    { id: 'city', name: 'Đô thị', icon: <Sun size={14}/> },
    { id: 'studio', name: 'Studio', icon: <BoxSelect size={14}/> },
    { id: 'night', name: 'Ban đêm', icon: <Moon size={14}/> },
    { id: 'warehouse', name: 'Nhà kho', icon: <Grid size={14}/> },
    { id: 'park', name: 'Công viên', icon: <Sparkles size={14}/> },
];

const CAMERA_ANGLES = [
    { id: 'front-left', label: 'Góc 3/4 Trước', azimuth: Math.PI / 4, polar: Math.PI / 2.5 },
    { id: 'side', label: 'Ngang', azimuth: Math.PI / 2, polar: Math.PI / 2 },
    { id: 'rear-right', label: 'Góc 3/4 Sau', azimuth: -Math.PI * 0.75, polar: Math.PI / 2.5 },
    { id: 'top', label: 'Từ trên xuống', azimuth: 0, polar: 0.1 },
    { id: 'wheel', label: 'Mâm xe', azimuth: Math.PI / 2, polar: Math.PI / 1.8 }, // Approximate
];

const ZONES: ZoneType[] = ['Body', 'Glass', 'Rim', 'Trim', 'Light'];

const hasDismissedDemoHint = () => {
  if (typeof window !== 'undefined') {
    return sessionStorage.getItem('dismissDemoHint') === 'true';
  }
  return false;
};

const dismissDemoHint = () => {
  sessionStorage.setItem('dismissDemoHint', 'true');
  const hint = document.getElementById('demo-hint-banner');
  if(hint) hint.style.display = 'none';
};

interface HistoryState {
    zoneColors: Record<ZoneType, string>;
    zoneGradients: Record<string, GradientConfig>;
    meshColorOverrides: Record<string, string>;
    meshGradients: Record<string, GradientConfig>;
    finish: string;
    isPPF: boolean;
    wrapTextureUrl: string | null;
    wrapOffset: { x: number, y: number };
    wrapRotation: number;
    wrapScale: number;
    wrapRepeat: boolean;
    wrapFlipX: boolean;
    wrapOpacity: number;
    wrapAnchorPoint: { x: number, y: number, z: number } | null;
    wrapAnchorNormal: { x: number, y: number, z: number } | null;
    orientationMode: 'auto' | 'top' | 'left' | 'right' | 'front' | 'back';
}

function App() {
  const [carType, setCarType] = useState<CarType>('demo');
  const [activeTab, setActiveTab] = useState<'paint' | 'design'>('paint'); 
  const [paintMode, setPaintMode] = useState<'zone' | 'part'>('zone');
  const [isGradientMode, setIsGradientMode] = useState(false);
  
  // Pending Color State (The color on the "brush")
  const [selectedBrushColor, setSelectedBrushColor] = useState<string>('#ffffff');

  const [gradientConfig, setGradientConfig] = useState<GradientConfig>({
      colorA: '#ff0000',
      colorB: '#0000ff',
      angle: 90,
      type: 'linear' 
  });

  const [zoneColors, setZoneColors] = useState<Record<ZoneType, string>>({
      Body: '#787a7d',
      Glass: '#000000',
      Rim: '#1a1a1a',
      Trim: '#111111',
      Light: '#ffffff'
  });
  
  const [zoneGradients, setZoneGradients] = useState<Record<string, GradientConfig>>({});
  const [meshColorOverrides, setMeshColorOverrides] = useState<Record<string, string>>({});
  const [meshGradients, setMeshGradients] = useState<Record<string, GradientConfig>>({});

  const [finish, setFinish] = useState('metallic');
  const [isPPF, setIsPPF] = useState(false);
  
  const [customModelUrl, setCustomModelUrl] = useState<string | null>(null);
  const [customModelName, setCustomModelName] = useState<string>("");
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [designAssets, setDesignAssets] = useState<string[]>([]); 
  const [wrapTextureUrl, setWrapTextureUrl] = useState<string | null>(null); 
  const [wrapScale, setWrapScale] = useState<number>(1);
  const [wrapOpacity, setWrapOpacity] = useState<number>(1);
  const [wrapOffset, setWrapOffset] = useState<{x:number, y:number}>({x:0, y:0}); // Now acts as fine-tune offset
  const [wrapRotation, setWrapRotation] = useState<number>(0);
  const [wrapRepeat, setWrapRepeat] = useState<boolean>(false);
  const [wrapFlipX, setWrapFlipX] = useState<boolean>(false);

  // New Smart Align State
  const [wrapAnchorPoint, setWrapAnchorPoint] = useState<{x:number, y:number, z:number} | null>(null);
  const [wrapAnchorNormal, setWrapAnchorNormal] = useState<{x:number, y:number, z:number} | null>(null);
  const [orientationMode, setOrientationMode] = useState<'auto' | 'top' | 'left' | 'right' | 'front' | 'back'>('auto');

  const [isExtracting, setIsExtracting] = useState(false);
  const [isDraggingDecal, setIsDraggingDecal] = useState(false);
  const wrapInputRef = useRef<HTMLInputElement>(null);

  const [meshMapping, setMeshMapping] = useState<MeshMapping>({});
  const [selectedMesh, setSelectedMesh] = useState<string | null>(null);

  // NEW FEATURES STATE
  const [envPreset, setEnvPreset] = useState('city');
  const [isComparing, setIsComparing] = useState(false);
  const orbitRef = useRef<any>(null);

  // Auto Rotate State
  const [autoRotate, setAutoRotate] = useState(true);
  const autoRotateTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Joystick State
  const joystickRef = useRef<HTMLDivElement>(null);
  const [isDraggingJoystick, setIsDraggingJoystick] = useState(false);

  const handleInteractionStart = () => {
    if (autoRotateTimer.current) clearTimeout(autoRotateTimer.current);
    setAutoRotate(false);
  };

  const handleInteractionEnd = () => {
    if (autoRotateTimer.current) clearTimeout(autoRotateTimer.current);
    autoRotateTimer.current = setTimeout(() => {
      setAutoRotate(true);
    }, 5000); // 5 seconds delay
  };

  // --- HISTORY SYSTEM ---
  const [history, setHistory] = useState<HistoryState[]>([]);
  // Use a ref to prevent infinite loops during drag/updates when saving history
  const isUndoing = useRef(false);

  const saveHistory = useCallback(() => {
    if (isUndoing.current) return;
    const currentState: HistoryState = {
        zoneColors, zoneGradients, meshColorOverrides, meshGradients, finish, isPPF,
        wrapTextureUrl, wrapOffset, wrapRotation, wrapScale, wrapRepeat, wrapFlipX, wrapOpacity,
        wrapAnchorPoint, wrapAnchorNormal, orientationMode
    };
    setHistory(prev => {
        const newHistory = [...prev, currentState];
        // Limit history size to 20
        if (newHistory.length > 20) return newHistory.slice(newHistory.length - 20);
        return newHistory;
    });
  }, [zoneColors, zoneGradients, meshColorOverrides, meshGradients, finish, isPPF, wrapTextureUrl, wrapOffset, wrapRotation, wrapScale, wrapRepeat, wrapFlipX, wrapOpacity, wrapAnchorPoint, wrapAnchorNormal, orientationMode]);

  const handleUndo = () => {
      if (history.length === 0) return;
      isUndoing.current = true;
      
      const previousState = history[history.length - 1];
      const remainingHistory = history.slice(0, history.length - 1);
      
      setZoneColors(previousState.zoneColors);
      setZoneGradients(previousState.zoneGradients);
      setMeshColorOverrides(previousState.meshColorOverrides);
      setMeshGradients(previousState.meshGradients);
      setFinish(previousState.finish);
      setIsPPF(previousState.isPPF);
      setWrapTextureUrl(previousState.wrapTextureUrl);
      setWrapOffset(previousState.wrapOffset);
      setWrapRotation(previousState.wrapRotation);
      setWrapScale(previousState.wrapScale);
      setWrapRepeat(previousState.wrapRepeat);
      setWrapFlipX(previousState.wrapFlipX);
      setWrapOpacity(previousState.wrapOpacity);
      setWrapAnchorPoint(previousState.wrapAnchorPoint);
      setWrapAnchorNormal(previousState.wrapAnchorNormal);
      setOrientationMode(previousState.orientationMode);

      setHistory(remainingHistory);
      
      // Allow new history saves after a brief timeout to let state settle
      setTimeout(() => { isUndoing.current = false; }, 100);
  };

  // Helper wrapper to save history before making a change
  const performChange = (action: () => void) => {
      saveHistory();
      action();
  };

  useEffect(() => {
    if (customModelName) {
        const savedMapping = localStorage.getItem(`mapping_${customModelName}`);
        if (savedMapping) setMeshMapping(JSON.parse(savedMapping));
        else setMeshMapping({});
        setMeshColorOverrides({}); setMeshGradients({}); setZoneGradients({});
    }
  }, [customModelName]);

  const handleBrushColorSelect = (hex: string) => {
      setSelectedBrushColor(hex);
      if (isGradientMode) {
           setGradientConfig(prev => ({ ...prev, colorA: hex }));
      }
  };

  const handleMeshClickToPaint = (meshName: string) => {
      if (activeTab !== 'paint') {
          setSelectedMesh(meshName);
          return;
      }

      performChange(() => {
          setSelectedMesh(meshName);
          
          if (paintMode === 'part') {
              if (isGradientMode) {
                  setMeshGradients(prev => ({ ...prev, [meshName]: gradientConfig }));
                  const newColors = { ...meshColorOverrides }; 
                  delete newColors[meshName]; 
                  setMeshColorOverrides(newColors);
              } else {
                  setMeshColorOverrides(prev => ({ ...prev, [meshName]: selectedBrushColor }));
                  const newGradients = { ...meshGradients }; 
                  delete newGradients[meshName]; 
                  setMeshGradients(newGradients);
              }
          } else {
              let targetZone: ZoneType = 'Body';
              if (meshMapping[meshName]) {
                  targetZone = meshMapping[meshName];
              } else {
                   const lowerName = meshName.toLowerCase();
                   if (lowerName.includes('glass') || lowerName.includes('window')) targetZone = 'Glass';
                   else if (lowerName.includes('rim') || lowerName.includes('wheel')) targetZone = 'Rim';
                   else if (lowerName.includes('light')) targetZone = 'Light';
                   else if (lowerName.includes('trim') || lowerName.includes('grill')) targetZone = 'Trim';
                   else targetZone = 'Body';
              }

              if (isGradientMode) {
                  setZoneGradients(prev => ({ ...prev, [targetZone]: gradientConfig }));
              } else {
                  setZoneColors(prev => ({ ...prev, [targetZone]: selectedBrushColor }));
                  const newZoneGradients = { ...zoneGradients }; 
                  delete newZoneGradients[targetZone]; 
                  setZoneGradients(newZoneGradients);
              }
          }
      });
  };

  // --- JOYSTICK LOGIC ---
  const updateJoystickAngle = useCallback((clientX: number, clientY: number) => {
      if (!joystickRef.current) return;
      const rect = joystickRef.current.getBoundingClientRect();
      const centerX = rect.left + rect.width / 2;
      const centerY = rect.top + rect.height / 2;
      const deltaX = clientX - centerX;
      const deltaY = clientY - centerY;
      
      let angleDeg = Math.atan2(deltaY, deltaX) * (180 / Math.PI);
      if (angleDeg < 0) angleDeg += 360;
      
      setGradientConfig(prev => ({ ...prev, angle: Math.round(angleDeg) }));
  }, []);

  const handleJoystickDown = (e: React.PointerEvent) => {
      setIsDraggingJoystick(true);
      saveHistory(); // Save before dragging
      (e.target as Element).setPointerCapture(e.pointerId);
      updateJoystickAngle(e.clientX, e.clientY);
  };

  const handleJoystickMove = (e: React.PointerEvent) => {
      if (isDraggingJoystick) {
          updateJoystickAngle(e.clientX, e.clientY);
      }
  };

  const handleJoystickUp = (e: React.PointerEvent) => {
      setIsDraggingJoystick(false);
      (e.target as Element).releasePointerCapture(e.pointerId);
  };

  // --- CAMERA CONTROLS ---
  const handleSetCamera = (azimuth: number, polar: number) => {
      if(orbitRef.current) {
          orbitRef.current.setAzimuthalAngle(azimuth);
          orbitRef.current.setPolarAngle(polar);
      }
  };

  const saveMapping = () => { if (customModelName) { localStorage.setItem(`mapping_${customModelName}`, JSON.stringify(meshMapping)); alert(`Đã lưu cấu hình vùng cho xe: ${customModelName}`); } };
  const clearMapping = () => { if(window.confirm("Reset toàn bộ màu và thiết lập vùng?")) { performChange(() => { setMeshMapping({}); setMeshColorOverrides({}); setMeshGradients({}); setZoneGradients({}); }); localStorage.removeItem(`mapping_${customModelName}`); } };

  const handleFileUpload = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) {
      if (customModelUrl) URL.revokeObjectURL(customModelUrl);
      const url = URL.createObjectURL(file);
      setCustomModelUrl(url); setCustomModelName(file.name); setCarType('custom'); setSelectedMesh(null); event.target.value = '';
    }
  };

  const handleWrapUpload = (event: React.ChangeEvent<HTMLInputElement>) => {
      const files = event.target.files;
      if (files && files.length > 0) {
          const newAssets: string[] = [];
          Array.from(files).forEach((file) => { const url = URL.createObjectURL(file as Blob); newAssets.push(url); });
          setDesignAssets(prev => [...prev, ...newAssets]);
          if (newAssets.length > 0) handleSelectAsset(newAssets[0]);
          event.target.value = '';
      }
  };

  const handleSelectAsset = (url: string) => {
      performChange(() => {
          setWrapOffset({x:0, y:0}); 
          setWrapScale(0.15); // Reduced from 0.3 to 0.15 to avoid covering whole car on load
          setWrapRotation(0); 
          setWrapOpacity(1); 
          setWrapTextureUrl(url);
          setWrapRepeat(false);
          setWrapFlipX(false);
          setOrientationMode('auto');
          // Initialize default anchor (top) if not set, or let drag set it
          if (!wrapAnchorPoint) {
              setWrapAnchorPoint({x: 0, y: 1, z: 0});
              setWrapAnchorNormal({x: 0, y: 1, z: 0});
          }
      });
  };

  const handleRemoveAsset = (urlToRemove: string, e: React.MouseEvent) => {
      e.stopPropagation();
      performChange(() => {
          setDesignAssets(prev => prev.filter(url => url !== urlToRemove));
          if (wrapTextureUrl === urlToRemove) setWrapTextureUrl(null);
      });
      URL.revokeObjectURL(urlToRemove);
  };

  // Handle setting explicit orientation
  const handleSetOrientation = (mode: 'auto' | 'top' | 'left' | 'right' | 'front' | 'back') => {
      performChange(() => {
          setOrientationMode(mode);
          // Immediately set the normal to the fixed value
          if (mode !== 'auto') {
              let newNormal = { x: 0, y: 1, z: 0 };
              switch(mode) {
                  case 'top': newNormal = { x: 0, y: 1, z: 0 }; break;
                  // SWAPPED LOGIC: Since user reported Left/Right misidentified as Front/Back
                  // We swap the axes. X became Z, Z became X (roughly).
                  case 'left': newNormal = { x: 0, y: 0, z: 1 }; break; // Was x: 1
                  case 'right': newNormal = { x: 0, y: 0, z: -1 }; break; // Was x: -1
                  case 'front': newNormal = { x: 1, y: 0, z: 0 }; break; // Was z: 1
                  case 'back': newNormal = { x: -1, y: 0, z: 0 }; break; // Was z: -1
              }
              setWrapAnchorNormal(newNormal);
          }
      });
  };

  const handleRemoveModel = () => { if (customModelUrl) URL.revokeObjectURL(customModelUrl); setCustomModelUrl(null); setCustomModelName(""); setCarType('demo'); setMeshMapping({}); setMeshColorOverrides({}); setSelectedMesh(null); };

  const handleGroupPaint = (meshNames: string[]) => { performChange(() => setMeshMapping(prev => { const next = { ...prev }; meshNames.forEach(name => { next[name] = 'Body'; /* Simplified for group assignment */ }); return next; })); };

  return (
    <div className="flex h-screen bg-black text-white overflow-hidden font-sans">
      <div className="flex-1 relative bg-gradient-to-b from-gray-900 to-black cursor-crosshair" onContextMenu={(e) => e.preventDefault()}>
        {/* TOP BAR */}
        <div className="absolute top-0 left-0 right-0 p-6 flex justify-between items-start z-10 pointer-events-none">
            <div><h1 className="text-2xl font-display font-bold tracking-wider text-white">AUTOVISION <span className="text-brand-500">PRO</span></h1><p className="text-xs text-gray-400 mt-1">AI-Powered 3D Visualization</p></div>
            <div className="flex items-center gap-3 pointer-events-auto">
                 {/* COMPARE BUTTON */}
                 <button 
                    onPointerDown={() => setIsComparing(true)}
                    onPointerUp={() => setIsComparing(false)}
                    onPointerLeave={() => setIsComparing(false)}
                    className="flex items-center gap-2 px-4 py-2 rounded-lg border border-brand-500 bg-brand-900/20 text-brand-500 font-bold hover:bg-brand-900/40 transition-all select-none active:scale-95 shadow-[0_0_15px_rgba(239,68,68,0.3)]"
                 >
                    <SplitSquareHorizontal size={16} /> 
                    {isComparing ? 'ĐANG SO SÁNH' : 'NHẤN GIỮ ĐỂ SO SÁNH'}
                 </button>

                 {/* UNDO BUTTON */}
                 <button 
                    onClick={handleUndo} 
                    disabled={history.length === 0}
                    className={`flex items-center gap-2 px-3 py-2 rounded-lg border text-xs font-bold transition-all ${history.length > 0 ? 'bg-gray-800 border-gray-600 hover:bg-gray-700 text-white' : 'bg-transparent border-gray-800 text-gray-600 cursor-not-allowed'}`}
                 >
                    <History size={16} /> <span className="hidden sm:inline">Hoàn tác ({history.length})</span>
                 </button>
                 {!customModelUrl && !hasDismissedDemoHint() && ( <div id="demo-hint-banner" className="bg-black/60 backdrop-blur px-4 py-2 rounded-lg border border-gray-700 flex items-center gap-3"><Info size={16} className="text-brand-500"/><p className="text-gray-300 text-xs">Đang hiển thị chế độ Demo. Tải file GLB để trải nghiệm đầy đủ.</p><button onClick={dismissDemoHint} className="text-gray-500 hover:text-white"><X size={14} /></button></div> )}
            </div>
        </div>

        {/* ACTIVE STATUS PANEL */}
        {carType === 'custom' && !isComparing && (
            <div className="absolute top-24 left-6 z-20 bg-black/80 backdrop-blur border border-brand-500 rounded-lg p-4 shadow-2xl w-72 animate-fade-in pointer-events-none">
                <div className="flex items-center gap-2 mb-2 text-brand-500 font-bold border-b border-gray-700 pb-2"><Brush size={16}/> <span className="text-sm uppercase">Trạng Thái Sơn</span></div>
                <div className="flex justify-between items-center mb-3"><span className="text-xs text-gray-400">Chế độ:</span><span className={`text-xs font-bold px-2 py-1 rounded ${paintMode === 'zone' ? 'bg-blue-900 text-blue-200' : 'bg-green-900 text-green-200'}`}>{paintMode === 'zone' ? 'Sơn Theo Nhóm' : 'Sơn Chi Tiết'}</span></div>
                
                {/* Active Paint Status */}
                {activeTab === 'paint' && (
                    <div className="mb-2 bg-gray-800 p-2 rounded border border-gray-600">
                        <span className="text-[10px] text-gray-400 block mb-1">Màu đang chọn (Click lên xe để tô):</span>
                        <div className="flex items-center gap-2">
                             <div className="w-6 h-6 rounded-full border border-white shadow-sm" style={{ background: isGradientMode ? `linear-gradient(to right, ${gradientConfig.colorA}, ${gradientConfig.colorB})` : selectedBrushColor }} />
                             <span className="text-xs font-bold">{isGradientMode ? 'Gradient' : selectedBrushColor}</span>
                        </div>
                    </div>
                )}
                
                {selectedMesh && ( <div className="bg-gray-800 rounded p-2 mt-2 border border-gray-600 shadow-[0_0_10px_rgba(255,255,255,0.1)]"><span className="text-[10px] text-gray-500 uppercase flex items-center gap-1"><MousePointerClick size={10}/> Đang chọn</span><div className="font-mono font-bold text-white truncate text-xs mt-1">{selectedMesh}</div></div> )}
            </div>
        )}

        {/* LOADING INDICATOR */}
        {isExtracting && ( <div className="absolute inset-0 flex items-center justify-center bg-black/80 z-50 pointer-events-none"><div className="text-center"><Sparkles className="animate-pulse text-brand-500 mx-auto mb-4" size={48} /><h3 className="text-xl font-display font-bold text-white">AI PATTERN EXTRACTION</h3><p className="text-gray-400 text-sm mt-2">Đang phân tích và tách nền mẫu thiết kế...</p></div></div> )}

        {/* CAMERA PRESETS BAR */}
        <div className="absolute bottom-6 left-1/2 transform -translate-x-1/2 z-20 flex gap-2 bg-black/60 backdrop-blur p-2 rounded-full border border-gray-700 shadow-xl pointer-events-auto">
            {CAMERA_ANGLES.map(cam => (
                <button 
                    key={cam.id}
                    onClick={() => handleSetCamera(cam.azimuth, cam.polar)}
                    className="p-2 rounded-full hover:bg-gray-700 text-gray-400 hover:text-white transition-colors tooltip group relative"
                >
                    <Camera size={18} />
                    <span className="absolute -top-10 left-1/2 transform -translate-x-1/2 bg-black text-white text-[10px] px-2 py-1 rounded opacity-0 group-hover:opacity-100 transition-opacity whitespace-nowrap">{cam.label}</span>
                </button>
            ))}
        </div>

        <Canvas shadows dpr={[1, 2]} onPointerMissed={() => setSelectedMesh(null)} onPointerDown={handleInteractionStart} onPointerUp={handleInteractionEnd}>
          <PerspectiveCamera makeDefault position={[4, 2, 5]} fov={45} />
          {/* @ts-ignore */}
          <Environment preset={envPreset} background={false} blur={0.5} />
          {/* @ts-ignore */}
          <ambientLight intensity={0.4} />
          {/* @ts-ignore */}
          <spotLight position={[10, 15, 10]} angle={0.25} penumbra={1} intensity={1.5} castShadow />
          {/* @ts-ignore */}
          <spotLight position={[-10, 5, -10]} angle={0.25} penumbra={1} intensity={1} />
          <Suspense fallback={null}>
            <Stage environment={null} intensity={0.5} adjustCamera={false}>
              <CarModel 
                modelType={carType} 
                zoneColors={zoneColors}
                zoneGradients={zoneGradients}
                meshColorOverrides={meshColorOverrides}
                meshGradients={meshGradients}
                finish={finish} 
                isPPF={isPPF} 
                wrapTextureUrl={wrapTextureUrl}
                wrapMode={wrapRepeat ? 'pattern' : 'decal'}
                wrapScale={wrapScale}
                wrapOpacity={wrapOpacity}
                wrapOffset={wrapOffset}
                wrapRotation={wrapRotation}
                wrapRepeat={wrapRepeat}
                wrapFlipX={wrapFlipX}
                // DYNAMIC PROPS
                wrapAnchorPoint={wrapAnchorPoint}
                wrapAnchorNormal={wrapAnchorNormal}
                onWrapAnchorChange={(p, n) => {
                    setWrapAnchorPoint(p);
                    // Only update normal if in AUTO mode
                    if (orientationMode === 'auto') {
                        setWrapAnchorNormal(n);
                    }
                }}

                customModelUrl={customModelUrl}
                meshMapping={meshMapping}
                onMeshClick={handleMeshClickToPaint}
                onGroupApply={handleGroupPaint}
                highlightedMeshName={selectedMesh}
                onDragStart={() => {
                    handleInteractionStart();
                    // Save history BEFORE starting drag so we can undo the drag later
                    saveHistory();
                    setIsDraggingDecal(true);
                }}
                onDragEnd={() => {
                    handleInteractionEnd();
                    setIsDraggingDecal(false);
                }}
                activeTab={activeTab}
                isComparing={isComparing}
              />
            </Stage>
          </Suspense>
          <OrbitControls 
            ref={orbitRef}
            autoRotate={!selectedMesh && !isDraggingDecal && autoRotate} 
            autoRotateSpeed={0.5} 
            enablePan={false} 
            minPolarAngle={0} 
            maxPolarAngle={Math.PI / 1.85}
            // Only allow orbit if we are NOT dragging the decal
            enabled={!isDraggingDecal}
            onStart={handleInteractionStart}
            onEnd={handleInteractionEnd}
          />
        </Canvas>
      </div>

      <div className="w-80 bg-dark-800 border-l border-gray-800 flex flex-col h-full shadow-2xl z-20">
        <div className="p-4 border-b border-gray-800">
            <h3 className="text-xs font-bold text-gray-500 uppercase tracking-wider mb-3 flex items-center gap-2"><Layers size={14}/> File Nguồn</h3>
            {!customModelUrl ? (
                <div className="relative group">
                    <input type="file" accept=".glb,.gltf" ref={fileInputRef} onChange={handleFileUpload} className="hidden" />
                    <button onClick={() => fileInputRef.current?.click()} className="w-full py-8 border border-dashed border-gray-600 rounded-lg hover:border-brand-500 hover:bg-brand-900/10 transition-all flex flex-col items-center gap-2 group"><Upload size={24} className="text-gray-400 group-hover:text-brand-500"/><span className="text-sm font-medium text-gray-300">Tải lên file .GLB</span></button>
                </div>
            ) : (
                <div className="bg-gray-800 rounded-lg p-3 border border-gray-700">
                    <div className="flex justify-between items-center mb-2"><span className="text-xs font-bold text-white truncate max-w-[150px]">{customModelName}</span><button onClick={handleRemoveModel} className="text-gray-500 hover:text-red-500"><Trash2 size={14}/></button></div>
                    <div className="flex bg-black rounded p-1 mb-3"><button onClick={() => setPaintMode('zone')} className={`flex-1 text-[10px] font-bold py-1.5 rounded transition-colors ${paintMode === 'zone' ? 'bg-gray-700 text-white shadow' : 'text-gray-500 hover:text-gray-300'}`}>NHÓM (ZONE)</button><button onClick={() => setPaintMode('part')} className={`flex-1 text-[10px] font-bold py-1.5 rounded transition-colors ${paintMode === 'part' ? 'bg-brand-600 text-white shadow' : 'text-gray-500 hover:text-gray-300'}`}>CHI TIẾT (PART)</button></div>
                    <div className="mt-3 pt-3 border-t border-gray-700 flex gap-2"><button onClick={saveMapping} className="flex-1 bg-blue-900/50 hover:bg-blue-800 border border-blue-800 text-blue-200 text-[10px] py-1.5 rounded flex items-center justify-center gap-1"><Save size={10}/> Lưu</button><button onClick={clearMapping} className="flex-1 bg-red-900/30 hover:bg-red-900 border border-red-900 text-red-300 text-[10px] py-1.5 rounded flex items-center justify-center gap-1"><RotateCcw size={10}/> Reset</button></div>
                </div>
            )}
            
            {/* ENVIRONMENT SWITCHER */}
            <div className="mt-4 pt-4 border-t border-gray-800">
                 <h3 className="text-xs font-bold text-gray-500 uppercase tracking-wider mb-2 flex items-center gap-2"><Sun size={14}/> Môi trường (Lighting)</h3>
                 <div className="grid grid-cols-5 gap-1">
                     {ENV_PRESETS.map(env => (
                         <button 
                             key={env.id} 
                             onClick={() => setEnvPreset(env.id)}
                             title={env.name}
                             className={`p-2 rounded flex items-center justify-center transition-all ${envPreset === env.id ? 'bg-brand-500 text-white shadow-lg' : 'bg-gray-800 text-gray-500 hover:bg-gray-700 hover:text-white'}`}
                         >
                             {env.icon}
                         </button>
                     ))}
                 </div>
            </div>
        </div>

        <div className="flex border-b border-gray-800">
            <button onClick={() => setActiveTab('paint')} className={`flex-1 py-3 text-xs font-bold flex items-center justify-center gap-2 border-b-2 transition-colors ${activeTab === 'paint' ? 'border-brand-500 text-white bg-gray-900' : 'border-transparent text-gray-500 hover:text-gray-300'}`}><Palette size={14} /> PAINT STUDIO</button>
            <button onClick={() => setActiveTab('design')} className={`flex-1 py-3 text-xs font-bold flex items-center justify-center gap-2 border-b-2 transition-colors ${activeTab === 'design' ? 'border-brand-500 text-white bg-gray-900' : 'border-transparent text-gray-500 hover:text-gray-300'}`}><Sticker size={14} /> DESIGN LAB</button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-6 scrollbar-hide">
            {activeTab === 'paint' ? (
                /* ... (Keep Paint Tab Logic unchanged) ... */
                <>
                     <div className="flex items-center justify-between"><h3 className="text-xs font-bold text-gray-500 uppercase tracking-wider flex items-center gap-2"><Palette size={14}/> Bảng Màu</h3><button onClick={() => setIsGradientMode(!isGradientMode)} className={`text-[10px] px-2 py-1 rounded border ${isGradientMode ? 'bg-purple-900 border-purple-500 text-purple-200' : 'bg-gray-800 border-gray-700 text-gray-400'}`}>Gradient Mode</button></div>
                    {isGradientMode ? (
                        <div className="bg-gray-900 p-3 rounded border border-purple-900/50 space-y-3 animate-fade-in">
                            <div className="flex gap-1 bg-black p-1 rounded mb-2"><button onClick={() => performChange(() => setGradientConfig(p => ({...p, type: 'linear'})))} className={`flex-1 text-[9px] py-1 rounded flex items-center justify-center gap-1 ${gradientConfig.type === 'linear' ? 'bg-purple-600 text-white' : 'text-gray-500 hover:text-white'}`}><Zap size={10}/> Linear</button><button onClick={() => performChange(() => setGradientConfig(p => ({...p, type: 'iridescent'})))} className={`flex-1 text-[9px] py-1 rounded flex items-center justify-center gap-1 ${gradientConfig.type === 'iridescent' ? 'bg-indigo-600 text-white' : 'text-gray-500 hover:text-white'}`}><Rainbow size={10}/> Iridescent</button></div>
                            <div className="flex gap-2"><div className="flex-1"><label className="text-[10px] text-gray-400 mb-1 block">Màu A</label><input type="color" value={gradientConfig.colorA} onChange={(e) => setGradientConfig(p => ({...p, colorA: e.target.value}))} className="w-full h-8 rounded cursor-pointer"/></div><div className="flex-1"><label className="text-[10px] text-gray-400 mb-1 block">Màu B</label><input type="color" value={gradientConfig.colorB} onChange={(e) => setGradientConfig(p => ({...p, colorB: e.target.value}))} className="w-full h-8 rounded cursor-pointer"/></div></div>
                            {gradientConfig.type === 'linear' && ( 
                                <div className="mt-3">
                                    <label className="text-[10px] text-gray-400 mb-2 flex items-center gap-2"><Gamepad2 size={12}/> Điều chỉnh góc độ ({gradientConfig.angle}°)</label>
                                    <div className="flex justify-center bg-black/40 rounded-lg p-3 border border-gray-800">
                                        <div 
                                            ref={joystickRef}
                                            onPointerDown={handleJoystickDown}
                                            onPointerMove={handleJoystickMove}
                                            onPointerUp={handleJoystickUp}
                                            onPointerLeave={handleJoystickUp}
                                            className="w-16 h-16 rounded-full bg-gray-800 border-2 border-gray-600 relative cursor-crosshair shadow-inner"
                                        >
                                            {/* Center Point */}
                                            <div className="absolute top-1/2 left-1/2 w-1 h-1 bg-gray-500 rounded-full transform -translate-x-1/2 -translate-y-1/2 opacity-50" />
                                            {/* Knob */}
                                            <div 
                                                className="absolute w-4 h-4 bg-purple-500 rounded-full shadow-lg border border-white transform -translate-x-1/2 -translate-y-1/2 transition-transform duration-75"
                                                style={{
                                                    top: '50%',
                                                    left: '50%',
                                                    transform: `translate(calc(-50% + ${Math.cos(gradientConfig.angle * Math.PI / 180) * 24}px), calc(-50% + ${Math.sin(gradientConfig.angle * Math.PI / 180) * 24}px))`
                                                }}
                                            />
                                            {/* Line */}
                                            <div 
                                                className="absolute top-1/2 left-1/2 h-0.5 bg-purple-500/50 origin-left"
                                                style={{
                                                    width: '24px',
                                                    transform: `rotate(${gradientConfig.angle}deg)`
                                                }}
                                            />
                                        </div>
                                    </div>
                                </div> 
                            )}
                            {/* NOTE: We remove the 'Apply' button because now we click the car to apply */}
                            <div className="text-[10px] text-center text-gray-400 italic mt-2">Chọn màu rồi click lên xe để tô</div>
                        </div>
                    ) : (
                        <div className="grid grid-cols-4 gap-3 animate-fade-in">
                            {PAINT_PALETTE.map((c) => ( 
                                <button 
                                    key={c.name} 
                                    onClick={() => handleBrushColorSelect(c.hex)} 
                                    className={`group relative w-full pt-[100%] rounded-full shadow-inner transition-transform hover:scale-105 ${selectedBrushColor === c.hex ? 'ring-2 ring-white ring-offset-2 ring-offset-black' : ''}`}
                                    style={{ background: c.hex }} 
                                    title={c.name}
                                >
                                    <div className="absolute inset-0 rounded-full bg-gradient-to-tr from-black/20 to-white/30 pointer-events-none"/>
                                </button> 
                            ))}
                            {/* NEW: CUSTOM COLOR PICKER BUTTON */}
                            <label className={`group relative w-full pt-[100%] rounded-full shadow-inner transition-transform hover:scale-105 cursor-pointer overflow-hidden ${!PAINT_PALETTE.some(p => p.hex === selectedBrushColor) ? 'ring-2 ring-white ring-offset-2 ring-offset-black' : ''}`}>
                                <div className="absolute inset-0 bg-[conic-gradient(from_0deg,red,yellow,lime,aqua,blue,magenta,red)]" />
                                <div className="absolute inset-0 bg-gradient-to-tr from-black/20 to-white/30 pointer-events-none"/>
                                <div className="absolute inset-0 flex items-center justify-center bg-black/20 group-hover:bg-transparent transition-colors">
                                    <Pipette size={16} className="text-white drop-shadow-md" />
                                </div>
                                <input 
                                    type="color" 
                                    className="absolute inset-0 opacity-0 cursor-pointer" 
                                    value={selectedBrushColor}
                                    onChange={(e) => handleBrushColorSelect(e.target.value)}
                                />
                            </label>
                        </div>
                    )}
                    <div><h3 className="text-xs font-bold text-gray-500 uppercase tracking-wider mb-3 flex items-center gap-2"><Droplets size={14}/> Chất liệu</h3><div className="space-y-2">{FINISH_TYPES.map((f) => ( <button key={f.id} onClick={() => performChange(() => setFinish(f.id))} className={`w-full flex items-center justify-between px-3 py-2.5 rounded border transition-all ${finish === f.id ? 'bg-white text-black border-white shadow-lg scale-[1.02]' : 'bg-transparent text-gray-400 border-gray-700 hover:border-gray-500 hover:bg-gray-800'}`}><span className="text-xs font-bold uppercase">{f.label}</span><span className="text-[10px] opacity-70">{f.desc}</span></button> ))}</div></div>
                </>
            ) : (
                <div className="space-y-6 animate-fade-in">
                    {/* LAYER STACK UI (VISUAL ONLY FOR NOW) */}
                    {wrapTextureUrl && (
                        <div className="bg-gray-800/50 p-3 rounded border border-gray-700 mb-4">
                            <h3 className="text-xs font-bold text-gray-400 uppercase tracking-wider mb-2 flex items-center gap-2"><List size={14}/> Layers (Lớp dán)</h3>
                            <div className="flex items-center gap-2 p-2 bg-gray-700 rounded border border-gray-600">
                                <img src={wrapTextureUrl} className="w-8 h-8 rounded bg-black/50 object-cover" alt="Layer 1"/>
                                <div className="flex-1 min-w-0">
                                    <div className="text-[10px] font-bold text-white truncate">Active Decal Layer</div>
                                    <div className="text-[9px] text-gray-400">Normal • {Math.round(wrapOpacity * 100)}%</div>
                                </div>
                                <button className="text-gray-400 hover:text-white"><Eye size={14}/></button>
                            </div>
                        </div>
                    )}

                    <div className="bg-gray-900 border border-gray-700 rounded-lg p-4">
                        <h3 className="text-xs font-bold text-gray-400 uppercase tracking-wider mb-3 flex items-center gap-2"><ImageIcon size={14}/> Thư viện thiết kế</h3>
                        <div className="grid grid-cols-3 gap-2 mb-3">
                            <button onClick={() => wrapInputRef.current?.click()} className="aspect-square rounded border border-dashed border-gray-600 bg-black/40 flex flex-col items-center justify-center cursor-pointer hover:border-brand-500 hover:bg-brand-900/10 text-gray-500 hover:text-brand-500"><Plus size={20} /><span className="text-[9px] mt-1 font-bold">ADD NEW</span></button>
                            {designAssets.map((url, idx) => (
                                <div key={idx} onClick={() => handleSelectAsset(url)} className={`relative aspect-square rounded overflow-hidden cursor-pointer border-2 transition-all group ${wrapTextureUrl === url ? 'border-brand-500 shadow-lg shadow-brand-500/20' : 'border-transparent hover:border-gray-500'}`}>
                                    <img src={url} alt={`Asset ${idx}`} className="w-full h-full object-cover"/>
                                    {wrapTextureUrl === url && (<div className="absolute inset-0 bg-brand-500/20 flex items-center justify-center"><div className="w-2 h-2 bg-white rounded-full shadow-sm"></div></div>)}
                                    <button onClick={(e) => handleRemoveAsset(url, e)} className="absolute top-1 right-1 bg-black/70 text-white rounded-full p-0.5 opacity-0 group-hover:opacity-100 hover:bg-red-600 transition-all"><X size={10} /></button>
                                </div>
                            ))}
                        </div>
                        <input type="file" accept="image/*" multiple ref={wrapInputRef} onChange={handleWrapUpload} className="hidden" />
                    </div>

                    {wrapTextureUrl && (
                        <div>
                            <div className="flex items-center justify-between mb-3">
                                <h3 className="text-xs font-bold text-gray-400 uppercase tracking-wider flex items-center gap-2"><Sticker size={14}/> Tùy chỉnh</h3>
                                {isDraggingDecal ? (
                                    <div className="text-[10px] bg-yellow-900/30 text-yellow-400 px-2 py-1 rounded border border-yellow-800 flex items-center gap-1 animate-pulse">
                                        <Hand size={10}/> Đang di chuyển...
                                    </div>
                                ) : (
                                    <div className="text-[10px] bg-blue-900/30 text-blue-400 px-2 py-1 rounded border border-blue-800 flex items-center gap-1">
                                        <Hand size={10}/> Kéo thả trực tiếp trên xe
                                    </div>
                                )}
                            </div>
                            
                            <div className="space-y-4">
                                <div className="bg-gray-800 p-3 rounded border border-gray-700">
                                     <div className="flex items-center justify-between mb-3 border-b border-gray-700 pb-2">
                                        <span className="text-[10px] text-gray-400 font-bold flex items-center gap-1"><Repeat size={10}/> Lặp lại (Wrap Mode)</span>
                                        <button onClick={() => performChange(() => setWrapRepeat(!wrapRepeat))} className={`w-8 h-4 rounded-full p-0.5 transition-colors ${wrapRepeat ? 'bg-green-500' : 'bg-gray-600'}`}>
                                            <div className={`w-3 h-3 rounded-full bg-white shadow-sm transform transition-transform ${wrapRepeat ? 'translate-x-4' : 'translate-x-0'}`} />
                                        </button>
                                     </div>
                                     
                                     {!wrapRepeat && (
                                         <div className="mb-2">
                                            {/* MANUAL ORIENTATION BUTTONS RESTORED */}
                                            <div className="text-[10px] text-gray-500 mb-2 flex items-center gap-1">
                                                <Compass size={10}/> Góc dán (Mặt chiếu)
                                            </div>
                                            <div className="grid grid-cols-3 gap-2 mb-2">
                                                 <button onClick={() => handleSetOrientation('top')} className={`text-[10px] py-1.5 rounded border transition-colors ${orientationMode === 'top' ? 'bg-blue-900 border-blue-500 text-white' : 'bg-gray-800 border-gray-700 text-gray-400 hover:bg-gray-700'}`}>Nóc (Top)</button>
                                                 <button onClick={() => handleSetOrientation('left')} className={`text-[10px] py-1.5 rounded border transition-colors ${orientationMode === 'left' ? 'bg-blue-900 border-blue-500 text-white' : 'bg-gray-800 border-gray-700 text-gray-400 hover:bg-gray-700'}`}>Trái (Left)</button>
                                                 <button onClick={() => handleSetOrientation('right')} className={`text-[10px] py-1.5 rounded border transition-colors ${orientationMode === 'right' ? 'bg-blue-900 border-blue-500 text-white' : 'bg-gray-800 border-gray-700 text-gray-400 hover:bg-gray-700'}`}>Phải (Right)</button>
                                            </div>
                                            <div className="grid grid-cols-3 gap-2 mb-2">
                                                 <button onClick={() => handleSetOrientation('front')} className={`text-[10px] py-1.5 rounded border transition-colors ${orientationMode === 'front' ? 'bg-blue-900 border-blue-500 text-white' : 'bg-gray-800 border-gray-700 text-gray-400 hover:bg-gray-700'}`}>Mũi (Front)</button>
                                                 <button onClick={() => handleSetOrientation('back')} className={`text-[10px] py-1.5 rounded border transition-colors ${orientationMode === 'back' ? 'bg-blue-900 border-blue-500 text-white' : 'bg-gray-800 border-gray-700 text-gray-400 hover:bg-gray-700'}`}>Đuôi (Back)</button>
                                                 <button onClick={() => handleSetOrientation('auto')} className={`text-[10px] py-1.5 rounded border transition-colors flex items-center justify-center gap-1 ${orientationMode === 'auto' ? 'bg-brand-900 border-brand-500 text-white' : 'bg-gray-800 border-gray-700 text-gray-400 hover:bg-gray-700'}`}>
                                                    <ScanFace size={10}/> Tự động
                                                 </button>
                                            </div>
                                            
                                            {orientationMode === 'auto' && (
                                                <div className="p-2 bg-black/40 rounded border border-dashed border-gray-700 text-[9px] text-gray-500 flex items-center gap-2">
                                                    <Monitor size={12} className="text-brand-500" />
                                                    <span>Chế độ Auto: Di chuyển nhãn để tự bám theo góc cong của xe.</span>
                                                </div>
                                            )}
                                         </div>
                                     )}
                                </div>

                                <div><div className="flex justify-between text-[10px] text-gray-500 mb-1"><span className="flex items-center gap-1"><Eye size={10}/> Độ mờ</span><span>{(wrapOpacity * 100).toFixed(0)}%</span></div><input type="range" min="0" max="1" step="0.05" value={wrapOpacity} onChange={(e) => setWrapOpacity(parseFloat(e.target.value))} onPointerDown={saveHistory} className="w-full h-1 bg-gray-700 rounded-lg appearance-none cursor-pointer accent-brand-500"/></div>
                                
                                {!wrapRepeat && (
                                    <>
                                        <div><div className="flex justify-between text-[10px] text-gray-500 mb-1"><span className="flex items-center gap-1"><Move size={10}/> Tinh chỉnh Ngang (X)</span><span>{wrapOffset.x}</span></div><input type="range" min="-0.5" max="0.5" step="0.01" value={wrapOffset.x} onChange={(e) => setWrapOffset(p => ({...p, y: p.y, x: parseFloat(e.target.value)}))} onPointerDown={saveHistory} className="w-full h-1 bg-gray-700 rounded-lg appearance-none cursor-pointer accent-blue-500"/></div>
                                        <div><div className="flex justify-between text-[10px] text-gray-500 mb-1"><span className="flex items-center gap-1"><Move size={10} className="rotate-90"/> Tinh chỉnh Dọc (Y)</span><span>{wrapOffset.y}</span></div><input type="range" min="-0.5" max="0.5" step="0.01" value={wrapOffset.y} onChange={(e) => setWrapOffset(p => ({...p, x: p.x, y: parseFloat(e.target.value)}))} onPointerDown={saveHistory} className="w-full h-1 bg-gray-700 rounded-lg appearance-none cursor-pointer accent-blue-500"/></div>
                                        {/* FLIP BUTTON */}
                                        <div className="flex items-center justify-between bg-gray-800 p-2 rounded border border-gray-700 mt-2">
                                            <span className="text-[10px] text-gray-400 font-bold flex items-center gap-1"><FlipHorizontal size={10}/> Lật ngang (Sửa lỗi chữ ngược)</span>
                                            <button onClick={() => performChange(() => setWrapFlipX(!wrapFlipX))} className={`px-2 py-0.5 rounded text-[9px] border transition-colors ${wrapFlipX ? 'bg-blue-900 border-blue-500 text-blue-200' : 'bg-black border-gray-600 text-gray-400'}`}>
                                                {wrapFlipX ? 'ON' : 'OFF'}
                                            </button>
                                        </div>
                                    </>
                                )}
                                
                                <div><div className="flex justify-between text-[10px] text-gray-500 mb-1"><span className="flex items-center gap-1"><RotateCw size={10}/> Xoay</span><span>{wrapRotation}°</span></div><input type="range" min="0" max="360" step="1" value={wrapRotation} onChange={(e) => setWrapRotation(parseFloat(e.target.value))} onPointerDown={saveHistory} className="w-full h-1 bg-gray-700 rounded-lg appearance-none cursor-pointer accent-green-500"/></div>
                                
                                <div>
                                    <div className="flex justify-between text-[10px] text-gray-500 mb-1">
                                        <span className="flex items-center gap-1">{wrapRepeat ? <Grid size={10}/> : <Scissors size={10}/>} {wrapRepeat ? 'Mật độ (Scale)' : 'Kích thước (Scale)'}</span>
                                        <span>{wrapScale.toFixed(1)}x</span>
                                    </div>
                                    <input type="range" min="0.1" max="5" step="0.1" value={wrapScale} onChange={(e) => setWrapScale(parseFloat(e.target.value))} onPointerDown={saveHistory} className="w-full h-1 bg-gray-700 rounded-lg appearance-none cursor-pointer accent-brand-500"/>
                                </div>
                            </div>
                        </div>
                    )}
                </div>
            )}

             <div className="bg-gradient-to-r from-gray-800 to-gray-900 p-3 rounded border border-gray-700 flex items-center justify-between mt-4">
                <div><span className="text-xs font-bold text-white block">Phủ PPF / Ceramic</span><span className="text-[10px] text-gray-500">Tăng độ bóng & sâu</span></div>
                <button onClick={() => performChange(() => setIsPPF(!isPPF))} className={`w-10 h-5 rounded-full p-0.5 transition-colors ${isPPF ? 'bg-brand-500' : 'bg-gray-600'}`}><div className={`w-4 h-4 rounded-full bg-white shadow-sm transform transition-transform ${isPPF ? 'translate-x-5' : 'translate-x-0'}`} /></button>
             </div>
        </div>
        
        {/* ... (Keep footer) */}
        <div className="p-4 border-t border-gray-800 bg-gray-900">
             <button className="w-full bg-gray-800 text-gray-300 hover:bg-gray-700 hover:text-white py-3 rounded flex items-center justify-center gap-2 text-xs font-bold transition-colors"><Download size={14} /> XUẤT HÌNH ẢNH (Coming Soon)</button>
        </div>
      </div>
    </div>
  );
}

export default App;
