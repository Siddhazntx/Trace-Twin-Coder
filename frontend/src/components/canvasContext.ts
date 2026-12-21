import { createContext, useContext } from "react";

export interface CanvasActions {
  onDrillInto: (nodeId: string) => void;
  onToggleInlineCode: (nodeId: string) => void;
}

export const CanvasActionsContext = createContext<CanvasActions>({
  onDrillInto: () => {},
  onToggleInlineCode: () => {},
});

export function useCanvasActions(): CanvasActions {
  return useContext(CanvasActionsContext);
}
