import React, { useRef, useMemo, useEffect, useState } from 'react';
import { useFrame, ThreeEvent } from '@react-three/fiber';
import { Group, Mesh, Color, MeshPhysicalMaterial, TextureLoader, Texture, SRGBColorSpace, RepeatWrapping, Vector2, ClampToEdgeWrapping, MeshBasicMaterial, Vector3, AdditiveBlending, DoubleSide, FrontSide } from 'three';
import { useGLTF } from '@react-three/drei';

export type CarType = 'demo' | 'custom';
export type ZoneType = 'Body' | 'Glass' | 'Rim' | 'Trim' | 'Light';

export interface MeshMapping { [meshName: string]: ZoneType; }

export interface GradientConfig {
  colorA: string;
  colorB: string;
  angle: number;
  type: 'linear' | 'iridescent';
}

export interface TextureConfig {
  texture: Texture;
  opacity: number;
  scale: number;
  offset: Vector2; // Fine tune 2D offset
  rotation: number;
  repeat: boolean;
  flipX: boolean;
  // Dynamic Projection Props
  anchorPoint: Vector3;
  anchorNormal: Vector3;
}

interface CarModelProps {
  modelType: CarType;
  zoneColors: Record<ZoneType, string>; 
  zoneGradients?: Record<string, GradientConfig>; 
  meshColorOverrides?: Record<string, string>; 
  meshGradients?: Record<string, GradientConfig>; 
  finish: string;
  isPPF: boolean;
  wrapTextureUrl?: string | null;
  wrapMode?: 'decal' | 'pattern'; 
  wrapScale?: number;
  wrapOpacity?: number; 
  wrapOffset?: { x: number, y: number }; 
  wrapRotation?: number; 
  wrapRepeat?: boolean;
  wrapFlipX?: boolean;
  
  // New props for Dynamic Projection
  wrapAnchorPoint?: { x: number, y: number, z: number } | null;
  wrapAnchorNormal?: { x: number, y: number, z: number } | null;
  onWrapAnchorChange?: (point: {x: number, y: number, z: number}, normal: {x: number, y: number, z: number}) => void;

  customModelUrl?: string | null;
  meshMapping?: MeshMapping;
  onMeshClick?: (meshName: string) => void;
  onGroupApply?: (meshNames: string[]) => void;
  highlightedMeshName?: string | null;
  onDragStart?: () => void;
  onDragEnd?: () => void;
  activeTab: 'paint' | 'design';
  isComparing?: boolean;
}

// --- CUSTOM SHADER MATERIAL LOGIC ---
const extendMaterial = (
  material: MeshPhysicalMaterial, 
  gradientConfig?: GradientConfig,
  textureConfig?: TextureConfig
) => {
  material.onBeforeCompile = (shader) => {
    // --- Gradient Uniforms ---
    shader.uniforms.uColorA = { value: new Color(gradientConfig?.colorA || '#ffffff') };
    shader.uniforms.uColorB = { value: new Color(gradientConfig?.colorB || '#ffffff') };
    shader.uniforms.uAngle = { value: (gradientConfig?.angle || 0) * (Math.PI / 180) };
    shader.uniforms.uMode = { value: gradientConfig ? (gradientConfig.type === 'iridescent' ? 2 : 1) : 0 }; 
    shader.uniforms.uMinBounds = { value: -1.5 }; 
    shader.uniforms.uMaxBounds = { value: 1.5 };

    // --- Texture Uniforms ---
    if (textureConfig) {
       shader.uniforms.uTexture = { value: textureConfig.texture };
       shader.uniforms.uTexOpacity = { value: textureConfig.opacity };
       shader.uniforms.uTexScale = { value: textureConfig.scale }; 
       shader.uniforms.uTexOffset = { value: textureConfig.offset }; // 2D Nudge
       shader.uniforms.uTexRotation = { value: textureConfig.rotation * (Math.PI / 180) };
       shader.uniforms.uTexRepeat = { value: textureConfig.repeat ? 1 : 0 }; 
       shader.uniforms.uTexFlipX = { value: textureConfig.flipX ? 1 : 0 };
       
       // Dynamic Anchor
       shader.uniforms.uAnchorPoint = { value: textureConfig.anchorPoint };
       shader.uniforms.uAnchorNormal = { value: textureConfig.anchorNormal };
    }

    // Inject Varyings and Calculations
    // CRITICAL FIX: Inject into 'begin_vertex' to ensure world position is calculated correctly
    // for every vertex, avoiding the "white car" bug where position was lost.
    shader.vertexShader = `
      varying vec3 vWorldPositionCustom;
      varying vec3 vViewPositionCustom;
      varying vec3 vNormalCustom;
      ${shader.vertexShader}
    `.replace(
      '#include <begin_vertex>',
      `
      #include <begin_vertex>
      // Calculate world position explicitly using a unique variable name to avoid redefinition
      vec4 customWorldPos = modelMatrix * vec4(position, 1.0);
      vWorldPositionCustom = customWorldPos.xyz;
      vNormalCustom = normalize(mat3(modelMatrix) * normal);
      vViewPositionCustom = cameraPosition - vWorldPositionCustom;
      `
    );

    const fragmentDefs = `
      uniform vec3 uColorA;
      uniform vec3 uColorB;
      uniform float uAngle;
      uniform int uMode;
      uniform float uMinBounds;
      uniform float uMaxBounds;

      ${textureConfig ? `
      uniform sampler2D uTexture;
      uniform float uTexOpacity;
      uniform float uTexScale;
      uniform vec2 uTexOffset;
      uniform float uTexRotation;
      uniform int uTexRepeat;
      uniform int uTexFlipX;
      uniform vec3 uAnchorPoint;
      uniform vec3 uAnchorNormal;
      ` : ''}
      
      varying vec3 vWorldPositionCustom;
      varying vec3 vViewPositionCustom;
      varying vec3 vNormalCustom;
    `;

    shader.fragmentShader = fragmentDefs + shader.fragmentShader.replace(
      '#include <color_fragment>',
      `
      #include <color_fragment>
      
      // --- GRADIENT APPLICATION ---
      vec3 finalBaseColor = diffuseColor.rgb;

      if (uMode == 1) { 
        float cosA = cos(uAngle);
        float sinA = sin(uAngle);
        float t = vWorldPositionCustom.x * cosA + vWorldPositionCustom.z * sinA;
        float gradientFactor = smoothstep(uMinBounds, uMaxBounds, t);
        finalBaseColor = mix(uColorA, uColorB, gradientFactor);
      } else if (uMode == 2) {
        vec3 viewDir = normalize(vViewPositionCustom);
        vec3 norm = normalize(vNormalCustom);
        float fresnel = dot(viewDir, norm);
        fresnel = clamp(1.0 - abs(fresnel), 0.0, 1.0);
        fresnel = pow(fresnel, 2.0); 
        finalBaseColor = mix(uColorA, uColorB, fresnel);
      }
      
      if (uMode > 0) diffuseColor.rgb = finalBaseColor;

      // --- DYNAMIC NORMAL PROJECTION (STICKER LOGIC) ---
      ${textureConfig ? `
      // 1. Construct Basis Vectors (Tangent Space) from Anchor Normal
      vec3 N = normalize(uAnchorNormal);
      vec3 UP = abs(N.y) > 0.99 ? vec3(0.0, 0.0, 1.0) : vec3(0.0, 1.0, 0.0);
      vec3 T = normalize(cross(UP, N));
      vec3 B = cross(N, T);

      // 2. Project current pixel position relative to Anchor Point
      vec3 delta = vWorldPositionCustom - uAnchorPoint;
      
      // 3. Convert 3D delta to 2D planar UV
      vec2 planarUV = vec2(dot(delta, T), dot(delta, B));

      // 4. Transformations (Offset, Rotate, Scale)
      // Apply 2D Offset (Nudge)
      planarUV -= uTexOffset;

      // Rotation
      float s = sin(uTexRotation);
      float c = cos(uTexRotation);
      planarUV = vec2(c * planarUV.x - s * planarUV.y, s * planarUV.x + c * planarUV.y);

      // Scale
      float safeScale = uTexScale;
      if (safeScale < 0.001) safeScale = 0.001; // Avoid div by zero
      planarUV /= safeScale;
      
      // Center
      planarUV += 0.5;

      // Flip X
      if (uTexFlipX == 1) planarUV.x = 1.0 - planarUV.x;

      vec4 texColor = texture2D(uTexture, planarUV);

      // 5. Masking
      float mask = 1.0;

      // A. Bounds Check (Box)
      if (uTexRepeat == 0) {
          if (planarUV.x < 0.0 || planarUV.x > 1.0 || planarUV.y < 0.0 || planarUV.y > 1.0) {
              mask = 0.0;
          }
      }

      // B. Angle Fading (Soft Limit at ~80 degrees)
      float projectionAlign = dot(normalize(vNormalCustom), N);
      float angleMask = smoothstep(0.0, 0.2, projectionAlign);
      mask *= angleMask;

      // C. Depth Limiting
      float depthDist = abs(dot(delta, N));
      if (depthDist > 0.5) mask = 0.0;

      // Apply
      // Use mix to ensure base color is preserved where mask is 0
      diffuseColor.rgb = mix(diffuseColor.rgb, texColor.rgb, texColor.a * uTexOpacity * mask);
      ` : ''}
      `
    );
  };
  
  material.customProgramCacheKey = () => JSON.stringify({ grad: gradientConfig, tex: !!textureConfig });
  material.needsUpdate = true;
};

// --- MATERIAL PROPERTIES HELPERS ---
const getMaterialProps = (finish: string, isPPF: boolean) => {
  let props: any = {
      roughness: 0.5,
      metalness: 0.5,
      clearcoat: 0,
      clearcoatRoughness: 0,
      reflectivity: 0.5,
      sheen: 0,
  };
  switch (finish) {
    case 'solid': props.roughness = 0.4; props.metalness = 0.1; props.clearcoat = 0.3; break;
    case 'metallic': props.roughness = 0.3; props.metalness = 0.7; props.clearcoat = 0.8; break;
    case 'matte': props.roughness = 0.85; props.metalness = 0.1; props.clearcoat = 0; break;
    case 'satin': props.roughness = 0.55; props.metalness = 0.4; props.clearcoat = 0.2; break;
    case 'candy': props.roughness = 0.1; props.metalness = 0.8; props.clearcoat = 1.0; break;
    case 'carbon': props.roughness = 0.3; props.metalness = 0.3; props.clearcoat = 0.8; break;
    default: props.roughness = 0.2; props.metalness = 0.5; props.clearcoat = 1.0;
  }
  if (isPPF) {
    props.clearcoat = Math.min(props.clearcoat + 0.5, 1.0);
    props.clearcoatRoughness = 0.05; 
    props.roughness = Math.max(props.roughness - 0.1, 0.1);
  }
  return props;
};

// --- COMPONENT: EXTERNAL MODEL ---
const ExternalModel = ({ 
  url, 
  zoneColors, 
  zoneGradients = {},
  meshColorOverrides = {},
  meshGradients = {},
  matProps, 
  wrapTextureUrl,
  wrapScale = 1,
  wrapOpacity = 1,
  wrapOffset = { x: 0, y: 0 },
  wrapRotation = 0,
  wrapRepeat = false,
  wrapFlipX = false,
  // New Anchor Props
  wrapAnchorPoint,
  wrapAnchorNormal,
  onWrapAnchorChange,

  meshMapping = {}, 
  onMeshClick,
  onGroupApply,
  highlightedMeshName,
  onDragStart,
  onDragEnd,
  activeTab,
  isComparing
}: CarModelProps & { url: string; matProps: any }) => {
  const { scene } = useGLTF(url);
  const clonedScene = useMemo(() => scene.clone(), [scene]);
  const [loadedTexture, setLoadedTexture] = useState<Texture | null>(null);

  // Dragging State
  const isDragging = useRef(false);
  const lastDragTime = useRef(0);

  // Load Wrap Texture
  useEffect(() => {
    if (wrapTextureUrl) {
      new TextureLoader().load(wrapTextureUrl, (tex) => {
        tex.colorSpace = SRGBColorSpace;
        tex.anisotropy = 16; 
        setLoadedTexture(tex);
      });
    } else {
      setLoadedTexture(null);
    }
  }, [wrapTextureUrl]);

  // Update Texture Wrapping
  useEffect(() => {
    if (loadedTexture) {
      const wrapping = wrapRepeat ? RepeatWrapping : ClampToEdgeWrapping;
      loadedTexture.wrapS = wrapping;
      loadedTexture.wrapT = wrapping;
      loadedTexture.needsUpdate = true;
    }
  }, [loadedTexture, wrapRepeat]);

  // Texture Config Object
  const textureConfig: TextureConfig | undefined = useMemo(() => {
    if (!loadedTexture || !wrapTextureUrl || !wrapAnchorPoint || !wrapAnchorNormal || isComparing) return undefined;
    return {
        texture: loadedTexture,
        opacity: wrapOpacity,
        scale: wrapScale,
        offset: new Vector2(wrapOffset.x, wrapOffset.y),
        rotation: wrapRotation,
        repeat: !!wrapRepeat,
        flipX: !!wrapFlipX,
        anchorPoint: new Vector3(wrapAnchorPoint.x, wrapAnchorPoint.y, wrapAnchorPoint.z),
        anchorNormal: new Vector3(wrapAnchorNormal.x, wrapAnchorNormal.y, wrapAnchorNormal.z)
    };
  }, [loadedTexture, wrapTextureUrl, wrapOpacity, wrapScale, wrapOffset, wrapRotation, wrapRepeat, wrapFlipX, wrapAnchorPoint, wrapAnchorNormal, isComparing]);

  const meshGroups = useMemo(() => {
    const groups: Record<string, string[]> = {}; 
    clonedScene.traverse((node) => {
        if ((node as Mesh).isMesh) groups[node.name] = [node.name];
    });
    return groups;
  }, [clonedScene]);

  const highlightedSet = useMemo(() => {
     if (!highlightedMeshName) return new Set<string>();
     return new Set(meshGroups[highlightedMeshName] || [highlightedMeshName]);
  }, [highlightedMeshName, meshGroups]);

  // --- SMART ANCHOR UPDATE ---
  const updateAnchorFromEvent = (event: ThreeEvent<PointerEvent>) => {
      if (!onWrapAnchorChange) return;
      
      const point = event.point;
      const normal = event.normal; 
      
      if (point && normal) {
          onWrapAnchorChange(
              { x: point.x, y: point.y, z: point.z },
              { x: normal.x, y: normal.y, z: normal.z }
          );
      }
  };

  const handlePointerDown = (e: ThreeEvent<PointerEvent>) => {
      if (activeTab !== 'design' || isComparing) return;
      if (!wrapTextureUrl) return; // Must have texture to drag
      
      const mesh = e.object as Mesh;
      const assignedZone = meshMapping[mesh.name];
      const isSelected = highlightedSet.has(mesh.name);
      
      // RELAXED CHECK: Allow dragging on ANY mesh that isn't Glass, Light, or Overlay.
      // This fixes the issue where some car parts (like side skirts) were not draggable because they didn't have "Body" in the name.
      const isIgnored = mesh.name.includes('_overlay') || mesh.name.includes('_highlight') || mesh.name.includes('shadow');
      const isGlass = assignedZone === 'Glass' || mesh.name.toLowerCase().includes('glass') || mesh.name.toLowerCase().includes('window');
      const isLight = assignedZone === 'Light' || mesh.name.toLowerCase().includes('light');
      
      const isValidTarget = !isIgnored && !isGlass && !isLight;
      
      if (isValidTarget) {
          e.stopPropagation();
          isDragging.current = true;
          if (onDragStart) onDragStart();
          updateAnchorFromEvent(e); 
          (e.target as Element).setPointerCapture(e.pointerId);
      }
  };

  const handlePointerMove = (e: ThreeEvent<PointerEvent>) => {
      if (isDragging.current && wrapTextureUrl && activeTab === 'design' && !isComparing) {
          e.stopPropagation();
          updateAnchorFromEvent(e);
      }
  };

  const handlePointerUp = (e: ThreeEvent<PointerEvent>) => {
      if (isDragging.current) {
          e.stopPropagation();
          isDragging.current = false;
          lastDragTime.current = Date.now();
          if (onDragEnd) onDragEnd();
          (e.target as Element).releasePointerCapture(e.pointerId);
      }
  };

  // MAIN RENDER LOOP 
  useEffect(() => {
    clonedScene.traverse((node) => {
      if ((node as Mesh).isMesh) {
        const mesh = node as Mesh;
        if (mesh.name.includes('_overlay') || mesh.name.includes('_highlight')) return;

        if (!mesh.userData.originalMaterial) {
          mesh.userData.originalMaterial = mesh.material;
        }

        const originalMat = mesh.userData.originalMaterial;
        const assignedZone = meshMapping[mesh.name];
        // IF COMPARING: IGNORE OVERRIDES
        const overrideColor = isComparing ? undefined : meshColorOverrides[mesh.name];
        const meshGradientConfig = isComparing ? undefined : meshGradients[mesh.name];
        const isSelected = highlightedSet.has(mesh.name);

        const isGlass = assignedZone === 'Glass' || mesh.name.toLowerCase().includes('glass') || mesh.name.toLowerCase().includes('window');
        const isLight = assignedZone === 'Light' || mesh.name.toLowerCase().includes('light');
        const isRim = assignedZone === 'Rim';
        
        // Relaxed Texture Application Logic: Apply to ALMOST EVERYTHING except glass/lights
        const isPaintable = !isGlass && !isLight && !isRim;

        let finalMaterial: MeshPhysicalMaterial;

        // Base Material Props - Preserve Original Geometry Properties
        // Fix for "Lost Object": Ensure side, transparent, opacity are preserved from GLB
        const baseMat = new MeshPhysicalMaterial({ 
            ...matProps, 
            envMapIntensity: 1.0,
            side: originalMat.side ?? DoubleSide, // Default to DoubleSide for safety if missing
            transparent: originalMat.transparent,
            opacity: originalMat.opacity,
            alphaTest: originalMat.alphaTest,
            depthWrite: originalMat.depthWrite,
            depthTest: originalMat.depthTest,
            
            // Preserve Maps by default (will be cleared if painted)
            map: originalMat.map,
            normalMap: originalMat.normalMap,
            roughnessMap: originalMat.roughnessMap,
            metalnessMap: originalMat.metalnessMap,
            aoMap: originalMat.aoMap,
            emissiveMap: originalMat.emissiveMap
        });

        if (isGlass) {
            baseMat.roughness = 0.05; baseMat.metalness = 0.1; baseMat.transmission = 0.95; 
            baseMat.thickness = 0.1; baseMat.transparent = true; baseMat.opacity = 0.5; baseMat.depthWrite = false;
            // Force DoubleSide for glass to be visible from both sides
            baseMat.side = DoubleSide;
        } else if (isLight) {
            baseMat.transparent = true; baseMat.opacity = 0.6; baseMat.emissiveIntensity = 2;
            // Try to keep original light color if available
            if (originalMat.color) baseMat.color.copy(originalMat.color);
            if (originalMat.emissive) baseMat.emissive.copy(originalMat.emissive);
        } else if (isRim) {
            baseMat.roughness = 0.2; baseMat.metalness = 0.9;
        }
        
        // IF COMPARING: Force standard material
        if (isComparing && !isGlass && !isLight) {
            baseMat.color.set('#cccccc');
            baseMat.roughness = 0.5;
            baseMat.metalness = 0.5;
            baseMat.map = null; // Clear maps for comparison view
        } else {
            // Determine Color/Gradient
            let appliedGradient = undefined;
            let colorHex = overrideColor;
            
            if (meshGradientConfig) {
                appliedGradient = meshGradientConfig;
                baseMat.map = null; // Gradient replaces texture
            } else {
                if (!colorHex && assignedZone) colorHex = zoneColors[assignedZone];
                
                if (colorHex) { 
                    baseMat.color.set(colorHex); 
                    if (isLight) baseMat.emissive.set(colorHex); 
                    // If painting, remove albedo map to show pure paint color
                    baseMat.map = null;
                } else {
                    // No explicit paint color -> Keep original color/maps
                    // Fix for "Lost Color": When applying decal but NOT paint, we want the original car look under the decal.
                    if (originalMat.color) baseMat.color.copy(originalMat.color);
                    // baseMat.map is already preserved from constructor
                }

                if (assignedZone && zoneGradients[assignedZone] && !overrideColor) {
                    appliedGradient = zoneGradients[assignedZone];
                    baseMat.map = null;
                }
            }

            // Determine Texture (Decal)
            let appliedTexture = undefined;
            // Apply texture if this is a Paintable mesh OR explicitly selected.
            if (textureConfig && (isPaintable || isSelected)) {
                appliedTexture = textureConfig;
            }

            if (appliedGradient || appliedTexture || colorHex || assignedZone) {
                extendMaterial(baseMat, appliedGradient, appliedTexture);
                finalMaterial = baseMat;
            } else {
                finalMaterial = mesh.userData.originalMaterial;
            }
        }
        
        mesh.material = finalMaterial;

        // Highlights
        const highlightName = `${mesh.name}_highlight`;
        const existingHighlight = mesh.children.find(c => c.name === highlightName);

        if (isSelected) {
            if (!existingHighlight) {
                const highlightMat = new MeshBasicMaterial({ 
                    color: 0x00ff00, 
                    wireframe: true, 
                    transparent: true, 
                    opacity: 0.5, 
                    depthTest: false, 
                    depthWrite: false,
                    blending: AdditiveBlending
                });
                const highlightMesh = new Mesh(mesh.geometry.clone(), highlightMat);
                highlightMesh.name = highlightName;
                highlightMesh.scale.set(1.002, 1.002, 1.002); 
                highlightMesh.raycast = () => {}; 
                mesh.add(highlightMesh);
            } else { 
                if (existingHighlight) existingHighlight.visible = true; 
            }
        } else { 
            if (existingHighlight) existingHighlight.visible = false; 
        }
        
        // Remove old overlay meshes
        const existingOverlay = mesh.children.find(c => c.name === `${mesh.name}_overlay`);
        if (existingOverlay) {
             mesh.remove(existingOverlay);
             (existingOverlay as Mesh).geometry.dispose();
        }
      }
    });
  }, [clonedScene, zoneColors, zoneGradients, meshColorOverrides, meshGradients, matProps, meshMapping, highlightedSet, textureConfig, highlightedMeshName, isComparing]);

  const handleClick = (e: any) => {
    if (Date.now() - lastDragTime.current < 200) { e.stopPropagation(); return; }
    if (activeTab !== 'paint') return;
    e.stopPropagation();
    if (e.object && e.object.name && onMeshClick) {
       if (!e.object.name.includes('_overlay') && !e.object.name.includes('_highlight')) {
           onMeshClick(e.object.name);
       }
    }
  };

  const handleContextMenu = (e: any) => {
    if (activeTab !== 'paint') return;
    e.stopPropagation(); 
    if (e.object && e.object.name && onGroupApply) {
      onGroupApply(meshGroups[e.object.name] || [e.object.name]);
    }
  };

  return (
    // @ts-ignore
    <primitive 
      object={clonedScene} 
      scale={1.5} 
      onClick={handleClick} 
      onContextMenu={handleContextMenu}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
    />
  );
};

// --- MAIN WRAPPER ---
const CarModel: React.FC<CarModelProps> = (props) => {
  const groupRef = useRef<Group>(null);
  const matProps = getMaterialProps(props.finish, props.isPPF);

  useFrame((state) => {
    if (groupRef.current) {
        groupRef.current.position.y = Math.sin(state.clock.elapsedTime * 0.5) * 0.005 - 0.5; 
    }
  });

  if (props.modelType === 'custom' && props.customModelUrl) {
    return (
      // @ts-ignore
      <group ref={groupRef} position={[0, -0.5, 0]}>
        <ExternalModel 
            {...props} 
            url={props.customModelUrl} 
            matProps={matProps} 
        />
      {/* @ts-ignore */}
      </group>
    );
  }
  return null; 
};

export default CarModel;
