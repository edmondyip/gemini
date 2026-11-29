export type CharacterId = 'woman' | 'goose';
export type StyleId = 'hd-2d-rpg' | 'pocket-green' | 'sweetie-16' | 'ultra-hd';

export interface SpriteMeta {
  generator?: string;
  action: string;
  albedo: string;
  normal: string;
  cell_size: number;
  directions: number;
  frames_per_direction: number;
  spin_dir: 'CW' | 'CCW';
  palette_preset?: string;
  color_mode?: string;
  outline_mode?: string;
  sheet_width: number;
  sheet_height: number;
}

export interface CharacterOption {
  id: CharacterId;
  label: string;
  action: string;
}

export interface StyleOption {
  id: StyleId;
  label: string;
  shortLabel: string;
  badge: string;
}

export const CHARACTERS: readonly CharacterOption[] = [
  { id: 'goose', label: 'Goose', action: 'Walk' },
  { id: 'woman', label: 'Woman', action: 'Female_Walk' },
] as const;

export const STYLES: readonly StyleOption[] = [
  { id: 'hd-2d-rpg', label: 'HD-2D RPG', shortLabel: 'HD-2D RPG', badge: '64px' },
  { id: 'pocket-green', label: 'Pocket Green', shortLabel: 'Pocket Green', badge: '4c' },
  { id: 'sweetie-16', label: 'Sweetie 16', shortLabel: 'Sweetie 16', badge: '16c' },
  { id: 'ultra-hd', label: 'Ultra HD', shortLabel: 'Ultra HD', badge: '256px' },
] as const;

export function getDemoAssetPaths(character: CharacterId, style: StyleId) {
  const action = character === 'woman' ? 'Female_Walk' : 'Walk';
  const base = `/demo/mesh2sprite/${character}-${style}_${action}`;
  return {
    metaUrl: `${base}_meta.json`,
    albedoUrl: `${base}_albedo.png`,
    normalUrl: `${base}_normal.png`,
  };
}
