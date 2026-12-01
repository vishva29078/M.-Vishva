export type BaseMapMode = 'osm' | 'satellite';

export interface TileProviderConfig {
  id: string;
  mode: BaseMapMode;
  label: string;
  url: string;
  attribution: string;
  maxZoom: number;
  maxNativeZoom: number;
  subdomains?: string | string[];
  crossOrigin?: boolean | 'anonymous';
}

export const TILE_PROVIDERS: Record<BaseMapMode, TileProviderConfig[]> = {
  satellite: [
    {
      id: 'esri-world-imagery',
      mode: 'satellite',
      label: 'Esri World Imagery',
      url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
      attribution:
        'Tiles &copy; Esri &mdash; Source: Esri, Maxar, Earthstar Geographics, and the GIS User Community',
      maxZoom: 19,
      maxNativeZoom: 18,
      crossOrigin: 'anonymous',
    },
    {
      id: 'esri-clarity-imagery',
      mode: 'satellite',
      label: 'Esri World Imagery (Clarity)',
      url: 'https://clarity.maptiles.arcgis.com/arcgis/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
      attribution:
        'Tiles &copy; Esri &mdash; Source: Esri, DigitalGlobe, GeoEye, Earthstar Geographics',
      maxZoom: 19,
      maxNativeZoom: 18,
      crossOrigin: 'anonymous',
    },
  ],
  osm: [
    {
      id: 'osm-standard',
      mode: 'osm',
      label: 'OpenStreetMap',
      url: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 19,
      maxNativeZoom: 19,
      crossOrigin: 'anonymous',
    },
    {
      id: 'carto-dark-matter',
      mode: 'osm',
      label: 'CARTO Dark Matter',
      url: 'https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png',
      attribution: '&copy; OpenStreetMap contributors &copy; CARTO',
      maxZoom: 19,
      maxNativeZoom: 19,
      subdomains: 'abcd',
      crossOrigin: 'anonymous',
    },
  ],
};

export function getTileProvider(mode: BaseMapMode, providerIndex = 0): TileProviderConfig {
  const list = TILE_PROVIDERS[mode];
  const safeIndex = Math.max(0, Math.min(providerIndex, list.length - 1));
  return list[safeIndex];
}

export function buildRetryTileUrl(originalSrc: string, attempt: number): string {
  if (!originalSrc) return originalSrc;
  const cleanSrc = originalSrc.replace(/([?&])_retry=\d+/g, '').replace(/[?&]$/, '');
  const separator = cleanSrc.includes('?') ? '&' : '?';
  return `${cleanSrc}${separator}_retry=${attempt}`;
}

export interface TileFailureResolution {
  action: 'none' | 'switch_secondary_provider' | 'fallback_to_osm' | 'show_error';
  nextMode: BaseMapMode;
  nextProviderIndex: number;
  message: string | null;
}

/**
 * Determines whether accumulated tile errors warrant switching to a backup provider
 * or gracefully falling back from Satellite imagery to Street Map.
 */
export function resolveTileFailure(params: {
  mode: BaseMapMode;
  providerIndex: number;
  loadedCount: number;
  errorCount: number;
  threshold?: number;
}): TileFailureResolution {
  const threshold = params.threshold ?? 4;
  if (params.errorCount < threshold || params.loadedCount > 0) {
    return {
      action: 'none',
      nextMode: params.mode,
      nextProviderIndex: params.providerIndex,
      message: null,
    };
  }

  const providers = TILE_PROVIDERS[params.mode];
  if (params.providerIndex + 1 < providers.length) {
    const nextProvider = providers[params.providerIndex + 1];
    return {
      action: 'switch_secondary_provider',
      nextMode: params.mode,
      nextProviderIndex: params.providerIndex + 1,
      message: `Primary ${params.mode === 'satellite' ? 'satellite' : 'street'} tile server unavailable. Switching to ${nextProvider.label}...`,
    };
  }

  if (params.mode === 'satellite') {
    return {
      action: 'fallback_to_osm',
      nextMode: 'osm',
      nextProviderIndex: 0,
      message:
        'Satellite imagery tiles failed to load after retries. Switched to Street Map fallback so overlays remain usable.',
    };
  }

  return {
    action: 'show_error',
    nextMode: 'osm',
    nextProviderIndex: params.providerIndex,
    message:
      'Street map base tiles could not be loaded (network or provider unavailable). GIS overlays remain visible.',
  };
}
