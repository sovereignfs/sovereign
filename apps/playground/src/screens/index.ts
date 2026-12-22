import type { ComponentType } from 'react';
import type { ScreenId, StateId } from '../catalogue';
import { AreaScreen } from './AreaScreen';
import { BaseScreen } from './BaseScreen';
import { ColumnsScreen } from './ColumnsScreen';
import { ControlsScreen } from './ControlsScreen';
import { FormScreen } from './FormScreen';
import { ListScreen } from './ListScreen';
import { SettingsScreen } from './SettingsScreen';
import { TableScreen } from './TableScreen';

export const SCREENS: Record<ScreenId, ComponentType<{ state: StateId }>> = {
  base: BaseScreen,
  list: ListScreen,
  settings: SettingsScreen,
  columns: ColumnsScreen,
  area: AreaScreen,
  form: FormScreen,
  table: TableScreen,
  controls: ControlsScreen,
};
