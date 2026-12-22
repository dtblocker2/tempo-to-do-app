import { createContext, useContext } from 'react';
import type { ModalState, NavTarget, ViewMode } from '../types';

export interface UiContextValue {
  nav: NavTarget;
  navigate: (nav: NavTarget) => void;
  goBack: () => boolean;
  selectedTaskId: string | null;
  openTask: (id: string | null, occurrenceDate?: string | null) => void;
  viewMode: ViewMode;
  setViewMode: (mode: ViewMode) => void;
  modal: ModalState | null;
  openModal: (modal: ModalState) => void;
  closeModal: () => void;
  sidebarOpen: boolean;
  setSidebarOpen: (open: boolean) => void;
}

export const UiContext = createContext<UiContextValue | null>(null);

export function useUi(): UiContextValue {
  const value = useContext(UiContext);
  if (!value) throw new Error('useUi must be used inside UiContext.Provider');
  return value;
}
