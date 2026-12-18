export type WorkbenchTab = 'static' | 'video' | 'transmit' | 'archive'

export const WORKBENCH_TABS: WorkbenchTab[] = ['static', 'video', 'transmit', 'archive']

export function isWorkbenchTab(value: string | null): value is WorkbenchTab {
  return value === 'static' || value === 'video' || value === 'transmit' || value === 'archive'
}
