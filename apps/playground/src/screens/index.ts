import type { ComponentType } from 'react';
import type { ScreenId, StateId } from '../catalogue';
import { AreaScreen } from './AreaScreen';
import { BaseScreen } from './BaseScreen';
import { ColumnsScreen } from './ColumnsScreen';
import { ListScreen } from './ListScreen';
import { SettingsScreen } from './SettingsScreen';

export const SCREENS: Record<ScreenId, ComponentType<{ state: StateId }>> = {
  base: BaseScreen,
  list: ListScreen,
  settings: SettingsScreen,
  columns: ColumnsScreen,
  area: AreaScreen,
};
